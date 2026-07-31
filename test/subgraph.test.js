// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * subgraph.test.js — round-trip експорту, чесне замикання, і те, що
 * "складний" експорт з оригінального Store дає реальні предикати,
 * а не синтезовані рядки.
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

test("round-trip повного графа: 166 → dump → reparse → 166", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.owl", "rdf");
  assert.equal(store.size, 166);

  const dumped = store.dump({ format: "ttl", from_graph_name: oxigraph.defaultGraph() });
  const store2 = new oxigraph.Store();
  store2.load(dumped, { format: "ttl" });

  assert.equal(store2.size, 166, "round-trip експорту без бекенду не має губити триплети");
});

test("filterSubgraph: чесне замикання — жодне ребро не веде за межі виділення", async () => {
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

test("selectNodes: зберігає порядок і фільтрує лише за selectedIds", () => {
  const nodes = [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
    { id: "c", label: "C" },
  ];
  const selected = selectNodes(nodes, new Set(["c", "a"]));
  assert.deepEqual(selected.map((n) => n.id), ["a", "c"]);
});

test("exportSelectionSimple: txt/json — базова структура", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.ttl", "ttl");
  const { nodes } = buildGraphView(store);
  const selectedIds = new Set(nodes.slice(0, 3).map((n) => n.id));

  const txt = exportSelectionSimple(nodes, selectedIds, "txt");
  const lines = txt.trim().split("\n");
  assert.equal(lines.length, 3);
  for (const line of lines) {
    const parts = line.split("\t");
    assert.equal(parts.length, 3, "рядок = label\\tid\\tkind");
  }

  const json = JSON.parse(exportSelectionSimple(nodes, selectedIds, "json"));
  assert.equal(json.length, 3);
  assert.ok(json.every((n) => "id" in n && "label" in n && "kind" in n));
});

test("exportSelectionSimple: skos-turtle парситься назад як валідний RDF", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.ttl", "ttl");
  const { nodes } = buildGraphView(store);
  const selectedIds = new Set(nodes.slice(0, 5).map((n) => n.id));

  const ttl = exportSelectionSimple(nodes, selectedIds, "skos-turtle");
  const reparsed = new oxigraph.Store();
  reparsed.load(ttl, { format: "ttl" });

  // scheme-триплет + (Concept type + inScheme + prefLabel) на кожен вузол
  assert.equal(reparsed.size, 1 + selectedIds.size * 3);
});

test("exportSubgraph з оригінальним Store: реальні предикати, не синтетичний rdfs:comment", async () => {
  await ensureWasm();
  const store = await loadFixtureStore("sample-ontology.ttl", "ttl");
  const { nodes, edges } = buildGraphView(store);

  // "subset-extraction" — вузол з відомим skos:definition у фікстурі.
  const target = nodes.find((n) => n.id.endsWith("subset-extraction"));
  assert.ok(target, "тестовий вузол має бути в графі фікстури");
  const selectedIds = new Set([target.id]);

  const ttl = exportSubgraph(nodes, edges, selectedIds, "turtle", store);

  assert.doesNotMatch(ttl, /rdfs:comment|<http:\/\/www\.w3\.org\/2000\/01\/rdf-schema#comment>/, "не має синтетичного rdfs:comment 'ключ: значення'");
  // реальний предикат skos:definition присутній у джерелі для цього вузла
  assert.match(ttl, /definition/);
});

test("exportSubgraph fallback (без Store): синтетичний rdf:type/rdfs:label", () => {
  const nodes = [
    { id: "urn:a", label: "A", labelLang: "", kind: "class", attrs: { note: ["hello"] } },
    { id: "urn:b", label: "B", labelLang: "", kind: "instance", attrs: {} },
  ];
  const edges = [{ s: "urn:a", p: "urn:rel", o: "urn:b", type: "rel" }];
  const selectedIds = new Set(["urn:a", "urn:b"]);

  const ttl = exportSubgraph(nodes, edges, selectedIds, "turtle", null);

  assert.match(ttl, /owl#Class|owl:Class/);
  assert.match(ttl, /rdf-schema#comment|rdfs:comment/, "fallback навмисно синтезує атрибути як rdfs:comment");
  assert.match(ttl, /hello/);
});

test("exportSubgraph: непідтримуваний формат кидає помилку", () => {
  assert.throws(() => exportSubgraph([], [], new Set(), "bogus", null), /Непідтримуваний формат/);
});

test("exportSelectionSimple: непідтримуваний формат кидає помилку", () => {
  assert.throws(() => exportSelectionSimple([], new Set(), "bogus"), /Непідтримуваний формат/);
});
