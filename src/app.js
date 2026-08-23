// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * app.js — the main FOCUS module: the whole UI, with no backend. Parsing and
 * export go through the local `rdf-loader.js` / `subgraph.js`; there are no
 * server calls at all.
 *
 * This file holds the logic of the eight context-menu operations, the panels
 * and the per-session saved sets; every visible string goes through i18n.js.
 *
 * All state lives in the browser:
 *   nodesById    — {id: {id, label, labelLang, kind, attrs}}
 *   edgesList    — [{s, p, o, type}]
 *   graphStore   — the original oxigraph.Store (for the "honest" complex
 *                  export)
 *   selectedIds  — Set of selected ids
 *   currentConceptId — the "current concept" (the node clicked last)
 */

"use strict";

import { t, applyStaticI18n, getLang, setLang } from "./i18n.js";
import { parseRdf, guessFormat, MAX_RENDER_NODES } from "./rdf-loader.js";
import { exportSelectionSimple, exportSubgraph, SUBGRAPH_FORMATS } from "./subgraph.js";

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let nodesById = {}; // id -> node {id, label, labelLang, kind, attrs}
let edgesList = []; // [{s, p, o, type}]
let graphStore = null; // the original oxigraph.Store of the last loaded file
let network = null; // vis.Network instance
let nodeDataset = null; // vis.DataSet of nodes
let edgeDataset = null; // vis.DataSet of edges

let selectedIds = new Set();
let currentConceptId = null;
let labelsAlways = true; // label mode: true = always, false = on click
let highlightedEdgeIds = new Set(); // highlighted edges (operations 7 and 8)
let onlySelectedMode = false; // graph filter: show only the selected nodes

const SAVED_SETS_KEY = "focus_saved_sets";

const SIMPLE_EXT_MEDIA = {
  txt: [".txt", "text/plain"],
  json: [".json", "application/json"],
  "skos-turtle": [".ttl", "text/turtle"],
  "skos-rdfxml": [".rdf", "application/rdf+xml"],
};

const SIMPLE_FORMAT_KEYS = [
  ["txt", "export_format_txt"],
  ["json", "export_format_json"],
  ["skos-turtle", "export_format_skos_turtle"],
  ["skos-rdfxml", "export_format_skos_rdfxml"],
];
const SUBGRAPH_FORMAT_KEYS = [
  ["turtle", "export_format_turtle"],
  ["rdfxml", "export_format_rdfxml"],
];

// ---------------------------------------------------------------------------
// Initialisation
// ---------------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", function () {
  applyStaticI18n();
  document.title = t("app_title") + " — " + t("app_subtitle");
  setActiveLangButtons();
  _syncHelpLink();
  renderExportFormatOptions();
  renderSavedSets();
  updateSelectedListPanel();
  updateDetailPanel();
  _setStatus(t("status_initial"), false);

  document.getElementById("btn-focus-load-file").addEventListener("click", focusLoadFile);
  document.getElementById("btn-focus-labels").addEventListener("click", focusToggleLabelsMode);
  document.getElementById("btn-focus-fullscreen").addEventListener("click", focusToggleFullscreen);
  document.getElementById("btn-focus-clear").addEventListener("click", focusClearSelection);
  document.getElementById("btn-focus-only-selected").addEventListener("click", focusToggleOnlySelected);
  document.getElementById("btn-focus-save").addEventListener("click", focusSaveSelection);
  document.querySelectorAll('input[name="focus-export-mode"]').forEach(function (r) {
    r.addEventListener("change", renderExportFormatOptions);
  });
  document.querySelectorAll("#focus-lang-switch button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      focusSetLang(btn.dataset.lang);
    });
  });

  document.addEventListener("click", hideContextMenus);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      hideContextMenus();
      const wrap = document.getElementById("focus-graph-wrap");
      if (wrap && wrap.classList.contains("fullscreen")) {
        focusToggleFullscreen();
      }
    }
  });
});

function _setStatus(msg, isError) {
  const el = document.getElementById("focus-status");
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? "#dc2626" : "var(--faint)";
}

