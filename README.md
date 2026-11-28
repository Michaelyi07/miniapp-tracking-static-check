# trk-lint — Tracking Integration Guide & Static Check

CI static check that validates every `track()` call in a mini-program
(TypeScript/JavaScript) source tree against the event dictionary, plus the
SDK integration guide it accompanies. Fictional test data only; no client
name; no third-party analytics SDK; nothing sends data anywhere (the lint
tool only reads local files).

## What is inside

| Path | Content |
|---|---|
| `docs/integration-guide.md` | Integration guide with the five mandated sections: initialization, manual track, auto-collection toggle, debug mode, common errors |
| `src/trk-lint` (`src/cli.ts`, `src/scanner.ts`, `src/dictionary.ts`, `src/types.ts`) | The CI static-check script (TypeScript Compiler API — AST-based, not naive regex) |
| `docs/error-examples.md` | Error/warning examples with real output lines |
| `fixtures/event_dictionary.yaml` | Event dictionary stub (TRK-001 structure: name / trigger / auto_collected / props JSON Schema / version / status) |
| `fixtures/sample-src/` | Sample mini-program source tree with deliberate good and bad calls |
| `ci-example/trk-lint.yml` | CI configuration snippet (GitHub Actions) |
| `tests/` | Parser-layer tests, CLI end-to-end tests (exit codes), guide-section test |

## How trk-lint works

- Parses each `.ts/.tsx/.js/.jsx` file with `ts.createSourceFile` (pure
  syntax layer; no type checker needed for call-shape matching) and walks the
  AST with a recursive `ts.forEachChild`.
- Recognizes `track(...)` calls: the callee is the identifier `track`, a
  **local alias** bound to `track` at the syntax layer (`import { track as tr }`,
  `const t = track;`), a property access with suffix name `track`
  (`trk.track(...)`, `a?.track(...)`), or an element access with a
  string-literal argument (`list["track"](...)`). Generic calls
  `track<T>(...)` are handled (`typeArguments` never shifts `arguments`).
- **Event name** (first argument): string literals and
  no-substitution template literals are checked against the dictionary —
  unknown event → error, `deprecated` event → error. Interpolated template
  literals and identifiers are reported as **uncheckable** (never silently
  skipped).
- **Props** (second argument): top-level literal keys of the object literal
  must exist in that event's JSON Schema properties — unknown key → error.
  Computed property names and spread assignments are skipped with a warning,
  not falsely flagged. Shorthand keys (`{ foo }`) are validated like explicit
  keys. Nested objects are not key-checked (top-level keys only).
- **Unused events**: dictionary events with `status: active` never called in
  code produce a **warning** (not an error). Auto-collected events
  (`page_view`, `share`) appearing here is expected.
- **Exit codes**: any error → 1; warnings only → 0; usage/IO problem → 2.
  `--max-warnings N` optionally fails when warnings exceed N;
  `--allow-dynamic` makes uncheckable dynamic names stop failing the job
  (they are still printed, and counted in the warnings line).

### Documented limitations (declared, never hidden)

- Dynamically generated call sites (the `track` function passed around in
  non-trivial ways, e.g. stored in an array/object and invoked indirectly)
  are not recognized — they produce no false positives, but can be missed;
  review such code manually. Direct aliases (`import { track as tr }`,
  `const t = track;`) **are** recognized.
- `typeArguments`-level and value-level (type/range) checks are out of scope;
  trk-lint validates event names and prop keys.

## Running

```bash
npm install
npm run build          # tsc --noEmit, 0 errors
npm run lint:sample    # scans fixtures/sample-src -> errors, exit 1
npm test               # full test suite (parser + CLI e2e + guide)
```

Wiring into the mini-program repository's CI: copy
`ci-example/trk-lint.yml` to `.github/workflows/trk-lint.yml` and adjust the
two paths (`working-directory`, `--src`). The job fails (non-zero exit) when
any error is found; warnings-only passes.

## Dictionary (TRK-001) integration points [stub]

- Dictionary file: `fixtures/event_dictionary.yaml` — replace with the real
  `track/event_dictionary.yaml` (same structure) when TRK-001 lands.
- SDK stub: `fixtures/sample-src/tracking/trk.ts` — `init` / `track` /
  `trackPage` shape aligned with the family SDK; the real transport lands
  with TRK-005/006/007.
- Member mini-program (S3-MINI): the scanned source tree — pass the real
  mini-program repository path via `--src` once S3-MINI lands; the sample
  tree under `fixtures/sample-src/` stands in for it (mock-shaped usage).

## Verification

See `verification_log.md` for the real commands and raw outputs (test suite,
sample scan, exit-code behavior, injected bad-name CI failure).
