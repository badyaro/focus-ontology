// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * subgraph.test.js — export round-trip, honest closure, and the fact that the
 * "complex" export built from the original Store carries real predicates
 * rather than synthesised lines.
 */
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as oxigraph from "../vendor/oxigraph/web.js";
import { fileURLToPath } from "node:url";

import { loadIntoStore, buildGraphView } from "../src/rdf-loader.js";
import {
  selectNodes,
  filterSubgraph,
  exportSelectionSimple,
  exportSubgraph,
} from "../src/subgraph.js";

const FIXTURES = fileURLToPath(new URL("./fixtures/", import.meta.url));

let wasmInited = false;
async function ensureWasm() {
  if (wasmInited) return;
  const wasmBytes = await readFile(fileURLToPath(new URL("../vendor/oxigraph/web_bg.wasm", import.meta.url)));
  await oxigraph.default({ module_or_path: wasmBytes });
  wasmInited = true;
}

async function loadFixtureStore(name, format) {
  const data = await readFile(FIXTURES + name, "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, format);
  return store;
}

test("round-trip of the whole graph: 166 -> dump -> reparse -> 166", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.owl", "rdf");
  assert.equal(store.size, 166);

  const dumped = store.dump({ format: "ttl", from_graph_name: oxigraph.defaultGraph() });
  const store2 = new oxigraph.Store();
  store2.load(dumped, { format: "ttl" });

  assert.equal(store2.size, 166, "a backend-free export round-trip must not lose triples");
});

test("filterSubgraph: honest closure — no edge leads outside the selection", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.ttl", "ttl");
  const { nodes, edges } = buildGraphView(store);

  const selectedIds = new Set(nodes.slice(0, 20).map((n) => n.id));
  const closed = filterSubgraph(edges, selectedIds);

  assert.ok(closed.length >= 0);
  for (const e of closed) {
    assert.ok(selectedIds.has(e.s));
    assert.ok(selectedIds.has(e.o));
  }
});

test("selectNodes: keeps the original order and filters only by selectedIds", () => {
  const nodes = [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
    { id: "c", label: "C" },
  ];
  const selected = selectNodes(nodes, new Set(["c", "a"]));
  assert.deepEqual(selected.map((n) => n.id), ["a", "c"]);
});

test("exportSelectionSimple: txt/json — basic structure", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.ttl", "ttl");
  const { nodes } = buildGraphView(store);
  const selectedIds = new Set(nodes.slice(0, 3).map((n) => n.id));

  const txt = exportSelectionSimple(nodes, selectedIds, "txt");
  const lines = txt.trim().split("\n");
  assert.equal(lines.length, 3);
  for (const line of lines) {
    const parts = line.split("\t");
    assert.equal(parts.length, 3, "a line is label\\tid\\tkind");
  }

  const json = JSON.parse(exportSelectionSimple(nodes, selectedIds, "json"));
  assert.equal(json.length, 3);
  assert.ok(json.every((n) => "id" in n && "label" in n && "kind" in n));
});

test("exportSelectionSimple: skos-turtle parses back as valid RDF", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.ttl", "ttl");
  const { nodes } = buildGraphView(store);
  const selectedIds = new Set(nodes.slice(0, 5).map((n) => n.id));

  const ttl = exportSelectionSimple(nodes, selectedIds, "skos-turtle");
  const reparsed = new oxigraph.Store();
  reparsed.load(ttl, { format: "ttl" });

  // one scheme triple + (Concept type + inScheme + prefLabel) per node
  assert.equal(reparsed.size, 1 + selectedIds.size * 3);
});

test("exportSubgraph with the original Store: real predicates, no synthetic rdfs:comment", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.ttl", "ttl");
  const { nodes, edges } = buildGraphView(store);

  // "subset-extraction" is the fixture node with a known skos:definition.
  const target = nodes.find((n) => n.id.endsWith("subset-extraction"));
  assert.ok(target, "the test node must be present in the fixture graph");
  const selectedIds = new Set([target.id]);

  const ttl = exportSubgraph(nodes, edges, selectedIds, "turtle", store);

  assert.doesNotMatch(ttl, /rdfs:comment|<http:\/\/www\.w3\.org\/2000\/01\/rdf-schema#comment>/, "there must be no synthetic rdfs:comment 'key: value'");
  // the real skos:definition predicate is present in the source for this node
  assert.match(ttl, /definition/);
});

test("exportSubgraph fallback (no Store): synthetic rdf:type/rdfs:label", () => {
  const nodes = [
    { id: "urn:a", label: "A", labelLang: "", kind: "class", attrs: { note: ["hello"] } },
    { id: "urn:b", label: "B", labelLang: "", kind: "instance", attrs: {} },
  ];
  const edges = [{ s: "urn:a", p: "urn:rel", o: "urn:b", type: "rel" }];
  const selectedIds = new Set(["urn:a", "urn:b"]);

  const ttl = exportSubgraph(nodes, edges, selectedIds, "turtle", null);

  assert.match(ttl, /owl#Class|owl:Class/);
  assert.match(ttl, /rdf-schema#comment|rdfs:comment/, "the fallback deliberately synthesises attributes as rdfs:comment");
  assert.match(ttl, /hello/);
});

test("exportSubgraph: an unsupported format throws", () => {
  assert.throws(() => exportSubgraph([], [], new Set(), "bogus", null), /Unsupported subgraph format/);
});

test("exportSelectionSimple: an unsupported format throws", () => {
  assert.throws(() => exportSelectionSimple([], new Set(), "bogus"), /Unsupported simple export format/);
});
