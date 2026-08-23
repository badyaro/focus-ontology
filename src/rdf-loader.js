// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * rdf-loader.js — парсинг довільного OWL/RDF/TTL/JSON-LD у браузері.
 *
 * Парсинг виконує `oxigraph` (WASM) у браузері: класифікація
 * class/instance/property і результат `{nodes, edges}` для vis-network.
 *
 * Повний `oxigraph.Store` (усі триплети вихідного файлу, з оригінальними
 * предикатами) лишається в пам'яті сторінки — це дає змогу `subgraph.js`
 * будувати "складний" експорт з оригінального графа, а не з уже спрощеної
 * структури.
 *
 * `lenient: true` при парсингу обов'язкове — «дикі» онтології регулярно
 * містять поодинокі побиті IRI (один некоректний IRI на десятки тисяч
 * триплетів — типова ситуація), і без lenient парсинг
 * падає на всьому файлі. lenient ковтає такі помилки МОВЧКИ — бібліотека не
 * повідомляє, скільки саме триплетів пропущено. Тому тут — стратегія
 * "спершу строго, якщо впало — вдруге з lenient": це не дає точної кількості
 * пропущеного, але чесно повідомляє факт деградації і причину (перший
 * приклад помилки), а не приховує її.
 */

import * as oxigraph from "../vendor/oxigraph/web.js";

/** Емпіричний поріг читабельності force-layout (див. rdf_loader.py). */
export const MAX_RENDER_NODES = 300;

const NS = {
  OWL: "http://www.w3.org/2002/07/owl#",
  RDF: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  RDFS: "http://www.w3.org/2000/01/rdf-schema#",
  XSD: "http://www.w3.org/2001/XMLSchema#",
  SKOS: "http://www.w3.org/2004/02/skos/core#",
};

export const RDF_TYPE = NS.RDF + "type";
export const RDFS_LABEL = NS.RDFS + "label";
export const RDFS_COMMENT = NS.RDFS + "comment";
export const OWL_CLASS = NS.OWL + "Class";
export const RDFS_CLASS = NS.RDFS + "Class";
export const OWL_ONTOLOGY = NS.OWL + "Ontology";
export const OWL_NAMED_INDIVIDUAL = NS.OWL + "NamedIndividual";
export const RDF_PROPERTY = NS.RDF + "Property";
const RDFS_SUBCLASSOF = NS.RDFS + "subClassOf";
const RDFS_DOMAIN = NS.RDFS + "domain";
const RDFS_RANGE = NS.RDFS + "range";
const SKOS_PREFLABEL = NS.SKOS + "prefLabel";

const CLASS_TYPES = new Set([OWL_CLASS, RDFS_CLASS]);
const PROPERTY_TYPES = new Set([
  NS.OWL + "ObjectProperty",
  NS.OWL + "DatatypeProperty",
  NS.OWL + "AnnotationProperty",
  RDF_PROPERTY,
  NS.OWL + "SymmetricProperty",
  NS.OWL + "TransitiveProperty",
  NS.OWL + "FunctionalProperty",
  NS.OWL + "InverseFunctionalProperty",
]);
const VOCAB_NAMESPACES = [NS.OWL, NS.RDF, NS.RDFS, NS.XSD];
const LABEL_PREDICATES = [RDFS_LABEL, SKOS_PREFLABEL];

/** kind → канонічний rdf:type, для складного експорту (subgraph.js). */
export const KIND_TYPE_MAP = {
  class: OWL_CLASS,
  instance: OWL_NAMED_INDIVIDUAL,
  property: RDF_PROPERTY,
};

const EXT_FORMAT_MAP = {
  ".owl": "rdf",
  ".rdf": "rdf",
  ".xml": "rdf",
  ".ttl": "ttl",
  ".turtle": "ttl",
  ".jsonld": "jsonld",
  ".json": "jsonld",
  ".nt": "nt",
  ".n3": "n3",
};

let wasmReady = null;