function _setWarning(msg) {
  const el = document.getElementById("focus-warning");
  if (!el) return;
  if (msg) {
    el.textContent = msg;
    el.style.display = "block";
  } else {
    el.style.display = "none";
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------------
// Interface language
// ---------------------------------------------------------------------------

function setActiveLangButtons() {
  document.querySelectorAll("#focus-lang-switch button").forEach(function (btn) {
    btn.classList.toggle("active", btn.dataset.lang === getLang());
  });
}

/** Switches the language and redraws every translated part of the UI, static and dynamic. */
/** Points the Help link at the user guide in the language chosen in the interface. */
function _syncHelpLink() {
  const link = document.getElementById("focus-help-link");
  if (!link) return;
  link.href = `docs/user-guide.${getLang()}.html`;
  link.title = t("help_link_title");
}

function focusSetLang(lang) {
  setLang(lang);
  applyStaticI18n();
  document.title = t("app_title") + " — " + t("app_subtitle");
  setActiveLangButtons();
  renderExportFormatOptions();
  updateDetailPanel();
  updateSelectedListPanel();
  renderSavedSets();
  document.getElementById("btn-focus-labels").textContent = labelsAlways
    ? t("btn_labels_always")
    : t("btn_labels_onclick");
  _syncOnlySelectedButton();
  _syncHelpLink();
  if (Object.keys(nodesById).length === 0) {
    _setStatus(t("status_initial"), false);
  }
  const wrap = document.getElementById("focus-graph-wrap");
  document.getElementById("btn-focus-fullscreen").title = wrap.classList.contains("fullscreen")
    ? t("fullscreen_exit_title")
    : t("fullscreen_enter_title");
  if (network) refreshAllVisuals();
}

// ---------------------------------------------------------------------------
// File loading (parsed locally, no server involved)
// ---------------------------------------------------------------------------

/** Loads a file: read it in the browser, then rdf-loader.parseRdf (oxigraph WASM). */
async function focusLoadFile() {
  const input = document.getElementById("focus-file-input");
  if (!input.files || input.files.length === 0) {
    _setStatus(t("status_choose_file_first"), true);
    return;
  }
  const file = input.files[0];

  _setStatus(t("status_parsing", { file: file.name }), false);
  _setWarning(null);

  try {
    const text = await file.text();
    const format = guessFormat(file.name);
    const result = await parseRdf(text, format);
    handleParsed(result);
  } catch (e) {
    _setStatus(t("status_parse_error", { msg: e.message }), true);
    console.error("focusLoadFile:", e);
  }
}

/** Handles a parseRdf result: fills in the state and draws the graph. */
function handleParsed(result) {
  nodesById = {};
  result.nodes.forEach(function (n) {
    nodesById[n.id] = n;
  });
  edgesList = result.edges;
  graphStore = result.store;
  selectedIds = new Set();
  currentConceptId = null;
  highlightedEdgeIds = new Set();
  onlySelectedMode = false;
  _syncOnlySelectedButton();

  document.getElementById("focus-relations-panel").style.display = "none";
  updateSelectedListPanel();
  updateDetailPanel();

  const warnings = [];
  if (result.nodeCount > MAX_RENDER_NODES) {
    warnings.push(t("warning_large_graph", { count: result.nodeCount, limit: MAX_RENDER_NODES }));
  }
  if (result.lenient) {
    warnings.push(
      t("warning_lenient", { msg: result.parseError, nodes: result.nodeCount, edges: result.edgeCount })
    );
  }
  _setWarning(warnings.length ? warnings.join(" ") : null);

  _setStatus(t("status_loaded", { nodes: result.nodeCount, edges: result.edgeCount }), false);

  renderGraph();
}

// ---------------------------------------------------------------------------
// Graph rendering
// ---------------------------------------------------------------------------

function _kindStyle(kind) {
  if (kind === "class") {
    return { shape: "box", color: { background: "#2563eb", border: "#1d4ed8" }, font: { color: "#ffffff", size: 13 } };
  }
  if (kind === "property") {
    return { shape: "diamond", size: 14, color: { background: "#f59e0b", border: "#d97706" }, font: { color: "#1a1a2e", size: 12 } };
  }
  // instance (default)
  return { shape: "dot", size: 11, color: { background: "#10b981", border: "#059669" }, font: { color: "#1a1a2e", size: 12 } };
}

/** Builds a full vis node from its kind and state (selected / current). */
function _buildVisNode(node) {
  const style = _kindStyle(node.kind);
  const isSelected = selectedIds.has(node.id);
  const isCurrent = node.id === currentConceptId;

  const visNode = {
    id: node.id,
    label: labelsAlways ? node.label : "",
    title: node.label + (node.kind ? " (" + t("legend_" + node.kind) + ")" : ""),
    shape: style.shape,
    color: { background: style.color.background, border: style.color.border },
    font: style.font,
    hidden: onlySelectedMode && !isSelected,
  };
  if (style.size) visNode.size = style.size;

  if (isCurrent) {
    visNode.borderWidth = 4;
    visNode.color.border = "#a855f7";
    visNode.shapeProperties = { borderDashes: [6, 3] };
  } else if (isSelected) {
    visNode.borderWidth = 4;
    visNode.color.border = "#ef4444";
  } else {
    visNode.borderWidth = 1.5;
  }
  return visNode;
}

function _buildVisEdge(edge, idx) {
  const highlighted = highlightedEdgeIds.has(idx);
  return {
    id: idx,
    from: edge.s,
    to: edge.o,
    arrows: "to",
    label: undefined,
    title: edge.type,
    color: { color: highlighted ? "#ef4444" : "#cbd5e1", opacity: highlighted ? 1 : 0.6 },
    width: highlighted ? 2.5 : 1,
    smooth: { type: "continuous" },
    // In "selected only" mode an edge stays visible only when both of its
    // ends are selected; otherwise it would lead into nothing.
    hidden: onlySelectedMode && !(selectedIds.has(edge.s) && selectedIds.has(edge.o)),
  };
}

function renderGraph() {
  const container = document.getElementById("focus-graph-container");
  const placeholder = document.getElementById("focus-graph-placeholder");

  if (network) {
    network.destroy();
    network = null;
  }

  const nodeList = Object.values(nodesById);
  if (nodeList.length === 0) {
    if (placeholder) placeholder.style.display = "block";
    return;
  }
  if (placeholder) placeholder.style.display = "none";

  const isLarge = nodeList.length > 300;

  nodeDataset = new vis.DataSet(nodeList.map(_buildVisNode));
  edgeDataset = new vis.DataSet(edgesList.map(_buildVisEdge));

  const options = {
    physics: {
      solver: "barnesHut",
      barnesHut: {
        gravitationalConstant: isLarge ? -3000 : -6000,
        springLength: isLarge ? 80 : 140,
        springConstant: 0.04,
        damping: 0.09,
        avoidOverlap: 0.6,
      },
      stabilization: { enabled: true, iterations: isLarge ? 150 : 300, updateInterval: 50 },
    },
    interaction: { hover: true, tooltipDelay: 150, dragNodes: true, dragView: true, zoomView: true },
    layout: { improvedLayout: !isLarge },
  };

  network = new vis.Network(container, { nodes: nodeDataset, edges: edgeDataset }, options);

  network.once("stabilizationIterationsDone", function () {
    network.setOptions({ physics: { enabled: false } });
    network.fit();
  });

  network.on("click", function (params) {
    hideContextMenus();
    if (params.nodes && params.nodes.length > 0) {
      onNodeClick(params.nodes[0]);
    } else if (params.edges && params.edges.length > 0) {
      onEdgeClick(params.edges[0]);
    }
  });

  network.on("oncontext", function (params) {
    params.event.preventDefault();
    const nodeId = network.getNodeAt(params.pointer.DOM);
    if (nodeId) {
      currentConceptId = nodeId;
      refreshNodeVisual(nodeId);
      updateDetailPanel();
    }
    openContextMenu(params.event.clientX, params.event.clientY);
  });
}

// ---------------------------------------------------------------------------
// Clicks on a node / an edge
// ---------------------------------------------------------------------------

/** The simplest action: clicking a node makes it current and toggles its selection. */
function onNodeClick(nodeId) {
  const prevCurrent = currentConceptId;
  currentConceptId = nodeId;

  if (selectedIds.has(nodeId)) {
    selectedIds.delete(nodeId);
  } else {
    selectedIds.add(nodeId);
  }

  refreshNodeVisual(nodeId);
  if (prevCurrent && prevCurrent !== nodeId) refreshNodeVisual(prevCurrent);
  updateDetailPanel();
  updateSelectedListPanel();
}

function onEdgeClick(edgeIdx) {
  const edge = edgesList[edgeIdx];
  if (!edge) return;
  const sLabel = (nodesById[edge.s] || {}).label || edge.s;
  const oLabel = (nodesById[edge.o] || {}).label || edge.o;
  const panel = document.getElementById("focus-detail-content");
  panel.innerHTML =
    '<div style="font-weight:700; margin-bottom:4px;">' + escapeHtml(t("edge_detail_title")) + "</div>" +
    "<div><strong>" + escapeHtml(sLabel) + "</strong> &rarr; <strong>" + escapeHtml(oLabel) + "</strong></div>" +
    '<div style="margin-top:4px; color:var(--muted);">' + escapeHtml(t("edge_detail_type")) + ' <code>' +
    escapeHtml(edge.type) + "</code></div>" +
    '<div style="margin-top:2px; font-size:0.72rem; color:var(--faint); word-break:break-all;">' +
    escapeHtml(edge.p) + "</div>";
}

// ---------------------------------------------------------------------------
// Refreshing node/edge appearance after a state change
// ---------------------------------------------------------------------------

function refreshNodeVisual(nodeId) {
  if (!nodeDataset || !nodesById[nodeId]) return;
  nodeDataset.update(_buildVisNode(nodesById[nodeId]));
}

function refreshAllVisuals() {
  if (!nodeDataset) return;
  nodeDataset.update(Object.values(nodesById).map(_buildVisNode));
  if (edgeDataset) {
    edgeDataset.update(edgesList.map(_buildVisEdge));
  }
}

// ---------------------------------------------------------------------------
// Details panel of the current concept
// ---------------------------------------------------------------------------

function updateDetailPanel() {
  const panel = document.getElementById("focus-detail-content");
  if (!currentConceptId || !nodesById[currentConceptId]) {
    panel.innerHTML = '<span style="color:var(--faint);">' + escapeHtml(t("detail_placeholder")) + "</span>";
    return;
  }

  const node = nodesById[currentConceptId];
  let html = '<div style="font-weight:700; font-size:0.95rem;">' + escapeHtml(node.label) + "</div>";
  html += '<div style="margin:4px 0 8px;"><span style="font-size:0.72rem; background:#dbeafe; ' +
    'color:#1d4ed8; border-radius:4px; padding:1px 6px; font-weight:600;">' +
    escapeHtml(t("legend_" + node.kind)) + "</span></div>";
  html += '<div style="font-size:0.72rem; color:var(--faint); word-break:break-all;">' + escapeHtml(node.id) + "</div>";

  const attrs = node.attrs || {};
  const attrKeys = Object.keys(attrs);
  if (attrKeys.length > 0) {
    html += '<div style="margin-top:8px; font-size:0.72rem; font-weight:700; color:var(--muted); ' +
      'text-transform:uppercase;">' + escapeHtml(t("detail_attrs")) + "</div>";
    attrKeys.forEach(function (k) {
      html += '<div style="font-size:0.8rem; margin-top:2px;"><strong>' + escapeHtml(k) + "</strong>: " +
        escapeHtml(attrs[k].join(", ")) + "</div>";
    });
  }

  const outgoing = edgesList.filter(function (e) { return e.s === currentConceptId; });
  const incoming = edgesList.filter(function (e) { return e.o === currentConceptId; });

  if (outgoing.length > 0) {
    html += '<div style="margin-top:8px; font-size:0.72rem; font-weight:700; color:var(--muted); ' +
      'text-transform:uppercase;">' + escapeHtml(t("detail_outgoing", { n: outgoing.length })) + "</div>";
    outgoing.slice(0, 50).forEach(function (e) {
      const target = nodesById[e.o];
      html += '<div style="font-size:0.8rem; margin-top:2px;"><em>' + escapeHtml(e.type) + "</em> &rarr; " +
        '<span style="cursor:pointer; color:#1d4ed8; text-decoration:underline;" onclick="focusJumpTo(\'' +
        e.o.replace(/'/g, "\\'") + '\')">' + escapeHtml(target ? target.label : e.o) + "</span></div>";
    });
  }
  if (incoming.length > 0) {
    html += '<div style="margin-top:8px; font-size:0.72rem; font-weight:700; color:var(--muted); ' +
      'text-transform:uppercase;">' + escapeHtml(t("detail_incoming", { n: incoming.length })) + "</div>";
    incoming.slice(0, 50).forEach(function (e) {
      const source = nodesById[e.s];
      html += '<div style="font-size:0.8rem; margin-top:2px;">' +
        '<span style="cursor:pointer; color:#1d4ed8; text-decoration:underline;" onclick="focusJumpTo(\'' +
        e.s.replace(/'/g, "\\'") + '\')">' + escapeHtml(source ? source.label : e.s) + "</span> &rarr; <em>" +
        escapeHtml(e.type) + "</em></div>";
    });
  }

  panel.innerHTML = html;
}

/** A link in the details panel makes that node current and focuses the graph on it. */
function focusJumpTo(nodeId) {
  if (!nodesById[nodeId]) return;
  const prevCurrent = currentConceptId;
  currentConceptId = nodeId;
  refreshNodeVisual(nodeId);
  if (prevCurrent && prevCurrent !== nodeId) refreshNodeVisual(prevCurrent);
  updateDetailPanel();
  if (network) {
    network.selectNodes([nodeId]);
    network.focus(nodeId, { scale: 1.0, animation: true });
  }
}

// ---------------------------------------------------------------------------
// Selection panel
// ---------------------------------------------------------------------------

function updateSelectedListPanel() {
  document.getElementById("focus-selected-header").textContent = t("selected_header", { n: selectedIds.size });
  const list = document.getElementById("focus-selected-list");

  // In "selected only" mode any change of the selection changes node and edge
  // visibility. An empty selection would hide the whole graph, so the mode is
  // switched off instead.
  if (onlySelectedMode) {
    if (selectedIds.size === 0) {
      onlySelectedMode = false;
      _syncOnlySelectedButton();
      _setStatus(t("msg_only_selected_auto_off"), false);
    }
    refreshAllVisuals();
  }

  if (selectedIds.size === 0) {
    list.innerHTML = '<span style="color:var(--faint);">' + escapeHtml(t("selected_none")) + "</span>";
    return;
  }
  const items = Array.from(selectedIds).map(function (id) {
    const node = nodesById[id];
    const label = node ? node.label : id;
    return '<div class="focus-selected-row"><span class="jump" onclick="focusJumpTo(\'' +
      id.replace(/'/g, "\\'") + '\')">' + escapeHtml(label) + "</span>" +
      '<span class="remove" onclick="focusDeselect(\'' +
      id.replace(/'/g, "\\'") + "')\">&times;</span></div>";
  });
  list.innerHTML = items.join("");
}

function focusDeselect(nodeId) {
  selectedIds.delete(nodeId);
  refreshNodeVisual(nodeId);
  updateSelectedListPanel();
}

function focusClearSelection() {
  const prev = Array.from(selectedIds);
  selectedIds.clear();
  prev.forEach(refreshNodeVisual);
  updateSelectedListPanel();
}

// ---------------------------------------------------------------------------
// Helpers for the context-menu operations
// ---------------------------------------------------------------------------

/** Toggle: if ALL ids are already selected, deselect them all; otherwise select them all. */
function toggleSelectSet(idSet) {
  if (idSet.size === 0) {
    _setStatus(t("msg_no_concepts_for_op"), true);
    return;
  }
  const allSelected = Array.from(idSet).every(function (id) { return selectedIds.has(id); });
  idSet.forEach(function (id) {
    if (allSelected) selectedIds.delete(id); else selectedIds.add(id);
  });
  idSet.forEach(refreshNodeVisual);
  updateSelectedListPanel();
}

function subclassesOf(nodeId) {
  const result = new Set();
  edgesList.forEach(function (e) {
    if (e.type === "subClassOf" && e.o === nodeId) result.add(e.s);
  });
  return result;
}

function instancesOf(nodeId) {
  const result = new Set();
  edgesList.forEach(function (e) {
    if (e.type === "type" && e.o === nodeId) result.add(e.s);
  });
  return result;
}

function edgeTypesTouching(nodeId) {
  const types = new Set();
  edgesList.forEach(function (e) {
    if (e.s === nodeId || e.o === nodeId) types.add(e.type);
  });
  return Array.from(types).sort();
}

function edgeTypesTouchingAny(idSet) {
  const types = new Set();
  edgesList.forEach(function (e) {
    if (idSet.has(e.s) || idSet.has(e.o)) types.add(e.type);
  });
  return Array.from(types).sort();
}

function neighborsOf(nodeId, typeFilter) {
  const result = new Set();
  edgesList.forEach(function (e) {
    if (typeFilter && e.type !== typeFilter) return;
    if (e.s === nodeId) result.add(e.o);
    if (e.o === nodeId) result.add(e.s);
  });
  result.delete(nodeId);
  return result;
}

function neighborsOfAny(idSet, typeFilter) {
  const result = new Set();
  edgesList.forEach(function (e) {
    if (typeFilter && e.type !== typeFilter) return;
    if (idSet.has(e.s)) result.add(e.o);
    if (idSet.has(e.o)) result.add(e.s);
  });
  idSet.forEach(function (id) { result.delete(id); });
  return result;
}

function inducedEdges(idSet, typeFilter) {
  const result = [];
  edgesList.forEach(function (e, idx) {
    if (!idSet.has(e.s) || !idSet.has(e.o)) return;
    if (typeFilter && e.type !== typeFilter) return;
    result.push(idx);
  });
  return result;
}

function showRelationsPanel(edgeIdxList) {
  const panel = document.getElementById("focus-relations-panel");
  const content = document.getElementById("focus-relations-content");
  if (edgeIdxList.length === 0) {
    content.innerHTML = '<span style="color:var(--faint);">' + escapeHtml(t("relations_none")) + "</span>";
  } else {
    content.innerHTML = edgeIdxList.map(function (idx) {
      const e = edgesList[idx];
      const sLabel = (nodesById[e.s] || {}).label || e.s;
      const oLabel = (nodesById[e.o] || {}).label || e.o;
      return '<div style="margin-bottom:3px;">' + escapeHtml(sLabel) + " <em>" +
        escapeHtml(e.type) + "</em> &rarr; " + escapeHtml(oLabel) + "</div>";
    }).join("");
  }
  panel.style.display = "block";

  highlightedEdgeIds = new Set(edgeIdxList);
  if (edgeDataset) {
    edgeDataset.update(edgesList.map(_buildVisEdge));
  }
}

// ---------------------------------------------------------------------------
// Context menu (eight operations)
// ---------------------------------------------------------------------------

function hideContextMenus() {
  document.getElementById("focus-ctx-menu").style.display = "none";
  document.getElementById("focus-ctx-submenu").style.display = "none";
}

function _menuItem(label, disabled, onClick) {
  const div = document.createElement("div");
  div.className = "focus-menu-item" + (disabled ? " disabled" : "");
  div.textContent = label;
  if (!disabled) {
    div.addEventListener("click", function (ev) {
      ev.stopPropagation();
      hideContextMenus();
      onClick();
    });
  }
  return div;
}

function openContextMenu(x, y) {
  const menu = document.getElementById("focus-ctx-menu");
  menu.innerHTML = "";

  const hasCurrent = !!currentConceptId && !!nodesById[currentConceptId];
  const hasSelection = selectedIds.size > 0;

  const title = document.createElement("div");
  title.className = "focus-menu-title";
  title.textContent = hasCurrent
    ? t("ctx_current_prefix", { label: nodesById[currentConceptId].label })
    : t("ctx_current_none");
  menu.appendChild(title);

  menu.appendChild(_menuItem(
    t("ctx_op1"),
    !hasCurrent,
    function () { toggleSelectSet(subclassesOf(currentConceptId)); }
  ));
  menu.appendChild(_menuItem(
    t("ctx_op2"),
    !hasCurrent,
    function () { toggleSelectSet(instancesOf(currentConceptId)); }
  ));
  menu.appendChild(_menuItem(
    t("ctx_op3"),
    !hasCurrent,
    function () {
      openTypeSubmenu(x, y, edgeTypesTouching(currentConceptId), function (typ) {
        toggleSelectSet(neighborsOf(currentConceptId, typ));
      });
    }
  ));
  menu.appendChild(_menuItem(
    t("ctx_op4"),
    !hasCurrent,
    function () { toggleSelectSet(neighborsOf(currentConceptId, null)); }
  ));

  const sep1 = document.createElement("div");
  sep1.className = "focus-menu-sep";
  menu.appendChild(sep1);

  menu.appendChild(_menuItem(
    t("ctx_op5"),
    !hasSelection,
    function () {
      openTypeSubmenu(x, y, edgeTypesTouchingAny(selectedIds), function (typ) {
        toggleSelectSet(neighborsOfAny(selectedIds, typ));
      });
    }
  ));
  menu.appendChild(_menuItem(
    t("ctx_op6"),
    !hasSelection,
    function () { toggleSelectSet(neighborsOfAny(selectedIds, null)); }
  ));

  const sep2 = document.createElement("div");
  sep2.className = "focus-menu-sep";
  menu.appendChild(sep2);

  menu.appendChild(_menuItem(
    t("ctx_op7"),
    !hasSelection,
    function () { showRelationsPanel(inducedEdges(selectedIds, null)); }
  ));
  menu.appendChild(_menuItem(
    t("ctx_op8"),
    !hasSelection,
    function () {
      openTypeSubmenu(x, y, edgeTypesTouchingAny(selectedIds), function (typ) {
        showRelationsPanel(inducedEdges(selectedIds, typ));
      });
    }
  ));

  menu.style.left = x + "px";
  menu.style.top = y + "px";
  menu.style.display = "block";

  // Keep the menu inside the viewport
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth) menu.style.left = Math.max(0, window.innerWidth - rect.width - 8) + "px";
  if (rect.bottom > window.innerHeight) menu.style.top = Math.max(0, window.innerHeight - rect.height - 8) + "px";
}

function openTypeSubmenu(x, y, types, onPick) {
  const submenu = document.getElementById("focus-ctx-submenu");
  submenu.innerHTML = "";

  const title = document.createElement("div");
  title.className = "focus-menu-title";
  title.textContent = t("ctx_submenu_title");
  submenu.appendChild(title);

  if (types.length === 0) {
    submenu.appendChild(_menuItem(t("ctx_submenu_empty"), true, function () {}));
  } else {
    types.forEach(function (typ) {
      submenu.appendChild(_menuItem(typ, false, function () { onPick(typ); }));
    });
  }

  submenu.style.left = (x + 260) + "px";
  submenu.style.top = y + "px";
  submenu.style.display = "block";

  const rect = submenu.getBoundingClientRect();
  if (rect.right > window.innerWidth) submenu.style.left = Math.max(0, x - 260) + "px";
  if (rect.bottom > window.innerHeight) submenu.style.top = Math.max(0, window.innerHeight - rect.height - 8) + "px";
}

// ---------------------------------------------------------------------------
// Node labels: always visible / on click
// ---------------------------------------------------------------------------

function focusToggleLabelsMode() {
  labelsAlways = !labelsAlways;
  const btn = document.getElementById("btn-focus-labels");
  btn.textContent = labelsAlways ? t("btn_labels_always") : t("btn_labels_onclick");
  refreshAllVisuals();
}

// ---------------------------------------------------------------------------
// The "selected only" filter
// ---------------------------------------------------------------------------

/** Shows only the selected concepts (and the edges between them), or restores the whole graph. */
function focusToggleOnlySelected() {
  if (!onlySelectedMode && selectedIds.size === 0) {
    _setStatus(t("msg_only_selected_needs_selection"), true);
    return;
  }
  onlySelectedMode = !onlySelectedMode;
  _syncOnlySelectedButton();
  refreshAllVisuals();
  if (network) network.fit();
}

function _syncOnlySelectedButton() {
  const btn = document.getElementById("btn-focus-only-selected");
  if (!btn) return;
  btn.textContent = onlySelectedMode ? t("btn_only_selected_on") : t("btn_only_selected_off");
  btn.style.background = onlySelectedMode ? "#1d4ed8" : "#fff";
  btn.style.color = onlySelectedMode ? "#fff" : "#374151";
  btn.style.borderColor = onlySelectedMode ? "#1d4ed8" : "#cbd5e1";
}

// ---------------------------------------------------------------------------
// Fullscreen
// ---------------------------------------------------------------------------

function focusToggleFullscreen() {
  const wrap = document.getElementById("focus-graph-wrap");
  if (!wrap) return;
  const isFs = wrap.classList.toggle("fullscreen");
  const btn = document.getElementById("btn-focus-fullscreen");
  if (btn) btn.title = isFs ? t("fullscreen_exit_title") : t("fullscreen_enter_title");

  if (network) {
    setTimeout(function () {
      network.setSize("100%", "100%");
      network.redraw();
      network.fit();
    }, 100);
  }
  document.body.style.overflow = isFs ? "hidden" : "";
}

// ---------------------------------------------------------------------------
// Export: simple list / complex subgraph — locally, without a server
// ---------------------------------------------------------------------------

function currentExportMode() {
  return document.querySelector('input[name="focus-export-mode"]:checked').value;
}

/** Rebuilds the export format options for the current mode (simple/subgraph) and language. */
function renderExportFormatOptions() {
  const mode = currentExportMode();
  const select = document.getElementById("focus-export-format");
  const prevValue = select.value;
  select.innerHTML = "";
  const options = mode === "simple" ? SIMPLE_FORMAT_KEYS : SUBGRAPH_FORMAT_KEYS;
  options.forEach(function ([value, key]) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = t(key);
    select.appendChild(opt);
  });
  if (options.some(([v]) => v === prevValue)) select.value = prevValue;
}

/** Sanitises a user-supplied file name (Unicode-safe). */
function safeFilename(name) {
  const cleaned = Array.from(name)
    .filter((c) => /[\p{L}\p{N}\-_ ]/u.test(c))
    .join("")
    .trim();
  return cleaned || "focus_selection";
}

/** Builds the selection file as a Blob and triggers a download through `<a download>`. */
function doExportAndDownload(mode, format, name, idsArray) {
  _setStatus(t("status_building_file"), false);
  const selectedSet = new Set(idsArray);
  const allNodes = Object.values(nodesById);

  try {
    let content;
    let ext;
    let mediaType;
    if (mode === "simple") {
      content = exportSelectionSimple(allNodes, selectedSet, format);
      [ext, mediaType] = SIMPLE_EXT_MEDIA[format];
    } else if (mode === "subgraph") {
      content = exportSubgraph(allNodes, edgesList, selectedSet, format, graphStore);
      ext = SUBGRAPH_FORMATS[format].ext;
      mediaType = format === "turtle" ? "text/turtle" : "application/rdf+xml";
    } else {
      throw new Error(`mode must be 'simple' or 'subgraph' (got ${mode})`);
    }

    const filename = safeFilename(name) + ext;
    const blob = new Blob([content], { type: mediaType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    _setStatus(t("status_saved", { file: filename }), false);
    return true;
  } catch (e) {
    _setStatus(t("status_save_error", { msg: e.message }), true);
    console.error("doExportAndDownload:", e);
    return false;
  }
}

async function focusSaveSelection() {
  if (selectedIds.size === 0) {
    _setStatus(t("msg_select_before_save"), true);
    return;
  }
  const mode = currentExportMode();
  const format = document.getElementById("focus-export-format").value;
  const nameInput = document.getElementById("focus-export-name");
  const name = (nameInput.value || "focus_selection").trim() || "focus_selection";

  const ok = doExportAndDownload(mode, format, name, Array.from(selectedIds));
  if (ok) {
    pushSavedSet({ name, mode, format, selectedIds: Array.from(selectedIds), ts: new Date().toISOString() });
  }
}

// ---------------------------------------------------------------------------
// Per-session sets (sessionStorage) — a way to re-download a selection
// without picking it again. They are tied to the file currently in the page's
// memory: after a page reload nodesById is empty.
// ---------------------------------------------------------------------------

function loadSavedSets() {
  try {
    const raw = sessionStorage.getItem(SAVED_SETS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_e) {
    return [];
  }
}

function pushSavedSet(entry) {
  const sets = loadSavedSets();
  sets.push(entry);
  sessionStorage.setItem(SAVED_SETS_KEY, JSON.stringify(sets));
  renderSavedSets();
}

function renderSavedSets() {
  const container = document.getElementById("focus-saved-sets");
  const sets = loadSavedSets();
  if (sets.length === 0) {
    container.innerHTML = '<span style="color:var(--faint);">' + escapeHtml(t("saved_sets_none")) + "</span>";
    return;
  }
  container.innerHTML = sets.map(function (s, idx) {
    return '<div class="saved-set-row"><span>' + escapeHtml(s.name) + ' <span class="saved-set-meta">(' +
      escapeHtml(s.mode) + "/" + escapeHtml(s.format) + ", " + s.selectedIds.length + ")</span></span>" +
      '<span class="saved-set-download" onclick="focusRedownload(' +
      idx + ')">' + escapeHtml(t("saved_sets_download_link")) + "</span></div>";
  }).join("");
}

function focusRedownload(idx) {
  const sets = loadSavedSets();
  const entry = sets[idx];
  if (!entry) return;
  if (Object.keys(nodesById).length === 0) {
    _setStatus(t("msg_redownload_needs_reload"), true);
    return;
  }
  doExportAndDownload(entry.mode, entry.format, entry.name, entry.selectedIds);
}

// ---------------------------------------------------------------------------
// Functions called from inline handlers in dynamically generated HTML
// (details panel, selection list, saved sets).
// ---------------------------------------------------------------------------

window.focusJumpTo = focusJumpTo;
window.focusDeselect = focusDeselect;
window.focusRedownload = focusRedownload;
