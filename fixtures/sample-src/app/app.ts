// Sample mini-program app entry (fictional data only).
// Good: literal event name, all props keys exist in the dictionary schema.
import { init, track } from "../tracking/trk";

init({
  endpoint: "https://api.example-invalid.test/track/batch",
  appVersion: "1.0.0",
  siteId: "site-demo-01",
  autoCollect: true,
});

App({
  onLaunch(launchOptions: { scene: number }) {
    track("app_launch", {
      scene: String(launchOptions.scene),
      cold_start: true,
    });
  },
});
