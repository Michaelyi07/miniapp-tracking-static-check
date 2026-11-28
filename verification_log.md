# Verification Log — trk-lint (#2648)

All commands were run for real on this machine; outputs below are raw.
No "expected output" wording: every block is the actual captured output.

- Environment: Windows (bash shell), Node.js v22.22.2, TypeScript 5.9.3,
  Jest 29.7.0, ts-node 10.9.2. Dependencies installed via `npm install`
  (typescript ^5.5.4, yaml ^2.4.5, jest 29.7.0, ts-jest 29.1.4).
- Date: 2026-11-28.

## 1. Build / type check

```
$ npx tsc --noEmit
(exit 0, no output)
```

## 2. Full test suite

```
$ npx jest --verbose
Test Suites: 3 passed, 3 total
Tests:       26 passed, 26 total
Snapshots:   0 total
Time:        60.205 s
```

26 tests, 0 failed. Coverage of the promised assertions:
- five guide sections exist (tests/guide.test.ts, 6 tests)
- all track calls found incl. qualified / optional-chain / element-access /
  generic variants (tests/scanner.test.ts "finds every literal track call")
- unknown event = error; deprecated event = error (with file:line)
- unknown prop key = error
- unused active event = warning (never errors)
- template-literal / identifier event names = uncheckable (not silently skipped)
- computed / spread keys skipped with warning, not falsely flagged
- exit codes: errors -> non-zero, warnings-only -> 0, usage error -> 2
  (tests/cli.e2e.test.ts, real subprocess via spawnSync)
- 1-based file:line:col output (parser + CLI assertions)

## 3. Sample scan — errors present, exit code non-zero

```
$ npx ts-node src/cli.ts --dict fixtures/event_dictionary.yaml --src fixtures/sample-src
error  D:\...\2648_trk_lint\fixtures\sample-src\pages\resource\detail.ts:16:28  unknown prop key "source" for event "resource_view" (not in the event schema)  (E-UNKNOWN-PROP)
error  D:\...\2648_trk_lint\fixtures\sample-src\pages\resource\detail.ts:19:5  unknown event "resourse_view" (not in the dictionary)  (E-UNKNOWN-EVENT)
error  D:\...\2648_trk_lint\fixtures\sample-src\pages\resource\detail.ts:22:5  event "auth_success" is deprecated (do not use in new code)  (E-DEPRECATED-EVENT)
uncheckable  D:\...\2648_trk_lint\fixtures\sample-src\pages\event\detail.ts:17:5  interpolated template-literal event name cannot be checked statically (not silently skipped)  (U-TEMPLATE-NAME)
uncheckable  D:\...\2648_trk_lint\fixtures\sample-src\pages\event\detail.ts:21:5  dynamic event name cannot be checked statically (not silently skipped)  (U-DYNAMIC-NAME)
warning  (dictionary)  active dictionary event "page_view" is never called in the scanned source  (W-UNUSED-EVENT)
warning  (dictionary)  active dictionary event "resource_publish" is never called in the scanned source  (W-UNUSED-EVENT)
warning  (dictionary)  active dictionary event "connect_request" is never called in the scanned source  (W-UNUSED-EVENT)
warning  (dictionary)  active dictionary event "event_checkin" is never called in the scanned source  (W-UNUSED-EVENT)
warning  (dictionary)  active dictionary event "event_survey_submit" is never called in the scanned source  (W-UNUSED-EVENT)
warning  D:\...\2648_trk_lint\fixtures\sample-src\pages\event\detail.ts:28:50  computed property name cannot be verified; key is skipped (not falsely flagged)  (S-COMPUTED-KEY)
warning  D:\...\2648_trk_lint\fixtures\sample-src\pages\event\detail.ts:32:22  spread properties cannot be verified; keys are skipped (not falsely flagged)  (S-SPREAD-KEYS)
trk-lint: 5 error(s), 7 warning(s)
```

The same command inside CI (ci-example/trk-lint.yml) fails the job on this
exit code. A minimal reproduction of the CI failure mode — one injected bad
event name — is automated in tests/cli.e2e.test.ts ("injected bad event name
fails with non-zero exit and a clear error line"), which creates a temp file
with `track("totally_unknown_event", {})` and asserts exit status 1 and the
`E-UNKNOWN-EVENT` line in stdout. It passed in the suite above.

## 4. Warnings-only scan — exit code zero

```
$ npx ts-node src/cli.ts --dict fixtures/event_dictionary.yaml --src fixtures/sample-src/pages/faq
warning  (dictionary)  active dictionary event "app_launch" is never called in the scanned source  (W-UNUSED-EVENT)
warning  (dictionary)  active dictionary event "page_view" is never called in the scanned source  (W-UNUSED-EVENT)
... (10 W-UNUSED-EVENT lines in total)
trk-lint: 0 error(s), 10 warning(s)
```
Exit code: 0. Warnings never fail the build.
