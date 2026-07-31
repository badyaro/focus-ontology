// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * subgraph.js — експорт виділення.
 *
 * Два режими:
 *   simple   — список виділених концептів («тезаурус задачі»): txt / json /
 *              SKOS (turtle або rdf-xml) — нова структура, якої в джерелі не було.
 *   subgraph — підграф вихідної структури знань.
 *
 * `exportSubgraph` за наявності
 * оригінального `oxigraph.Store` бере РЕАЛЬНІ триплети виділених вузлів
 * (власні rdf:type, мітки, літерали-атрибути з їхніми справжніми
 * предикатами + ребра, де обидва кінці виділені) — експортований підграф
 * після цього формально Є фрагментом вихідної онтології, без синтезованих
 * рядків штибу `rdfs:comment "ключ: значення"`.
 *
 * Якщо Store недоступний (наприклад, відновлення збереженого набору сесії
 * без повторного парсингу файлу) — fallback: підграф
 * пересобирається із уже спрощених {nodes, edges} із синтетичним
 * rdf:type (за kind) і rdfs:label.
 *
 * Хардкод `lang="uk"` з `subgraph.py:105,155` НЕ переноситься: мітки беруть
 * мову з `node.labelLang`, який `rdf-loader.js` заповнює з оригінального
 * label-літерала джерела; дефолт — без мовного тегу.
 */

import * as oxigraph from "../vendor/oxigraph/web.js";
import { RDF_TYPE, RDFS_LABEL, RDFS_COMMENT, KIND_TYPE_MAP } from "./rdf-loader.js";

const SKOS_NS = "http://www.w3.org/2004/02/skos/core#";
const SKOS_CONCEPT = SKOS_NS + "Concept";
const SKOS_CONCEPT_SCHEME = SKOS_NS + "ConceptScheme";
const SKOS_IN_SCHEME = SKOS_NS + "inScheme";
const SKOS_PREF_LABEL = SKOS_NS + "prefLabel";
const SELECTION_SCHEME = "urn:focus:selection";

export const SIMPLE_FORMATS = ["txt", "json", "skos-turtle", "skos-rdfxml"];

/** fmt → (oxigraph dump-формат, розширення файлу). */
export const SUBGRAPH_FORMATS = {
  turtle: { dumpFormat: "ttl", ext: ".ttl" },
  rdfxml: { dumpFormat: "rdf", ext: ".rdf" },
};

/**
 * Серіалізує граф Store у трипл-формат (turtle/rdf-xml/...).
 *
 * Наші quad-и додаються без явного `graph` (стандартний DefaultGraph), тому
 * `dump()` без `from_graph_name` вимагає dataset-формат (trig/n-quads) —
 * явно обмежуємо серіалізацію дефолтним графом.
 */
function dumpDefaultGraph(store, dumpFormat) {
  return store.dump({ format: dumpFormat, from_graph_name: oxigraph.defaultGraph() });
}

/** Підмножина `nodes`, чий id належить `selectedIds` (порядок збережено). */
export function selectNodes(nodes, selectedIds) {
  return nodes.filter((n) => selectedIds.has(n.id));
}

/**
 * Ребра, де і 's', і 'o' належать виділенню.
 * Це і є "чесне замикання по триплетах" — жодне ребро результату не веде
 * за межі `selectedIds`.
 */
export function filterSubgraph(edges, selectedIds) {
  return edges.filter((e) => selectedIds.has(e.s) && selectedIds.has(e.o));
}

/**
 * Простий вихід: список виділених концептів («тезаурус задачі»).
 *
 * @param {Array<object>} nodes повний список вузлів (як з rdf-loader.parseRdf).
 * @param {Set<string>} selectedIds id виділених вузлів.
 * @param {string} fmt 'txt' | 'json' | 'skos-turtle' | 'skos-rdfxml'.
 * @returns {string} серіалізований рядок.
 */
