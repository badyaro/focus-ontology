// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * rdf-loader.test.js — парсинг еталонних фікстур (Turtle і той самий вміст у
 * RDF/XML), замкненість підграфа, побитий IRI не валить ані парсинг, ані
 * побудову графа.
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

test("guessFormat: розширення файлу → формат oxigraph", () => {
  assert.equal(guessFormat("x.owl"), "rdf");
  assert.equal(guessFormat("x.rdf"), "rdf");
  assert.equal(guessFormat("x.ttl"), "ttl");
  assert.equal(guessFormat("x.jsonld"), "jsonld");
  assert.equal(guessFormat("x.nt"), "nt");
  assert.equal(guessFormat("noext"), "rdf");
  assert.equal(guessFormat("x.ttl", "rdf"), "rdf", "явний declared має пріоритет над розширенням");
});

test("broken-iri.owl (побитий IRI) — lenient не валить парсинг", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "broken-iri.owl", "utf-8");
  const store = new oxigraph.Store();
  const { lenient, error } = loadIntoStore(store, data, "rdf");

  assert.equal(store.size, 11);
  assert.equal(lenient, true, "фікстура містить побитий IRI — строгий парсинг мав впасти");
  assert.match(error, /Invalid IRI code point/, "збережено повідомлення строгого парсингу");
});

test("broken-iri.owl — побитий IRI не стає вузлом і не валить buildGraphView", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "broken-iri.owl", "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, "rdf");

  const { nodes, edges } = buildGraphView(store);
  assert.equal(nodes.length, 4, "три класи + один екземпляр, побитий IRI відкинуто");
  assert.ok(
    nodes.every((n) => !n.id.includes(" ")),
    "жоден вузол не містить некоректного IRI"
  );
  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const e of edges) {
    assert.ok(nodeIds.has(e.s) && nodeIds.has(e.o), "ребро до відкинутого IRI не має лишатись");
  }
});

test("sample-ontology.owl (166 триплетів) — строгий парсинг без lenient", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.owl", "utf-8");
  const store = new oxigraph.Store();
  const { lenient, error } = loadIntoStore(store, data, "rdf");

  assert.equal(store.size, 166);
  assert.equal(lenient, false);
  assert.equal(error, null);
});

test("sample-ontology.ttl (166 триплетів) — той самий вміст у Turtle", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.ttl", "utf-8");
  const store = new oxigraph.Store();
  const { lenient, error } = loadIntoStore(store, data, "ttl");

  assert.equal(store.size, 166);
  assert.equal(lenient, false);
  assert.equal(error, null);
});

test("справді невалідний вхід (не RDF узагалі) кидає зрозумілу помилку навіть з lenient", async () => {
  await ensureWasm();
  const store = new oxigraph.Store();
  assert.throws(
    () => loadIntoStore(store, "це не RDF { } <><><>", "ttl"),
    /Не вдалося розпарсити RDF/
  );
});

test("buildGraphView: замкненість — жодне ребро не веде за межі набору вузлів", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.ttl", "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, "ttl");
  const { nodes, edges } = buildGraphView(store);

  const nodeIds = new Set(nodes.map((n) => n.id));
  assert.ok(nodes.length > 0 && edges.length > 0, "тестовий файл має і вузли, і ребра");
  for (const e of edges) {
    assert.ok(nodeIds.has(e.s), `ребро ${e.s} -> ${e.o}: суб'єкт поза набором вузлів`);
    assert.ok(nodeIds.has(e.o), `ребро ${e.s} -> ${e.o}: об'єкт поза набором вузлів`);
  }
});

test("buildGraphView: стандартний OWL/RDF/RDFS/XSD-словник не стає вузлами графа", async () => {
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
      `${n.id} — стандартний словник не має ставати вузлом`
    );
  }
});

test("buildGraphView: усі вузли мають kind із дозволеної множини", async () => {
  await ensureWasm();
  const data = await readFile(FIXTURES + "sample-ontology.ttl", "utf-8");
  const store = new oxigraph.Store();
  loadIntoStore(store, data, "ttl");
  const { nodes } = buildGraphView(store);

  const allowed = new Set(["class", "instance", "property"]);
  for (const n of nodes) {
    assert.ok(allowed.has(n.kind), `невідомий kind: ${n.kind}`);
  }
});

test("MAX_RENDER_NODES збігається з еталонним порогом читабельності", () => {
  assert.equal(MAX_RENDER_NODES, 300);
});
