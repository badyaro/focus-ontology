# FOCUS

**Interactive extraction of task-relevant subsets from OWL/RDF ontologies —
entirely in the browser.** No backend, no build step, no hosting to
administer.

**Try it: https://badyaro.github.io/focus-ontology/** — the published page is this repository, served as-is.

*Українська версія: [README.uk.md](README.uk.md).*

Developed at the [Institute of Software Systems of the National Academy of
Sciences of Ukraine](http://www.isofts.kiev.ua/) (ISS NASU) as a research
instrument for working with ontologies.

FOCUS continues the optical naming series of its ecosystem —
**LENS → OBJECTIVE → FOCUS** (ЛІНЗА → ОБ'ЄКТИВ → ФОКУС): it brings a
relevant fragment of an ontology into sharp focus.

## What it does

You have a large ontology — classes, individuals, relations between them —
and a specific task needs only a fragment of it: the concepts of one subject
area, the neighbourhood of a particular class, a subgraph around several
related concepts. FOCUS lets you select that fragment by hand, guided by the
graph, and export it.

1. Open `index.html` from any static web server (see *Running it* — a `file://`
   URL will not work).
2. Load an `.owl` / `.rdf` / `.ttl` / `.jsonld` / `.nt` / `.n3` file. Parsing
   and rendering happen entirely in the browser through the
   [oxigraph](https://github.com/oxigraph/oxigraph) WebAssembly build.
   **The file is never uploaded anywhere.**
3. Right-click a node for a context menu of eight selection operations —
   subclasses, individuals, neighbours by relation type, relations induced
   between already selected nodes, and so on.
4. Save the selection as either
   - a **simple** list of concepts (plain text / JSON / SKOS Turtle /
     SKOS RDF-XML) — a "task thesaurus"; or
   - a **complex** subgraph of the source knowledge structure (Turtle /
     RDF-XML) — the real triples of the selected nodes with their original
     predicates, closed honestly over edges whose both ends are selected.

The interface is bilingual (Ukrainian / English), switchable in the header;
the choice is kept in `localStorage` and defaults to the browser language.

## Running it

FOCUS is a static site, but it uses native ES modules and WebAssembly, both of
which browsers refuse to load over `file://`. Serve the directory instead:

```bash
git clone https://github.com/badyaro/focus-ontology.git focus && cd focus
python3 -m http.server 8000     # or: npx serve .
```

Then open `http://localhost:8000/`. The same files can be published as-is on
GitHub Pages — the workflow in `.github/workflows/pages.yml` does exactly
that, running the test suite first.

## Documentation

- User guide — [English](docs/user-guide.en.md)
  ([HTML](docs/user-guide.en.html)),
  [Ukrainian](docs/user-guide.uk.md) ([HTML](docs/user-guide.uk.html)).
- Contributing — [CONTRIBUTING.md](CONTRIBUTING.md).
- Release history — [CHANGELOG.md](CHANGELOG.md).

## Technical architecture

- **No bundler.** Native ES modules (`<script type="module">`) loaded directly
  by the browser.
- **Dependencies are vendored in `vendor/`, not pulled from a CDN** — so that
  a citation from a paper keeps working after any CDN disappears:
  - `vendor/oxigraph/` — [oxigraph](https://github.com/oxigraph/oxigraph) web
    build (`web.js` + `web_bg.wasm`): RDF parsing and serialisation;
  - `vendor/vis-network/` — [vis-network](https://github.com/visjs/vis-network)
    9.1.9: graph visualisation.
- `src/rdf-loader.js` — parsing into an `oxigraph.Store`. Lenient parsing is
  mandatory: ontologies in the wild regularly contain a few malformed IRIs,
  and a strict parser rejects the whole file over one of them. Resources whose
  IRI cannot be queried are then dropped from the graph view instead of
  crashing it.
- `src/subgraph.js` — export of the selection. The complex subgraph is built
  from the **original Store**, not from the simplified `{nodes, edges}` view,
  so the result carries the real predicates of the source ontology rather than
  synthesised `rdfs:comment "key: value"` lines.
- `src/app.js` — UI: graph (vis-network), panels, context menu, per-session
  saved selections (`sessionStorage`).
- `src/i18n.js` — UK/EN dictionary, `t(key)`.

## Development

```bash
npm test                        # node:test, no external dependencies
```

The source code is English throughout — identifiers, comments, error
messages, test names. The two interface languages live in `src/i18n.js`, and
every user-visible string goes through it; see
[CONTRIBUTING.md](CONTRIBUTING.md).

Node 18+ (tested on 18.19.1). The browser always provides the Web Crypto API;
tests on Node need the polyfill in `test/setup.js`, because oxigraph calls
`crypto.getRandomValues` even when the test itself does not.

Test fixtures in `test/fixtures/` are small synthetic ontologies written for
this repository — a scholarly-publishing sample in Turtle and RDF/XML, and a
file with one deliberately malformed IRI.

## Origin

FOCUS started as the IVA module of TERMIN, a Ukrainian military terminology
knowledge graph developed at ISS NASU, and was extracted into a standalone,
backend-free project so that it can be cited and used independently of that
system. Nothing of the TERMIN data model remains: FOCUS accepts any
OWL/RDF ontology.

## Citing

See [CITATION.cff](CITATION.cff).

## License

Licensed under the Apache License, Version 2.0 — see [LICENSE](LICENSE) and
[NOTICE](NOTICE).

Vendored dependencies keep their own licenses: oxigraph — MIT OR Apache-2.0;
vis-network — Apache-2.0 OR MIT (`vendor/vis-network/LICENSE-APACHE-2.0`,
`vendor/vis-network/LICENSE-MIT`).