export function exportSelectionSimple(nodes, selectedIds, fmt) {
  if (!SIMPLE_FORMATS.includes(fmt)) {
    throw new Error(
      `Непідтримуваний формат простого експорту: ${fmt}. Підтримуються: ${SIMPLE_FORMATS.join(", ")}`
    );
  }
  const selected = selectNodes(nodes, selectedIds);

  if (fmt === "txt") {
    const lines = selected.map((n) => `${n.label}\t${n.id}\t${n.kind}`);
    return lines.length ? lines.join("\n") + "\n" : "";
  }

  if (fmt === "json") {
    return JSON.stringify(
      selected.map((n) => ({ id: n.id, label: n.label, kind: n.kind })),
      null,
      2
    );
  }

  // skos-turtle / skos-rdfxml
  const store = new oxigraph.Store();
  const scheme = oxigraph.namedNode(SELECTION_SCHEME);
  store.add(oxigraph.quad(scheme, oxigraph.namedNode(RDF_TYPE), oxigraph.namedNode(SKOS_CONCEPT_SCHEME)));
  for (const n of selected) {
    const uri = oxigraph.namedNode(n.id);
    store.add(oxigraph.quad(uri, oxigraph.namedNode(RDF_TYPE), oxigraph.namedNode(SKOS_CONCEPT)));
    store.add(oxigraph.quad(uri, oxigraph.namedNode(SKOS_IN_SCHEME), scheme));
    const langArg = n.labelLang || undefined;
    store.add(oxigraph.quad(uri, oxigraph.namedNode(SKOS_PREF_LABEL), oxigraph.literal(n.label, langArg)));
  }
  const dumpFormat = fmt === "skos-turtle" ? "ttl" : "rdf";
  return dumpDefaultGraph(store, dumpFormat);
}

/** "Чесний" підграф з оригінального Store — реальні триплети виділених вузлів. */
function exportSubgraphFromStore(store, selectedIds, dumpFormat) {
  const outStore = new oxigraph.Store();
  for (const q of store.match(null, null, null, null)) {
    if (q.subject.termType !== "NamedNode" || !selectedIds.has(q.subject.value)) continue;
    if (q.object.termType === "Literal") {
      outStore.add(q);
    } else if (q.object.termType === "NamedNode" && selectedIds.has(q.object.value)) {
      outStore.add(q);
    }
    // BlankNode-об'єкти пропускаються — узгоджено з конвенцією rdf-loader.js
    // (blank nodes не моделюються як вузли графа).
  }
  return dumpDefaultGraph(outStore, dumpFormat);
}

/** Fallback: підграф із уже спрощених {nodes, edges}, синтетичні rdf:type/rdfs:label. */
function exportSubgraphFromNodesEdges(nodes, edges, selectedIds, dumpFormat) {
  const store = new oxigraph.Store();
  const selected = selectNodes(nodes, selectedIds);
  const closedEdges = filterSubgraph(edges, selectedIds);

  for (const n of selected) {
    const uri = oxigraph.namedNode(n.id);
    const typeUri = KIND_TYPE_MAP[n.kind];
    if (typeUri) {
      store.add(oxigraph.quad(uri, oxigraph.namedNode(RDF_TYPE), oxigraph.namedNode(typeUri)));
    }
    const langArg = n.labelLang || undefined;
    store.add(oxigraph.quad(uri, oxigraph.namedNode(RDFS_LABEL), oxigraph.literal(n.label, langArg)));
    for (const [key, values] of Object.entries(n.attrs || {})) {
      for (const v of values) {
        store.add(oxigraph.quad(uri, oxigraph.namedNode(RDFS_COMMENT), oxigraph.literal(`${key}: ${v}`)));
      }
    }
  }
  for (const e of closedEdges) {
    store.add(oxigraph.quad(oxigraph.namedNode(e.s), oxigraph.namedNode(e.p), oxigraph.namedNode(e.o)));
  }
  return dumpDefaultGraph(store, dumpFormat);
}

/**
 * Складний вихід: підграф вихідної структури знань (owl/rdf).
 *
 * За наявності `store` (оригінальний `oxigraph.Store` з rdf-loader.parseRdf)
 * — вибірка реальних триплетів. Без нього — fallback на реконструкцію зі
 * спрощених {nodes, edges}.
 *
 * @param {Array<object>} nodes повний список вузлів.
 * @param {Array<object>} edges повний список ребер.
 * @param {Set<string>} selectedIds id виділених вузлів.
 * @param {string} fmt 'turtle' | 'rdfxml'.
 * @param {object|null} store оригінальний oxigraph.Store або null/undefined.
 * @returns {string} серіалізований рядок.
 */
export function exportSubgraph(nodes, edges, selectedIds, fmt, store) {
  if (!(fmt in SUBGRAPH_FORMATS)) {
    const supported = Object.keys(SUBGRAPH_FORMATS).sort().join(", ");
    throw new Error(`Непідтримуваний формат підграфа: ${fmt}. Підтримуються: ${supported}`);
  }
  const { dumpFormat } = SUBGRAPH_FORMATS[fmt];

  if (store) {
    return exportSubgraphFromStore(store, selectedIds, dumpFormat);
  }
  return exportSubgraphFromNodesEdges(nodes, edges, selectedIds, dumpFormat);
}