/** Ініціалізує WASM-модуль oxigraph один раз (повторні виклики — no-op). */
export function initOxigraph() {
  if (!wasmReady) {
    const wasmUrl = new URL("../vendor/oxigraph/web_bg.wasm", import.meta.url);
    // Node (тести на node:test) не підтримує fetch() для file://, на який
    // за умовчанням спирається oxigraph.default(URL). У браузері ця гілка
    // ніколи не виконується (process не існує) — на бандл не впливає.
    if (typeof process !== "undefined" && process.versions?.node) {
      wasmReady = import("node:fs/promises")
        .then((fs) => fs.readFile(wasmUrl))
        .then((bytes) => oxigraph.default({ module_or_path: bytes }));
    } else {
      wasmReady = oxigraph.default({ module_or_path: wasmUrl });
    }
  }
  return wasmReady;
}

/**
 * Визначає формат парсингу oxigraph.
 *
 * Пріоритет: явно заданий `declared` → розширення `filename` → дефолт "rdf"
 * (RDF/XML — найпоширеніший формат для .owl-файлів "у дикій природі").
 */
export function guessFormat(filename, declared) {
  if (declared) return declared;
  if (filename) {
    const idx = filename.lastIndexOf(".");
    if (idx !== -1) {
      const ext = filename.slice(idx).toLowerCase();
      if (EXT_FORMAT_MAP[ext]) return EXT_FORMAT_MAP[ext];
    }
  }
  return "rdf";
}

function isVocab(uri) {
  return VOCAB_NAMESPACES.some((ns) => uri.startsWith(ns));
}

/** Локальне ім'я URI: частина після '#' або останнього '/'. */
export function localName(uri) {
  const hashIdx = uri.lastIndexOf("#");
  if (hashIdx !== -1) return uri.slice(hashIdx + 1);
  const slashIdx = uri.lastIndexOf("/");
  return slashIdx !== -1 ? uri.slice(slashIdx + 1) : uri;
}

/**
 * Завантажує RDF-текст у Store: спершу строго, якщо впало — вдруге з
 * lenient. Повертає, чи довелось деградувати, і повідомлення першої
 * строгої помилки (для попередження в UI).
 *
 * @throws {Error} якщо вхід не парситься навіть з lenient (справді невалідний RDF).
 */
export function loadIntoStore(store, data, format) {
  try {
    store.load(data, { format });
    return { lenient: false, error: null };
  } catch (strictErr) {
    try {
      store.load(data, { format, lenient: true });
    } catch (lenientErr) {
      throw new Error(`Не вдалося розпарсити RDF (${format}): ${lenientErr.message}`);
    }
    return { lenient: true, error: strictErr.message };
  }
}

/** Обчислює kind ('class'|'instance'|'property') для типізованих ресурсів Store. */
function classifyKinds(store) {
  const kindOf = new Map();
  const implicitClass = new Set();

  const typeQuads = store.match(null, oxigraph.namedNode(RDF_TYPE), null, null);
  for (const q of typeQuads) {
    const s = q.subject;
    if (s.termType !== "NamedNode") continue;
    const o = q.object;
    if (o.termType === "BlankNode") continue;
    const sUri = s.value;
    if (o.termType === "NamedNode" && CLASS_TYPES.has(o.value)) {
      kindOf.set(sUri, "class");
    } else if (o.termType === "NamedNode" && PROPERTY_TYPES.has(o.value)) {
      if (!kindOf.has(sUri)) kindOf.set(sUri, "property");
    } else if (o.termType === "NamedNode") {
      if (!kindOf.has(sUri)) kindOf.set(sUri, "instance");
      if (!isVocab(o.value)) implicitClass.add(o.value);
    }
  }

  for (const pred of [RDFS_SUBCLASSOF, RDFS_DOMAIN, RDFS_RANGE]) {
    const predQuads = store.match(null, oxigraph.namedNode(pred), null, null);
    for (const q of predQuads) {
      const s = q.subject;
      const o = q.object;
      if (pred === RDFS_SUBCLASSOF && s.termType === "NamedNode" && !isVocab(s.value)) {
        implicitClass.add(s.value);
      }
      if (o.termType === "NamedNode" && !isVocab(o.value)) {
        implicitClass.add(o.value);
      }
    }
  }

  for (const uri of implicitClass) {
    if (!kindOf.has(uri)) kindOf.set(uri, "class");
  }

  return kindOf;
}

