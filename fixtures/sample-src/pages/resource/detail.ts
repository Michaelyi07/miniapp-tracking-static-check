// Sample resource detail page (fictional data only).
// Contains deliberate violations used by the error examples and tests:
//   - unknown event name (typo)            -> error E-UNKNOWN-EVENT
//   - unknown prop key                     -> error E-UNKNOWN-PROP
//   - deprecated event name                -> error E-DEPRECATED-EVENT
import { track } from "../tracking/trk";

Page({
  onLoad(query: { item?: string; src?: string }) {
    const itemId = query.item ?? "item-demo-001";

    // OK: event exists and is active; keys match the schema.
    track("resource_view", { item_id: itemId, from: "hall" });

    // ERROR: unknown prop key `source` (schema defines `from`).
    track("resource_view", { item_id: itemId, source: "search" });

    // ERROR: unknown event name (typo of resource_view).
    track("resourse_view", { item_id: itemId, from: "search" });

    // ERROR: deprecated event (status: deprecated in the dictionary).
    track("auth_success", {});

    void query.src;
  },
});
