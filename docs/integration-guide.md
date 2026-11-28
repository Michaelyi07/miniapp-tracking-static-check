# Tracking SDK Integration Guide (Mini-Program)

Fictional data only; no real personal or enterprise information; no client name.
The tracking SDK core (TRK-005), buffering/retry (TRK-006), the event dictionary
(TRK-001) and the member mini-program (S3-MINI) are dependencies of this ticket
and are shown as stubs — integration points are marked **[stub]**.

Companion tool: `trk-lint` (see `README.md`) statically checks every `track()`
call against the event dictionary in CI.

---

## 1. Initialization

Initialize **once**, before any `App()` / `Page()` / `Component()` call —
`app.ts` top level is the only correct place. `init()` after page registration
is not supported.

```ts
// app.ts
import { init } from "./tracking/trk";

init({
  endpoint: "https://api.example-invalid.test/track/batch", // [stub] TRK-004 collector
  appVersion: "1.0.0",
  siteId: "site-demo-01",
  autoCollect: true,          // master switch for automatic events (section 3)
  debug: false,               // verbose validation logging (section 4)
  whitelist: ["id", "from"],  // query params allowed into automatic event props
});
```

Common errors at this step are listed in section 5. If the transport is not
wired yet (TRK-005 pending), pass `onEvent` to capture events in memory:

```ts
init({
  endpoint: "https://api.example-invalid.test/track/batch",
  appVersion: "1.0.0",
  siteId: "site-demo-01",
  onEvent: (e) => buffer.push(e), // [stub] replace with real transport
});
```

## 2. Manual track

Call `track(eventName, props)` anywhere after `init()`. The event name and
every literal prop key are validated against the event dictionary — unknown
events, deprecated events and unknown prop keys are integration errors that
`trk-lint` catches in CI (exit code non-zero).

```ts
import { track } from "./tracking/trk";

// Resource detail page — resource_view(item_id, from) per the dictionary.
track("resource_view", { item_id: "item-demo-001", from: "hall" });

// FAQ assistant — faq_ask(question_len, hit_faq).
track("faq_ask", { question_len: question.length, hit_faq: false });
```

Rules the dictionary enforces:

- The event name must exist and be `status: active`. A `deprecated` event is
  an error, not a warning.
- Literal prop keys must exist in that event's JSON Schema properties.
  Unknown keys are errors.
- Dynamic event names (identifiers, template literals with interpolation)
  cannot be verified statically; `trk-lint` reports them as *uncheckable* so
  they are never silently skipped.
- Never place personal data in props (phone numbers, ID numbers, names,
  e-mail addresses). The dictionary forbids such fields by design.

## 3. Auto-collection toggle

Automatic events are `app_launch`, `page_view` and `share` (per the
dictionary, `auto_collected: true`). Two integration methods, both gated by
`init({ autoCollect })`:

```ts
// Method A — global injection: init() patches the global App/Page/Component
// constructors once (init must run before any registration, see section 1).
init({ endpoint: "...", appVersion: "1.0.0", siteId: "...", autoCollect: true });

// Method B — per-page wrapper:
import { trackPage } from "./tracking/trk";
Page(trackPage({ /* page options */ }));
```

Turning collection off:

```ts
init({ endpoint: "...", appVersion: "1.0.0", siteId: "...", autoCollect: false });
```

- `autoCollect: false` disables **all** automatic events — including pages
  wrapped by `trackPage` (documented behavior of the switch).
- Manual `track()` calls are never affected by the switch.
- Automatic events emit only whitelisted query params (`id`, `from` by
  default); everything else is dropped before the event object is built.

Note for `trk-lint`: auto-collected events (`page_view`, `share`) are typically
never called manually in code. They appear in the *unused active events*
warning list — this is expected; warnings do not fail CI.

## 4. Debug mode

Enable verbose validation logging during development:

```ts
init({ endpoint: "...", appVersion: "1.0.0", siteId: "...", debug: true });
```

In debug mode the SDK logs, without sending anything:

- every event object as built (name, props after filtering);
- dictionary validation warnings (unknown key dropped by the whitelist,
  type mismatches) to the console;
- queue/retry state transitions when the transport is wired.

Debug mode is a development aid only: it never bypasses validation, and it
must stay `false` in release builds.

## 5. Common errors

| Symptom | Cause | Fix |
|---|---|---|
| Event never arrives | `init()` called after `App()`/`Page()` registration | Move `init()` to the top of `app.ts` |
| Two `page_view` per page | `init()` global injection **and** `trackPage` applied without the shared wrapper guard | Use one method, or keep both — the SDK de-duplicates via wrapper markers; if you see doubles, you are on an SDK version < 1.0 |
| Automatic events stop after a change | `autoCollect` switched to `false` | The switch gates every automatic event by design; re-enable or use manual `track()` |
| Phone number / e-mail in props | Query whitelist too permissive | Keep `whitelist: ["id", "from"]`; personal data must never enter props |
| `trk-lint` exit code non-zero | Unknown event, unknown prop key, or deprecated event in code | Fix the call site (file:line is printed); `deprecated` means "do not use in new code" |
| `trk-lint` reports *uncheckable* | Dynamic event name (identifier or interpolated template literal) | Use a literal event name so the call can be verified |
| `trk-lint` warns *unused active event* | Dictionary event never called in code | For manual events: remove the event from the dictionary or implement the call. Auto-collected events appearing here is expected — warnings do not fail CI |
| Duplicate events after retry | Missing `event_id` dedup on the server | Server-side dedup (24h window) is TRK-006's contract; ensure the transport passes the client-generated `event_id` |
