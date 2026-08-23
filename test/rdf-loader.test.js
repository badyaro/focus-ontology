// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * rdf-loader.test.js — parsing of the reference fixtures (Turtle and the same
 * content in RDF/XML), closure of the graph view, and a malformed IRI
 * breaking neither the parsing nor the graph construction.
 */
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as oxigraph from "../vendor/oxigraph/web.js";
import { fileURLToPath } from "node:url";

import { loadIntoStore, buildGraphView, guessFormat, MAX_RENDER_NODES } from "../src/rdf-loader.js";

const FIXTURES = fileURLToPath(new URL("./fixtures/", import.meta.url));

let wasmInited = false;
async function ensureWasm() {
  if (wasmInited) return;
  const wasmBytes = await readFile(fileURLToPath(new URL("../vendor/oxigraph/web_bg.wasm", import.meta.url)));
  await oxigraph.default({ module_or_path: wasmBytes });
  wasmInited = true;
}

test("guessFormat: file extension -> oxigraph format", () => {
  assert.equal(guessFormat("x.owl"), "rdf");
  assert.equal(guessFormat("x.rdf"), "rdf");
  assert.equal(guessFormat("x.ttl"), "ttl");
  assert.equal(guessFormat("x.jsonld"), "jsonld");
  assert.equal(guessFormat("x.nt"), "nt");
  assert.equal(guessFormat("noext"), "rdf");
  assert.equal(guessFormat("x.ttl", "rdf"), "rdf", "an explicit declared format wins over the extension");
});

test("broken-iri.owl (malformed IRI): lenient parsing survives it", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "broken-iri.owl", "utf-8");
  const store = new oxigraph.Store();
  const { lenient, error } = loadIntoStore(store, data, "rdf");

  assert.equal(store.size, 11);
  assert.equal(lenient, true, "the fixture holds a malformed IRI, so strict parsing must have failed");
  assert.match(error, /Invalid IRI code point/, "the strict parser message is kept for the UI warning");
});

test("broken-iri.owl: a malformed IRI becomes no node and does not break buildGraphView", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "broken-iri.owl", "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, "rdf");

  const { nodes, edges } = buildGraphView(store);
  assert.equal(nodes.length, 4, "three classes plus one individual; the malformed IRI is dropped");
  assert.ok(
    nodes.every((n) => !n.id.includes(" ")),
    "no node carries a malformed IRI"
  );
  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const e of edges) {
    assert.ok(nodeIds.has(e.s) && nodeIds.has(e.o), "no edge may point at a dropped IRI");
  }
});

test("sample-ontology.owl (166 triples): strict parsing, no lenient fallback", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.owl", "utf-8");
  const store = new oxigraph.Store();
  const { lenient, error } = loadIntoStore(store, data, "rdf");

  assert.equal(store.size, 166);
  assert.equal(lenient, false);
  assert.equal(error, null);
});

test("sample-ontology.ttl (166 triples): the same content in Turtle", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.ttl", "utf-8");
  const store = new oxigraph.Store();
  const { lenient, error } = loadIntoStore(store, data, "ttl");

  assert.equal(store.size, 166);
  assert.equal(lenient, false);
  assert.equal(error, null);
});

test("genuinely invalid input (not RDF at all) throws a clear error even with lenient", async () => {
  await ensureWasm();
  const store = new oxigraph.Store();
  assert.throws(
    () => loadIntoStore(store, "this is not RDF { } <><><>", "ttl"),
    /Failed to parse RDF/
  );
});

test("buildGraphView: closure — no edge leads outside the node set", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.ttl", "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, "ttl");
  const { nodes, edges } = buildGraphView(store);

  const nodeIds = new Set(nodes.map((n) => n.id));
  assert.ok(nodes.length > 0 && edges.length > 0, "the fixture must yield both nodes and edges");
  for (const e of edges) {
    assert.ok(nodeIds.has(e.s), `edge ${e.s} -> ${e.o}: subject outside the node set`);
    assert.ok(nodeIds.has(e.o), `edge ${e.s} -> ${e.o}: object outside the node set`);
  }
});

test("buildGraphView: the standard OWL/RDF/RDFS/XSD vocabulary never becomes a node", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.ttl", "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, "ttl");
  const { nodes } = buildGraphView(store);

  const vocabPrefixes = [
    "http://www.w3.org/2002/07/owl#",
    "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "http://www.w3.org/2000/01/rdf-schema#",
    "http://www.w3.org/2001/XMLSchema#",
  ];
  for (const n of nodes) {
    assert.ok(
      !vocabPrefixes.some((p) => n.id.startsWith(p)),
      `${n.id}: standard vocabulary must not become a node`
    );
  }
});

test("buildGraphView: every node carries a kind from the allowed set", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.ttl", "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, "ttl");
  const { nodes } = buildGraphView(store);

  const allowed = new Set(["class", "instance", "property"]);
  for (const n of nodes) {
    assert.ok(allowed.has(n.kind), `unknown kind: ${n.kind}`);
  }
});

test("MAX_RENDER_NODES matches the reference readability threshold", () => {
  assert.equal(MAX_RENDER_NODES, 300);
});
