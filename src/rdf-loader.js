// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * rdf-loader.js — parsing of arbitrary OWL/RDF/TTL/JSON-LD in the browser.
 *
 * Parsing is done by `oxigraph` (WASM): class/instance/property
 * classification and a `{nodes, edges}` view for vis-network.
 *
 * The full `oxigraph.Store` (every triple of the source file, with its
 * original predicates) stays in the page's memory — that is what lets
 * `subgraph.js` build the "complex" export from the original graph instead
 * of from the already simplified view.
 *
 * `lenient: true` is mandatory: ontologies in the wild regularly contain a
 * few malformed IRIs (one bad IRI per tens of thousands of triples is a
 * typical case), and without lenient mode the parser rejects the whole file
 * over it. Lenient mode swallows such errors SILENTLY — the library does not
 * report how many triples were skipped. Hence the strategy here: strict
 * first, retry with lenient if that fails. It does not give an exact count
 * of what was dropped, but it does report the fact of the degradation and
 * its cause (the first error message) instead of hiding it.
 */

import * as oxigraph from "../vendor/oxigraph/web.js";

/** Empirical readability threshold for the force-directed layout. */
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

/** kind -> canonical rdf:type, used by the complex export in subgraph.js. */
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

/** Initialises the oxigraph WASM module once; later calls are a no-op. */
export function initOxigraph() {
  if (!wasmReady) {
    const wasmUrl = new URL("../vendor/oxigraph/web_bg.wasm", import.meta.url);
    // Node (where the node:test suite runs) does not support fetch() for
    // file:// URLs, which is what oxigraph.default(URL) relies on. In the
    // browser this branch never runs, since `process` does not exist.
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
 * Picks the oxigraph parsing format.
 *
 * Priority: an explicit `declared` format -> the `filename` extension ->
 * "rdf" as the default (RDF/XML is the most common format for .owl files
 * found in the wild).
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

/** Local name of a URI: whatever follows '#' or the last '/'. */
export function localName(uri) {
  const hashIdx = uri.lastIndexOf("#");
  if (hashIdx !== -1) return uri.slice(hashIdx + 1);
  const slashIdx = uri.lastIndexOf("/");
  return slashIdx !== -1 ? uri.slice(slashIdx + 1) : uri;
}

/**
 * Loads RDF text into a Store: strictly first, then again in lenient mode
 * if that failed. Returns whether the fallback was needed and the message of
 * the first strict error (shown as a warning in the UI).
 *
 * @throws {Error} if the input does not parse even in lenient mode (genuinely invalid RDF).
 */
export function loadIntoStore(store, data, format) {
  try {
    store.load(data, { format });
    return { lenient: false, error: null };
  } catch (strictErr) {
    try {
      store.load(data, { format, lenient: true });
    } catch (lenientErr) {
      throw new Error(`Failed to parse RDF (${format}): ${lenientErr.message}`);
    }
    return { lenient: true, error: strictErr.message };
  }
}

/** Derives the kind ('class'|'instance'|'property') of every typed resource in the Store. */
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
 * Label of a resource: rdfs:label / skos:prefLabel, falling back to the
 * local name of the URI.
 *
 * Also returns the language of the original literal (`lang`, "" when there is
 * no tag) — `subgraph.js` needs it to export labels in the language they were
 * written in instead of hard-coding one.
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
 * Whether `oxigraph.namedNode` accepts the string without throwing.
 *
 * Lenient parsing leaves malformed IRIs in the Store (ontologies in the wild
 * regularly carry a few), and any `match()` on such an IRI throws URIError
 * and takes the whole load down — so those resources never become nodes.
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
 * Builds the generic {nodes, edges} view from an already loaded Store.
 *
 * Blank nodes and the standard OWL/RDF/RDFS/XSD vocabulary do not become
 * nodes, and the owl:Ontology header is left out as file metadata.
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
 * Full cycle: initialise WASM -> new Store -> load the text -> build
 * {nodes, edges}. The Store is part of the result: subgraph.js needs it for
 * the "honest" complex export built from the original triples.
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
