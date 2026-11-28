# Error Examples

Each example below corresponds to a deliberate violation in
`fixtures/sample-src/`. All data is fictional; no client name.

Run against the sample tree:

```bash
npm run lint:sample
# exit code 1 (errors present)
```

## Errors (CI fails, exit non-zero)

| Code | Example | Output line (excerpt) |
|---|---|---|
| `E-UNKNOWN-EVENT` | `track("resourse_view", …)` — typo of `resource_view` (fixtures/sample-src/pages/resource/detail.ts:19) | `error …\pages\resource\detail.ts:19:5 unknown event "resourse_view" (not in the dictionary) (E-UNKNOWN-EVENT)` |
| `E-UNKNOWN-PROP` | `track("resource_view", { item_id: …, source: "search" })` — schema defines `from`, not `source` (detail.ts:16) | `error …\pages\resource\detail.ts:16:28 unknown prop key "source" for event "resource_view" (not in the event schema) (E-UNKNOWN-PROP)` |
| `E-DEPRECATED-EVENT` | `track("auth_success", {})` — dictionary `status: deprecated` (detail.ts:22) | `error …\pages\resource\detail.ts:22:5 event "auth_success" is deprecated (do not use in new code) (E-DEPRECATED-EVENT)` |
| `U-TEMPLATE-NAME` | `` track(`event_${verb}`, …) `` — interpolated name cannot be checked statically (fixtures/sample-src/pages/event/detail.ts:17) | `uncheckable …\pages\event\detail.ts:17:5 interpolated template-literal event name cannot be checked statically (U-TEMPLATE-NAME)` |
| `U-DYNAMIC-NAME` | `track(name, …)` where `name` is an identifier (event/detail.ts:21) | `uncheckable …\pages\event\detail.ts:21:5 dynamic event name cannot be checked statically (U-DYNAMIC-NAME)` |

## Warnings (CI passes, exit 0)

| Code | Example | Output line (excerpt) |
|---|---|---|
| `W-UNUSED-EVENT` | `event_survey_submit` is `active` in the dictionary but never called in the scanned source | `warning (dictionary) active dictionary event "event_survey_submit" is never called in the scanned source (W-UNUSED-EVENT)` |
| `S-COMPUTED-KEY` | `track("event_register", { event_id: …, [key]: "registered" })` (event/detail.ts:28) | `warning …\pages\event\detail.ts:28:50 computed property name cannot be verified; key is skipped (not falsely flagged) (S-COMPUTED-KEY)` |
| `S-SPREAD-KEYS` | `track("share", { ...extra, target_type: "event", … })` (event/detail.ts:32) | `warning …\pages\event\detail.ts:32:22 spread properties cannot be verified; keys are skipped (not falsely flagged) (S-SPREAD-KEYS)` |

## Behavior summary

- Any `error` (or `uncheckable`, unless `--allow-dynamic`) → exit code 1.
- Warnings only → exit code 0. Unused-event and skipped-key warnings never
  fail CI.
- `--max-warnings N` optionally fails the job when warnings exceed N.
