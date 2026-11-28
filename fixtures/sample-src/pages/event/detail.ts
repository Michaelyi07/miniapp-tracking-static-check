// Sample event detail page (fictional data only).
// Contains deliberate un-checkable / skipped patterns used by tests:
//   - template-literal event name          -> uncheckable U-TEMPLATE-NAME
//   - identifier event name                -> uncheckable U-DYNAMIC-NAME
//   - computed prop key                    -> skipped with warning S-COMPUTED-KEY
//   - spread prop keys                     -> skipped with warning S-SPREAD-KEYS
//   - optional-chained and qualified calls  -> still recognized as track calls
import { track } from "../tracking/trk";
import * as trk from "../tracking/trk";

Page({
  onLoad(query: { event?: string }) {
    const eventId = query.event ?? "event-demo-001";
    const verb = "register";

    // UNCHECKABLE: template literal event name cannot be resolved statically.
    track(`event_${verb}`, { event_id: eventId });

    // UNCHECKABLE: dynamic (identifier) event name.
    const name = "event_register";
    track(name, { event_id: eventId });

    // OK through a qualified call: trk.track is still a track call.
    trk.track("event_view", { event_id: eventId });

    // WARNING (skipped keys): computed property name cannot be verified.
    const key = "signup_state";
    track("event_register", { event_id: eventId, [key]: "registered" });

    // WARNING (skipped keys): spread properties cannot be verified.
    const extra = { page: "pages/event/detail" };
    track("share", { ...extra, target_type: "event", target_id: eventId });
  },
});
