// End-to-end CLI tests: real subprocess, exit codes and output format.
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const DICT = "fixtures/event_dictionary.yaml";
const CLI = "src/cli.ts";

function run(args: string[]) {
  return spawnSync("npx", ["ts-node", CLI, "--dict", DICT, ...args], {
    encoding: "utf-8",
    shell: process.platform === "win32",
  });
}

describe("CLI exit codes", () => {
  it("errors in the sample tree -> exit non-zero with a clear error line", () => {
    const r = run(["--src", "fixtures/sample-src"]);
    expect(r.status).not.toBe(0);
    expect(r.stdout).toContain("E-UNKNOWN-EVENT");
    expect(r.stdout).toContain("E-DEPRECATED-EVENT");
    expect(r.stdout).toContain("E-UNKNOWN-PROP");
    expect(r.stdout).toMatch(/error\s+\S+\.ts:\d+:\d+/); // file:line:col format
  });

  it("warnings-only scan -> exit 0", () => {
    const r = run(["--src", "fixtures/sample-src/pages/faq"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("W-UNUSED-EVENT");
    expect(r.stdout).toContain("0 error(s)");
  });

  it("injected bad event name fails with non-zero exit and a clear error line (CI behavior)", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trk-lint-"));
    const file = path.join(tmp, "injected.ts");
    fs.writeFileSync(file, 'track("totally_unknown_event", {});\n');
    const r = run(["--src", tmp]);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("E-UNKNOWN-EVENT");
    expect(r.stdout).toContain("totally_unknown_event");
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("--allow-dynamic downgrades uncheckable names (deprecated/unknown stay errors)", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trk-lint-"));
    const file = path.join(tmp, "dyn.ts");
    fs.writeFileSync(file, "const n = 'event_view'; track(n, {});\n");
    const ok = run(["--src", tmp, "--allow-dynamic"]);
    expect(ok.status).toBe(0);
    const bad = run(["--src", tmp]);
    expect(bad.status).not.toBe(0);
    expect(bad.stdout).toContain("U-DYNAMIC-NAME");
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("--max-warnings N fails when warnings exceed N", () => {
    const r = run(["--src", "fixtures/sample-src/pages/faq", "--max-warnings", "3"]);
    expect(r.status).toBe(1);
    const r2 = run(["--src", "fixtures/sample-src/pages/faq", "--max-warnings", "50"]);
    expect(r2.status).toBe(0);
  });

  it("missing arguments -> exit 2 (usage)", () => {
    const r = spawnSync("npx", ["ts-node", CLI], {
      encoding: "utf-8",
      shell: process.platform === "win32",
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage:");
  });
});
