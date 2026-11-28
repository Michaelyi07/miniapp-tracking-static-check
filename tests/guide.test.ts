// The integration guide must contain the five mandated sections (AC 3).
import * as fs from "fs";

const guide = fs.readFileSync("docs/integration-guide.md", "utf-8");

describe("integration guide: five mandated sections", () => {
  const sections = [
    "## 1. Initialization",
    "## 2. Manual track",
    "## 3. Auto-collection toggle",
    "## 4. Debug mode",
    "## 5. Common errors",
  ];

  it.each(sections)("contains section %s", (s) => {
    expect(guide).toContain(s);
  });

  it("each section includes a runnable example or an error table", () => {
    expect(guide).toMatch(/## 1\. Initialization[\s\S]*```ts[\s\S]*## 2\./);
    expect(guide).toMatch(/## 2\. Manual track[\s\S]*```ts[\s\S]*## 3\./);
    expect(guide).toMatch(/## 3\. Auto-collection toggle[\s\S]*```ts[\s\S]*## 4\./);
    expect(guide).toMatch(/## 4\. Debug mode[\s\S]*```ts[\s\S]*## 5\./);
    expect(guide).toMatch(/## 5\. Common errors[\s\S]*\| Symptom \|/);
  });
});