/**
 * Мітка ресурсу: rdfs:label / skos:prefLabel, фолбек — локальне ім'я URI.
 *
 * Повертає й мову оригінального літерала (`lang`, "" якщо тега немає) —
 * потрібна `subgraph.js` для експорту без хардкоду мови (див. `subgraph.py`
 * мову літерала, а не хардкод "uk").
 */
function labelFor(store, uri) {
  for (const pred of LABEL_PREDICATES) {
    const quads = store.match(oxigraph.namedNode(uri), oxigraph.namedNode(pred), null, null);
    for (const q of quads) {
      if (q.object.termType === "Literal") {
        return { value: q.object.value, lang: q.object.language || "" };
      }
    }
  }
  return { value: localName(uri), lang: "" };
}

/**
 * Чи можна побудувати з рядка `oxigraph.namedNode` без винятку.
 *
 * Після lenient-парсингу в Store лишаються побиті IRI («дикі» онтології їх
 * регулярно містять); будь-який `match()` по такому IRI кидає URIError і
 * валить увесь розбір, тому такі ресурси не стають вузлами графа.
 */
function isQueryableIri(uri) {
  try {
    oxigraph.namedNode(uri);
    return true;
  } catch {
    return false;
  }
}

/**
 * Будує генеричний граф {nodes, edges} з уже завантаженого Store.
 *
 * 1:1 логіка `rdf_loader.parse_rdf`: blank nodes і стандартний
 * OWL/RDF/RDFS/XSD-словник не стають вузлами, заголовок owl:Ontology
 * виключається як метадані файлу.
 */
export function buildGraphView(store) {
  const kindOf = classifyKinds(store);

  const ontologyHeaders = new Set();
  for (const q of store.match(
    null,
    oxigraph.namedNode(RDF_TYPE),
    oxigraph.namedNode(OWL_ONTOLOGY),
    null
  )) {
    if (q.subject.termType === "NamedNode") ontologyHeaders.add(q.subject.value);
  }

  const allQuads = store.match(null, null, null, null);

  const candidateUris = new Set();
  for (const q of allQuads) {
    const s = q.subject;
    const o = q.object;
    if (s.termType === "NamedNode" && !isVocab(s.value) && !ontologyHeaders.has(s.value)) {
      candidateUris.add(s.value);
    }
    if (o.termType === "NamedNode" && !isVocab(o.value) && !ontologyHeaders.has(o.value)) {
      candidateUris.add(o.value);
    }
  }

  const sortedUris = Array.from(candidateUris).filter(isQueryableIri).sort();
  const nodes = [];
  for (const uri of sortedUris) {
    const attrs = {};
    const own = store.match(oxigraph.namedNode(uri), null, null, null);
    for (const q of own) {
      if (q.object.termType === "Literal" && q.predicate.termType === "NamedNode") {
        const key = localName(q.predicate.value);
        const bucket = attrs[key] || (attrs[key] = []);
        const val = q.object.value;
        if (!bucket.includes(val)) bucket.push(val);
      }
    }
    const labelInfo = labelFor(store, uri);
    nodes.push({
      id: uri,
      label: labelInfo.value,
      labelLang: labelInfo.lang,
      kind: kindOf.get(uri) || "instance",
      attrs,
    });
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = [];
  for (const q of allQuads) {
    const s = q.subject;
    const p = q.predicate;
    const o = q.object;
    if (s.termType !== "NamedNode" || o.termType !== "NamedNode" || p.termType !== "NamedNode") {
      continue;
    }
    if (!nodeIds.has(s.value) || !nodeIds.has(o.value)) continue;
    edges.push({ s: s.value, p: p.value, o: o.value, type: localName(p.value) });
  }

  return { nodes, edges };
}

/**
 * Повний цикл: ініціалізація WASM → новий Store → завантаження тексту →
 * побудова {nodes, edges}. Store лишається в результаті — потрібен
 * subgraph.js для "чесного" складного експорту з оригінальних триплетів.
 */
export async function parseRdf(data, format) {
  await initOxigraph();
  const store = new oxigraph.Store();
  const { lenient, error } = loadIntoStore(store, data, format);
  const { nodes, edges } = buildGraphView(store);
  return {
    store,
    nodes,
    edges,
    lenient,
    parseError: error,
    nodeCount: nodes.length,
    edgeCount: edges.length,
  };
}
