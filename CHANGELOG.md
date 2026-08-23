# Changelog

All notable changes to FOCUS are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] — 2026-08-23

First public release.

### Added

- Client-side parsing of `.owl`, `.rdf`, `.xml`, `.ttl`, `.jsonld`, `.nt` and
  `.n3` files through the vendored oxigraph WebAssembly build. The file is
  read in the browser and never uploaded anywhere.
- Graph view (vis-network) with class / individual / property node kinds,
  labels from `rdfs:label` or `skos:prefLabel`, and a details panel for the
  current concept.
- Eight selection operations in the right-click context menu: subclasses,
  individuals, neighbours by relation type, relations induced between the
  already selected nodes, and so on.
- Simple export of the selection as a concept list — plain text, JSON, SKOS
  Turtle or SKOS RDF/XML — usable as a task thesaurus.
- Complex export of the selection as a subgraph of the source ontology, built
  from the original triple store, so that it carries the real predicates of
  the source and is closed over edges whose both ends are selected.
- Per-session saved selections (`sessionStorage`), so a set can be downloaded
  again without being picked twice.
- Bilingual interface (Ukrainian / English) with the choice remembered in
  `localStorage` and defaulting to the browser language.
- User guide in Ukrainian and English, in Markdown and HTML, reachable from
  the Help link in the header.
- Test suite on `node:test` with synthetic fixtures, and a GitHub Pages
  workflow that runs it before publishing.

### Fixed

- Malformed IRIs no longer break graph construction. Lenient parsing leaves
  such IRIs in the store, and any query on one of them threw `URIError`,
  taking down the whole load of an otherwise valid ontology.

[Unreleased]: https://github.com/badyaro/focus-ontology/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/badyaro/focus-ontology/releases/tag/v1.0.0
