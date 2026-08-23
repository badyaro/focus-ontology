# Contributing to FOCUS

Thanks for your interest. FOCUS is a small, deliberately dependency-light
research tool; contributions are welcome, and so are bug reports about
ontologies that it fails to load.

## Ground rules

- **License.** By contributing you agree that your contribution is licensed
  under the Apache License 2.0, the license of this project (see `LICENSE`).
- **Languages.** Source code is English throughout: identifiers, comments,
  JSDoc, log messages, error messages and test names. Issues and pull
  requests are welcome in English or Ukrainian.
  Anything the user sees in the interface is the exception — it must go
  through `src/i18n.js` and be provided in **both** Ukrainian and English.
  User-facing documentation exists in both languages as well
  (`README.md` / `README.uk.md`, `docs/user-guide.en.*` /
  `docs/user-guide.uk.*`).
- **No new runtime dependencies.** The tool must keep working from a plain
  static server with no build step. Anything third-party is vendored under
  `vendor/` together with its license file and recorded in `NOTICE`.

## Development

```bash
git clone https://github.com/badyaro/focus-ontology.git focus && cd focus
npm test                        # node:test, Node 18+
python3 -m http.server 8000     # then open http://localhost:8000/
```

There is no bundler and no install step: `src/` is loaded by the browser as
native ES modules. A `file://` URL will not work — browsers block ES modules
and WebAssembly loaded that way.

## Before opening a pull request

1. `npm test` is green. Tests live in `test/` and use only `node:test`.
2. New or substantially changed functions carry a one- or two-line JSDoc
   saying what they are for.
3. Fixtures you add to `test/fixtures/` are your own work or carry a license
   compatible with Apache-2.0, and stay small — this repository ships the
   WebAssembly runtime already.
4. UI changes keep both interface languages in sync.

## Reporting a problem with an ontology

Ontologies in the wild are messy, and load failures are the most useful bug
reports for this project. If a file fails to load or renders incorrectly,
please include the format, roughly how many triples it has, the message shown
in the browser console, and — if the file may be shared — a minimal excerpt
that reproduces the problem.
