// Parser-layer tests: in-memory TS snippets -> expected diagnostics.
import { loadDictionary } from "../src/dictionary";
import { scan, scanSourceText } from "../src/scanner";
import {
  E_DEPRECATED_EVENT,
  E_UNKNOWN_EVENT,
  E_UNKNOWN_PROP,
  S_COMPUTED_KEY,
  S_SPREAD_KEYS,
  U_DYNAMIC_NAME,
  U_TEMPLATE_NAME,
  W_UNUSED_EVENT,
  Diagnostic,
} from "../src/types";

const dict = loadDictionary("fixtures/event_dictionary.yaml");

function codes(ds: Diagnostic[]): string[] {
  return ds.map((d) => d.code);
}

describe("parser: track call recognition", () => {
  it("finds every literal track call (identifier, qualified, optional-chain, element-access, generic)", () => {
    const src = `
      import { track } from "./trk";
      import * as trk from "./trk";
      track("app_launch", { scene: "s", cold_start: true });
      trk.track("page_view", { route: "/a" });
      void (0)?.track?.("share", { page: "/b" });
      const l: any = { track: (e: string) => e };
      l["track"]("faq_ask", { question_len: 1, hit_faq: true });
      track<string>("event_view", { event_id: "e1" });
    `;
    const { diagnostics, calledEvents } = scanSourceText("a.ts", src, dict);
    expect(diagnostics).toHaveLength(0);
    expect([...calledEvents].sort()).toEqual([
      "app_launch",
      "event_view",
      "faq_ask",
      "page_view",
      "share",
    ]);
  });

  it("does not misfire on non-track calls", () => {
    const src = `
      const track = { width: 10 };
      const area = track.width * 2;
      function trackFn() {}
      trackFn();
    `;
    const { diagnostics, calledEvents } = scanSourceText("b.ts", src, dict);
    expect(diagnostics).toHaveLength(0);
    expect(calledEvents.size).toBe(0);
  });
});

describe("parser: dictionary rules", () => {
  it("unknown event name is an error", () => {
    const { diagnostics } = scanSourceText(
      "c.ts",
      `track("no_such_event", {});`,
      dict
    );
    expect(codes(diagnostics)).toEqual([E_UNKNOWN_EVENT]);
  });

  it("deprecated event name is an error with file:line", () => {
    const src = `\n  track("auth_success", {});`;
    const { diagnostics } = scanSourceText("d.ts", src, dict);
    expect(codes(diagnostics)).toEqual([E_DEPRECATED_EVENT]);
    expect(diagnostics[0].line).toBe(2); // 1-based
  });

  it("unknown literal prop key is an error", () => {
    const src = `track("resource_view", { item_id: "x", source: "search" });`;
    const { diagnostics } = scanSourceText("e.ts", src, dict);
    expect(codes(diagnostics)).toEqual([E_UNKNOWN_PROP]);
    expect(diagnostics[0].message).toContain('"source"');
  });

  it("shorthand keys are validated like explicit keys", () => {
    const src = `const from = "hall"; track("resource_view", { item_id: "x", from });`;
    const { diagnostics } = scanSourceText("f.ts", src, dict);
    expect(diagnostics).toHaveLength(0);
  });

  it("nested object values are not key-checked (top-level keys only)", () => {
    // Local dictionary: `meta` is a known top-level key of object type.
    const localDict = {
      events: new Map([
        [
          "obj_event",
          {
            name: "obj_event",
            status: "active" as const,
            props: {
              type: "object",
              properties: { meta: { type: "object" } },
              required: ["meta"],
            },
          },
        ],
      ]),
      activeNames: ["obj_event"],
    };
    const src = `track("obj_event", { meta: { anything_goes: 1 } });`;
    const { diagnostics } = scanSourceText("g.ts", src, localDict);
    expect(diagnostics).toHaveLength(0); // nested keys are not checked
  });
});

describe("parser: uncheckable and skipped patterns", () => {
  it("interpolated template-literal event name is uncheckable, not silently skipped", () => {
    const { diagnostics } = scanSourceText(
      "h.ts",
      "const v = 'view'; track(`event_${v}`, {});",
      dict
    );
    expect(codes(diagnostics)).toEqual([U_TEMPLATE_NAME]);
  });

  it("identifier event name is uncheckable", () => {
    const { diagnostics } = scanSourceText(
      "i.ts",
      "const n = 'event_view'; track(n, {});",
      dict
    );
    expect(codes(diagnostics)).toEqual([U_DYNAMIC_NAME]);
  });

  it("computed prop key is skipped with a warning, not falsely flagged", () => {
    const src = "const k = 'signup_state'; track('event_register', { event_id: 'e', [k]: 'registered' });";
    const { diagnostics } = scanSourceText("j.ts", src, dict);
    expect(codes(diagnostics)).toEqual([S_COMPUTED_KEY]);
    expect(diagnostics[0].severity).toBe("warning");
  });

  it("spread keys are skipped with a warning, not falsely flagged", () => {
    const src = "const extra = {}; track('share', { ...extra, page: '/p' });";
    const { diagnostics } = scanSourceText("k.ts", src, dict);
    expect(codes(diagnostics)).toEqual([S_SPREAD_KEYS]);
    expect(diagnostics[0].severity).toBe("warning");
  });

  it("positions are 1-based", () => {
    const src = "\n\ntrack('nope', {});"; // line 3
    const { diagnostics } = scanSourceText("l.ts", src, dict);
    expect(diagnostics[0].line).toBe(3);
    expect(diagnostics[0].column).toBe(1);
  });
});

describe("scan: unused active events produce warnings (not errors)", () => {
  it("active never-called events appear as W-UNUSED-EVENT warnings", () => {
    const dir = "fixtures/sample-src/pages/faq"; // calls only faq_ask / faq_feedback
    const { diagnostics } = scan(dir, dict);
    const unused = diagnostics.filter((d) => d.code === W_UNUSED_EVENT);
    const unusedNames = unused.map((d) => d.message.match(/"([^"]+)"/)?.[1]);
    expect(unusedNames).toContain("event_survey_submit");
    expect(unusedNames).not.toContain("auth_success"); // deprecated, excluded
    expect(unusedNames).not.toContain("faq_ask"); // called
    expect(unused.every((d) => d.severity === "warning")).toBe(true);
  });

  it("called events do not appear in the unused list", () => {
    const { diagnostics } = scan("fixtures/sample-src", dict);
    const unusedNames = diagnostics
      .filter((d) => d.code === W_UNUSED_EVENT)
      .map((d) => d.message.match(/"([^"]+)"/)?.[1]);
    expect(unusedNames).not.toContain("app_launch");
    expect(unusedNames).not.toContain("resource_view");
    expect(unusedNames).not.toContain("share");
  });
});
