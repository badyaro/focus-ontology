// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * subgraph.js — export of the current selection.
 *
 * Two modes:
 *   simple   — a list of the selected concepts (a "task thesaurus"): txt /
 *              json / SKOS (turtle or rdf-xml). This is a new structure that
 *              did not exist in the source.
 *   subgraph — a fragment of the source knowledge structure itself.
 *
 * When the original `oxigraph.Store` is available, `exportSubgraph` takes the
 * REAL triples of the selected nodes (their own rdf:type, labels and literal
 * attributes with their actual predicates, plus the edges whose both ends are
 * selected). The exported subgraph is then formally a fragment of the source
 * ontology, with no synthesised `rdfs:comment "key: value"` lines.
 *
 * If the Store is not available (for example when a saved session set is
 * restored without re-parsing the file), the export falls back to rebuilding
 * the subgraph from the simplified {nodes, edges} view, with a synthetic
 * rdf:type (derived from kind) and rdfs:label.
 *
 * Label languages are never hard-coded: they come from `node.labelLang`,
 * which `rdf-loader.js` fills in from the source label literal. The default
 * is a literal with no language tag.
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

/** fmt -> (oxigraph dump format, file extension). */
export const SUBGRAPH_FORMATS = {
  turtle: { dumpFormat: "ttl", ext: ".ttl" },
  rdfxml: { dumpFormat: "rdf", ext: ".rdf" },
};

/**
 * Serialises a Store into a triple format (turtle/rdf-xml/...).
 *
 * Our quads are added without an explicit `graph` (the default graph), and
 * `dump()` without `from_graph_name` would demand a dataset format
 * (trig/n-quads) — so the serialisation is pinned to the default graph.
 */
function dumpDefaultGraph(store, dumpFormat) {
  return store.dump({ format: dumpFormat, from_graph_name: oxigraph.defaultGraph() });
}

/** The subset of `nodes` whose id is in `selectedIds`, in the original order. */
export function selectNodes(nodes, selectedIds) {
  return nodes.filter((n) => selectedIds.has(n.id));
}

/**
 * Edges whose both 's' and 'o' are part of the selection.
 * This is the "honest closure" over triples: no edge in the result points
 * outside `selectedIds`.
 */
export function filterSubgraph(edges, selectedIds) {
  return edges.filter((e) => selectedIds.has(e.s) && selectedIds.has(e.o));
}

/**
 * Simple export: the list of selected concepts (a "task thesaurus").
 *
 * @param {Array<object>} nodes the full node list, as returned by rdf-loader.parseRdf.
 * @param {Set<string>} selectedIds ids of the selected nodes.
 * @param {string} fmt 'txt' | 'json' | 'skos-turtle' | 'skos-rdfxml'.
 * @returns {string} the serialised result.
 */
export function exportSelectionSimple(nodes, selectedIds, fmt) {
  if (!SIMPLE_FORMATS.includes(fmt)) {
    throw new Error(
      `Unsupported simple export format: ${fmt}. Supported: ${SIMPLE_FORMATS.join(", ")}`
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

/** The "honest" subgraph from the original Store: real triples of the selected nodes. */
function exportSubgraphFromStore(store, selectedIds, dumpFormat) {
  const outStore = new oxigraph.Store();
  for (const q of store.match(null, null, null, null)) {
    if (q.subject.termType !== "NamedNode" || !selectedIds.has(q.subject.value)) continue;
    if (q.object.termType === "Literal") {
      outStore.add(q);
    } else if (q.object.termType === "NamedNode" && selectedIds.has(q.object.value)) {
      outStore.add(q);
    }
    // Blank-node objects are skipped, in line with the rdf-loader.js
    // convention that blank nodes are not modelled as graph nodes.
  }
  return dumpDefaultGraph(outStore, dumpFormat);
}

/** Fallback: subgraph rebuilt from the simplified {nodes, edges}, with synthetic rdf:type/rdfs:label. */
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
 * Complex export: a subgraph of the source knowledge structure (owl/rdf).
 *
 * With `store` (the original `oxigraph.Store` from rdf-loader.parseRdf) the
 * real triples are selected. Without it, the export falls back to rebuilding
 * the subgraph from the simplified {nodes, edges}.
 *
 * @param {Array<object>} nodes the full node list.
 * @param {Array<object>} edges the full edge list.
 * @param {Set<string>} selectedIds ids of the selected nodes.
 * @param {string} fmt 'turtle' | 'rdfxml'.
 * @param {object|null} store the original oxigraph.Store, or null/undefined.
 * @returns {string} the serialised result.
 */
export function exportSubgraph(nodes, edges, selectedIds, fmt, store) {
  if (!(fmt in SUBGRAPH_FORMATS)) {
    const supported = Object.keys(SUBGRAPH_FORMATS).sort().join(", ");
    throw new Error(`Unsupported subgraph format: ${fmt}. Supported: ${supported}`);
  }
  const { dumpFormat } = SUBGRAPH_FORMATS[fmt];

  if (store) {
    return exportSubgraphFromStore(store, selectedIds, dumpFormat);
  }
  return exportSubgraphFromNodesEdges(nodes, edges, selectedIds, dumpFormat);
}
