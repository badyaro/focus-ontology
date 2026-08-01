# FOCUS — User Guide

## 1. What FOCUS is

FOCUS is a browser tool for picking a relevant subset out of a large OWL/RDF
ontology. You load a knowledge structure — classes, instances, properties
and the relations between them — and use the graph view to select the part
of it you actually need: a group of related classes, an instance and its
neighbours, everything connected to a concept by a specific relation, and so
on. The result can be saved either as a plain list of concepts (a "task
thesaurus") or as a real sub-ontology extracted from the source file.

Typical tasks: preparing a small, readable fragment of a large ontology for
a presentation or an article; building a working thesaurus for a specific
project out of a much larger reference ontology; checking what relations
exist between a handful of concepts before modelling them further; cutting
a large third-party ontology down to the part relevant to your domain.

The key property of FOCUS: **it runs entirely in the browser**. There is no
server component, no upload step, and no backend at all. The moment you
choose a file, it is read and parsed locally by your browser; nothing is
ever sent anywhere over the network. You can verify this yourself — disconnect
from the network after the page has loaded once, and FOCUS keeps working with
any file you open. This also means your ontology never leaves your machine,
which matters if it contains sensitive or unpublished material.

## 2. Quick start

FOCUS is a static page, but it uses ES modules and WebAssembly, which browsers
refuse to load from a `file://` URL. Serve the folder instead — for example
`python3 -m http.server 8000` inside the FOCUS directory, then open
`http://localhost:8000/` — or use a published copy of the page.

1. Open the FOCUS page in your browser.
2. Next to **"File (owl / rdf / ttl / jsonld)"**, click the file field and
   choose your ontology file, then click **"Load"**.
3. Wait for the status line to show **"Loaded: N nodes, M edges."** — the
   graph appears in the main panel.
4. Right-click a node you are interested in to open the operations menu, and
   build up a selection using the eight available operations (see section 5).
5. Check the **"Selected (N)"** panel on the right to confirm what you have
   picked.
6. Open **"Save selection"**, choose a mode and a format, optionally give the
   set a name, and click **"Save"** — the file downloads through your
   browser's normal download mechanism.

## 3. Loading an ontology

The file picker accepts the following extensions: `.owl`, `.rdf`, `.xml`,
`.ttl`, `.turtle`, `.jsonld`, `.json`, `.nt`, `.n3`. FOCUS does not inspect
the file's content to decide its format — it looks only at the extension:

| Extension(s) | Interpreted as |
|---|---|
| `.owl`, `.rdf`, `.xml` | RDF/XML |
| `.ttl`, `.turtle` | Turtle |
| `.jsonld`, `.json` | JSON-LD |
| `.nt` | N-Triples |
| `.n3` | Notation3 |
| anything else | RDF/XML (default fallback) |

Because of this, renaming a file to the wrong extension (e.g. saving a
Turtle file as `.rdf`) will make FOCUS try to parse it as the wrong format
and it will fail. Keep the extension that matches the actual serialization.

When you click **"Load"**, the status line shows **"Parsing file
"<filename>"…"**, then either **"Loaded: N nodes, M edges."** on success, or
**"Parse error: <message>"** if the file could not be read at all.

FOCUS actually tries parsing twice. First it parses strictly; if that fails,
it retries in a **lenient mode** that tolerates certain malformed constructs
(a handful of broken IRIs are common in ontologies pulled from varied
sources) instead of rejecting the whole file. If the lenient retry succeeds,
you get the graph, but also a warning banner under the status line:

> "Parsing ran in lenient mode: an error was detected ("<message>"). Some
> triples may have been silently skipped — the exact number of skipped
> triples is unknown, the parsing library does not report it. Parsed: N
> nodes, M edges."

Take this warning seriously: it means your file had a problem serious enough
to break strict parsing, and some data may be silently missing from what you
see. If the count of nodes and edges looks noticeably smaller than you
expect, or specific concepts you know should be present are missing, that is
consistent with lenient-mode loss. There is no way for FOCUS to tell you
exactly what was skipped — only the parsing library knows, and it does not
report it. If you can, fix the source file and reload it to get a clean,
strictly-parsed result instead of relying on the lenient fallback.

Only when even the lenient retry fails does FOCUS report a hard parse error
and refuse to display anything.

There is no built-in limit on how large a file you can choose in the file
picker — see section 10 for the practical constraints on very large
ontologies once they are loaded.

## 4. The interface

The page is organized into a header, the graph area, and a right-hand column
of panels.

**Header.** Shows the title, a one-line description, and the language switch
(`UK` / `EN` buttons — see section 9). Below that: the file field and
**"Load"** button, and the **"Node labels"** control with two buttons,
**"Always"** and **"On click"** (see below). Under the controls is the
status line, and — when relevant — the yellow warning banner described in
section 3.

**Graph area.** The main panel where the ontology is drawn as a node-and-edge
diagram. Before a file is loaded it shows the placeholder text "The graph
will appear here after loading a file." Nodes are laid out automatically
using a physics-based algorithm (a "force-directed layout": nodes push each
other apart while connected nodes are pulled together, so the graph settles
into a readable shape on its own). In the top-right corner of the graph area
there is a fullscreen button (see below).

**Legend**, directly under the graph, explains the visual encoding:

| Marker | Meaning |
|---|---|
| Blue square | class (`legend_class`: "class") |
| Green circle | instance (`legend_instance`: "instance") |
| Amber/yellow triangle | property (`legend_property`: "property") |
| Red circle outline | selected (`legend_selected`: "selected") |
| Purple dashed circle outline | current concept (`legend_current`: "current concept") |

Note that "selected" and "current concept" are outlines drawn around a node,
not separate shapes — a node keeps its class/instance/property shape and
color, and gains a red or purple outline on top of it depending on its
state. A node can be both selected (red outline) and the current concept
(purple dashed outline) at the same time.

**"Current concept" panel.** Sits at the top of the right column. Before you
click anything it shows the placeholder: "Click a node in the graph to see
its properties (incl. relations). Right-click opens the operations context
menu." Clicking a node makes it the current concept and fills this panel
with its **"Attributes"**, its **"Outgoing relations (N)"**, and its
**"Incoming relations (N)"**. Clicking an edge instead opens a small
**"Relation"** panel showing the relation's **"Type:"**.

**"Selected (N)" panel.** Lists every node currently in your selection. Each
row lets you click the label to jump to that node in the graph, or click the
"×" next to it to remove just that node from the selection. A **"Clear"**
button empties the whole selection at once. Below the list is a toggle
button, **"Show only selected"**, which filters the graph down to selected
nodes and the edges between them; once active it turns into **"Show full
graph"** to switch back. If the list is empty, it shows "Nothing selected."

**"Relations among selected" panel.** Hidden until you run operation 7 or 8
from the context menu (section 6). Shows either the relations found or "No
relations found."

**"Save selection" panel.** Where you export your current selection — see
section 7.

**"Sets from this session" panel.** Lists sets you have saved during the
current browser tab session — see section 8.

**Node labels: "Always" vs. "On click".** This toggle controls whether node
labels (the text names of classes/instances/properties) are drawn directly
on the graph at all times ("Always"), or hidden by default. In both modes,
hovering the mouse over a node always shows its label and kind as a tooltip
— the "On click" mode does not mean labels appear only when you click a
node, despite the name; it only means they are not drawn permanently on the
canvas. Use "Always" for a small, sparse graph where labels do not overlap;
switch to "On click" (relying on hover tooltips) for a dense graph where
permanent labels would clutter the view.

**Fullscreen mode.** The button in the top-right corner of the graph area
expands the graph to fill the entire browser window (title "Expand to full
screen"); clicking it again, or pressing `Escape`, returns to the normal
layout (title "Exit full screen"). Use this when working with a large graph
where the normal panel is too small to navigate comfortably.

## 5. Selecting a subset: the eight operations

Right-clicking a node opens a context menu with eight numbered operations.
The menu header shows either **"Current concept: <label>"** or, if you
right-clicked empty space, **"No current concept selected"** — in the latter
case, operations 1–4 (which require a current concept) are disabled/greyed
out in the menu, while operations 5–8 (which only require an existing
selection) stay available if you already have something selected.

Two different reference points matter here, and mixing them up is the most
common source of confusion:

- **The current concept** is the single node you right-clicked to open the
  menu (or last clicked to inspect). Operations 1–4 act on it alone.
- **All selected** is the entire contents of the "Selected (N)" panel —
  everything you have accumulated so far. Operations 5–8 act on the whole
  set, not just the current concept.

| # | Label | What it does | Available when |
|---|---|---|---|
| 1 | "1. Subclasses of the current concept" | Selects every node connected to the current concept by a `subClassOf` relation (its direct subclasses) | a current concept is set |
| 2 | "2. Instances of the current concept" | Selects every node that is a `type`/instance of the current concept | a current concept is set |
| 3 | "3. Related by a specific relation (current) …" | Opens a submenu of relation types touching the current concept; picking one selects all nodes connected to it by that specific relation | a current concept is set |
| 4 | "4. Related by any relation (current)" | Selects every neighbour of the current concept, regardless of relation type | a current concept is set |
| 5 | "5. Related by a specific relation (all selected) …" | Opens a submenu of relation types touching any currently selected node; picking one selects all nodes connected to the whole selection by that relation | at least one node is selected |
| 6 | "6. Related by any relation (all selected)" | Selects every neighbour of the entire current selection, by any relation | at least one node is selected |
| 7 | "7. Show all relations among selected" | Does not change the selection — opens the relations panel and highlights every edge that connects two selected nodes | at least one node is selected |
| 8 | "8. Show relations of a specific type among selected …" | Opens a submenu of relation types; does not change the selection — shows and highlights only edges of that type between selected nodes | at least one node is selected |

Operations that open a submenu (3, 5, 8) show the header "Choose relation
type"; if no relations of any kind are found to list, the submenu shows
"(no relations found)". If an operation would apply to an empty set of
target nodes, FOCUS shows the message "No concepts for this operation."
instead of doing nothing silently.

**Toggle behaviour of operations 1–6 — read this carefully.** These six
operations do not simply add nodes to your selection. Each one first
computes its target set (e.g. "all subclasses of the current concept"), then
checks: is *every* node in that target set already selected? If yes, running
the operation again **deselects all of them**. If no — even if some of them
are already selected and some are not — it selects the whole target set.
In practice this means clicking the same menu item twice acts as an on/off
switch for that particular group of nodes: the first click adds them, the
second click removes them, letting you experiment with a candidate group and
back out cleanly without manually unchecking each node. Operations 7 and 8
never change the selection, so this toggle behaviour does not apply to them.

**Realistic use cases:**

- Operation 1 ("Subclasses of the current concept"): you found the class
  "Weapon System" and want to see its immediate subtypes before deciding
  which branch to explore further.
- Operation 2 ("Instances of the current concept"): you have a class and
  want to pull in every concrete instance of it that the ontology defines.
- Operation 3: you want only the neighbours connected by one particular
  relation (say, `partOf`) rather than all relation types at once — useful
  when a node has many different kinds of relations and you care about just
  one.
- Operation 4: quick exploratory expansion — "show me everything directly
  connected to this node, I'll sort it out visually."
- Operation 5 / 6: you already built up a working set of several classes and
  want to expand the whole set outward at once (e.g. pull in every
  instance-of relation touching any of the classes you have picked so far),
  rather than repeating operation 1–4 node by node.
- Operation 7: before saving, you want to double-check what relations
  actually exist among the concepts you picked, to make sure the subset is
  coherent.
- Operation 8: same as above, but you only care about one relation type,
  e.g. checking that all your selected classes are indeed linked by
  `subClassOf` and not by something unrelated.

## 6. Inspecting relations

Operations 7 and 8 are the read-only counterparts to 1–6: instead of
changing what is selected, they surface the relations that exist *within*
your current selection.

- **"7. Show all relations among selected"** finds every edge in the graph
  where both endpoints are currently selected, highlights those edges in the
  graph, and lists them in the **"Relations among selected"** panel (title
  "Relations among selected"). If none exist, the panel shows "No relations
  found."
- **"8. Show relations of a specific type among selected …"** does the same,
  but first asks you to pick one relation type from a submenu, and then
  shows/highlights only edges of that type.

You can also inspect a single relation directly: clicking an edge in the
graph (rather than a node) opens a small detail panel titled "Relation",
showing the relation's "Type:" and its endpoints. This is the quickest way
to check what a specific edge means without going through the context menu
at all.

Both the induced-relations panel and single-edge inspection are read-only —
neither changes your selection, so you can freely check relations and then
continue building or trimming your selection with operations 1–6.

## 7. Saving your result

The **"Save selection"** panel lets you export whatever is currently in your
selection. Two independent choices determine the output: the **mode**
(radio buttons "Simple — list of concepts (task thesaurus)" or "Complex —
knowledge subgraph (owl/rdf)") and the **format** (a dropdown whose options
depend on the chosen mode). You can optionally type a name into the "Set
name" field; if you leave it empty, the file is named `focus_selection`.

| Mode | Formats available |
|---|---|
| Simple | Text (.txt), JSON (.json), SKOS Turtle (.ttl), SKOS RDF/XML (.rdf) |
| Complex | Turtle (.ttl), RDF/XML (.rdf) |

**Simple mode** never reads from the original ontology data — it only uses
the node labels and kinds already shown in the interface:

- **Text (.txt)**: one line per selected node, tab-separated `label`, `id`,
  `kind`.
- **JSON (.json)**: an array of objects, each `{id, label, kind}`.
- **SKOS Turtle / SKOS RDF/XML**: builds a brand-new SKOS concept scheme
  (a "concept scheme" is a container for a controlled vocabulary — SKOS is a
  standard vocabulary format for exactly this) named `urn:focus:selection`,
  and turns each selected node into a `skos:Concept` with `skos:inScheme`
  and `skos:prefLabel`. **Be aware: this SKOS structure is synthetic** — it
  does not exist in your source ontology. FOCUS is inventing a flat,
  SKOS-shaped wrapper around your selected concept labels for convenience as
  a thesaurus; none of the original relations, classes, or properties are
  preserved in this output. If you need the actual relations between your
  selected concepts, use complex mode instead.

**Complex mode** produces a real sub-ontology built from the actual triples
of the loaded file (a "triple" is the basic RDF statement — subject,
predicate, object — the atomic fact an ontology is made of):

- If the original file is still loaded in the current session, FOCUS reads
  directly from it: every triple whose subject is a selected node is
  included; literal values (plain text/number attributes) are always kept;
  if the object of a triple is another named node, it is included only if
  that node is also selected; blank nodes are dropped. This means the
  exported file contains genuine predicates and structure lifted straight
  from your source ontology — not anything FOCUS invented.
- If, for some reason, the original data is not available, FOCUS falls back
  to reconstructing triples from the simplified graph shown on screen:
  synthetic `type`, `label`, and `comment` (formatted as "key: value" per
  attribute) statements, and only edges where both endpoints are selected.
  This fallback output is not a faithful copy of the source — treat it as a
  best-effort approximation.

Regardless of source, complex mode carries this footnote in the panel: "The
"complex" export has no reasoner — it is an honest closure over the
already-loaded triples; formal consistency of the result is not guaranteed."
In plain terms: FOCUS does not run any logical inference (a "reasoner"
checks an ontology for logical consistency and derives implied facts) — it
only exports triples that were literally present and connect selected nodes.
The resulting file could in principle be logically incomplete or even
inconsistent on its own, exactly as if you had manually cut a fragment out
of the source with scissors.

If you try to save with nothing selected, FOCUS shows "Select at least one
concept first." and does not produce a file. While building the export it
shows "Building file…" in the status line, then "Saved: <filename>" on
success, or "Save error: <message>" on failure. The download goes through
your browser's normal file-save mechanism, using the name you typed (sanitized
to letters, digits, hyphens, underscores and spaces; empty becomes
`focus_selection`) plus the extension for the chosen format.

## 8. Session sets

Every time you successfully save a selection, FOCUS also records it in the
**"Sets from this session"** panel, listing the name, mode, format and a
"download" link to get the file again without re-exporting.

Important limitation: these saved-set entries are stored **only for the
current browser tab session**, and they store a **reference to the node IDs
that were selected**, not the underlying node data itself. Two
consequences:

- **Closing the tab loses the list.** The storage FOCUS uses for this is
  tied to the browser tab; reopening FOCUS in a new tab starts with an empty
  "Sets from this session" panel, even if you saved sets minutes earlier.
- **Re-downloading a set requires the same file to be loaded again first.**
  Because the entry only remembers which node IDs were selected, FOCUS needs
  the ontology's nodes to be loaded in memory to resolve those IDs back into
  actual data. If you try to re-download a set before loading a file (or
  after reloading the page, which clears everything), you get the message:
  "Load the same file first — the set refers to its nodes." Load the exact
  same ontology file you had open when you created the set, then use the
  download link again.

If you want to keep a result permanently, download the actual export file
(section 7) — the session-sets list is a convenience for re-exporting during
the same working session, not a persistent save.

## 9. Interface language

The language switch in the header offers `UK` and `EN`. Switching
immediately re-renders every label, panel, menu, and graph tooltip in the
chosen language — no page reload is needed.

Your choice is remembered **across sessions**: it is stored persistently in
the browser (unlike the session sets from section 8, which disappear when
the tab closes), so the next time you open FOCUS in the same browser it
opens directly in the language you last selected.

If you have never chosen a language before (first visit, or a browser
profile where the stored preference is unavailable — e.g. private/incognito
mode), FOCUS falls back to your browser's own language setting: Ukrainian if
your browser is set to Ukrainian, English if it is set to English, and
Ukrainian as the ultimate default otherwise.

## 10. Limitations and known issues

**The 300-node warning.** If a loaded ontology has more than 300 nodes,
FOCUS shows the warning: "The graph has N nodes (> 300) — a fully rendered
structure will be unreadable. The graph has been drawn in full, but a
smaller fragment of the knowledge structure works better." This number is
an empirically chosen readability threshold, not a technical limit —
**nothing is cut, hidden, or truncated because of it**. Every node and edge
in the file is still parsed and drawn; the warning exists purely because a
force-directed layout of a very large graph tends to turn into an
unreadable tangle of lines on screen. Internally, once a graph crosses this
size, FOCUS also relaxes some layout physics settings to keep the
simulation usable, but this is an automatic adjustment, not something you
need to configure.

**Known defect: browser crash on very large ontologies.** On ontologies of
roughly the size of 5377 nodes and 18096 edges (verified case), the browser
tab can crash while the physics simulation is laying the graph out, even
though the file itself parses correctly and completely — the crash happens
after loading succeeds, during rendering. If you are working with an
ontology in that size range or larger, the practical workaround is to
extract and load a smaller fragment of it rather than the whole file (for
instance, export a relevant complex subgraph from a smaller working copy
elsewhere, or split the source file before loading it into FOCUS).

**The `Escape` key.** The only keyboard shortcut in FOCUS: it closes an open
context menu or submenu, and it also exits fullscreen mode if that is
active. There are no other keyboard shortcuts.

## 11. A full worked example

An ontologist has a large domain ontology (well above 300 nodes) and needs a
focused fragment around one particular class, to check its subtypes,
instances, and how it relates to a couple of neighbouring classes, then wants
to hand that fragment off as a real sub-ontology.

1. Choose the ontology file (e.g. `domain.owl`) in the file field and click
   **"Load"**. The status line reads "Parsing file "domain.owl"…", then
   "Loaded: 4210 nodes, 9830 edges." Since this is above 300 nodes, the
   yellow warning about readability also appears — this is expected and does
   not indicate a problem; the graph is fully loaded.
2. Because the graph is dense, switch **"Node labels"** to "On click" so the
   canvas is not cluttered with overlapping text, relying on hover tooltips
   to check names as needed.
3. Use the mouse to pan/zoom to the area of the graph where the class of
   interest sits, or search visually by shape and color (a blue square) for
   the target class, and left-click it to make it the current concept. The
   "Current concept" panel now shows its "Attributes" and relation counts.
4. Right-click the same node and choose **"1. Subclasses of the current
   concept"**. All of its direct subclasses become selected (red outline);
   the "Selected (N)" panel updates accordingly.
5. Right-click the same node again and choose **"2. Instances of the current
   concept"**. This adds every instance of the class to the selection on top
   of the subclasses already there.
6. Right-click the same node once more and choose **"4. Related by any
   relation (current)"** to also pull in any directly connected neighbours
   that are not subclasses or instances — for example, classes linked by
   `partOf` or a custom domain relation.
7. Click **"Show only selected"** to hide the rest of the huge graph and
   check visually that the resulting subset looks coherent and is the right
   size.
8. Right-click any selected node (or empty space) and choose **"7. Show all
   relations among selected"** to open the "Relations among selected" panel
   and confirm exactly which relations connect the members of the subset —
   this is a good moment to catch an accidental inclusion before saving.
9. Open **"Save selection"**, select the **"Complex — knowledge subgraph
   (owl/rdf)"** mode, choose **"Turtle (.ttl)"** from the format dropdown,
   type a name such as "weapon-system-fragment" into "Set name", and click
   **"Save"**. The status line shows "Building file…" and then "Saved:
   weapon-system-fragment.ttl" — a `.ttl` file downloads containing the real
   triples for the selected nodes, taken from the original ontology.
10. The set also now appears in **"Sets from this session"**, so it can be
    re-downloaded later in the same tab without repeating the export, as
    long as `domain.owl` stays loaded or is reloaded first.

## 12. FAQ

**Is any of my data sent anywhere?** No. FOCUS has no backend and no network
calls related to your ontology data. Parsing, layout, selection and export
all happen locally in your browser tab. You can check this yourself with
your browser's network tools, or by disconnecting from the network after the
page has loaded and confirming everything still works.

**Why are the node labels not visible on the graph?** Check the "Node
labels" toggle — if it is set to "On click", labels are not drawn
permanently on the canvas; hover your mouse over a node to see its label and
kind as a tooltip instead, or switch the toggle to "Always" to have every
label drawn on screen (best for smaller, less crowded graphs).

**Why won't my saved set load / re-download?** Session sets ("Sets from this
session") only store references to node IDs, not the actual ontology data.
If you see "Load the same file first — the set refers to its nodes.", load
the exact same file you had open when you created that set — once its nodes
are back in memory, the download link works again. Also remember these
entries disappear entirely if you close the browser tab; only the actually
downloaded export files persist on disk.

**What is the practical difference between Turtle and RDF/XML for me?**
Both formats in complex mode contain exactly the same triples — the choice
is purely about the file syntax, not the content. Turtle (`.ttl`) is more
compact and considerably easier to read if you ever open the file in a text
editor. RDF/XML (`.rdf`) is a verbose XML-based syntax that some older tools
expect specifically. If you are not constrained by a downstream tool's
requirements, Turtle is the more convenient choice to read and edit by hand.

**My ontology is huge — what should I do?** If it is above roughly the
5000-node / 18000-edge range, be aware of the known browser-crash issue in
section 10 and consider loading a smaller fragment instead of the whole
file. If it is above 300 nodes but well under that range, FOCUS will show
the readability warning but should render and work fine — just expect the
initial layout to look dense until you narrow it down with selection
operations and "Show only selected".

**Can I work offline?** Yes, once the FOCUS page itself has loaded in your
browser once. Since there is no backend and no data is ever transmitted,
loading files, selecting nodes, and exporting results all work without a
network connection.

**Why did I get a "lenient mode" warning when loading my file?** Your file
failed strict parsing and FOCUS retried with a more tolerant parser that
recovered partial results. This usually means the file has minor syntax
issues (e.g., malformed identifiers). Treat node/edge counts with caution in
this case — the exact amount of data silently skipped is not reported by the
parser. Fixing the source file and reloading is the only way to be certain
nothing was lost.

**Can two people collaborate on the same selection?** Not directly — there
is no sharing or multi-user feature. Selections and session sets live only
in your own browser tab. If you need to share a result, export it (section
7) and send the resulting file to your collaborator, who can load the same
source ontology and continue from there.
