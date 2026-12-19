import { describe, expect, it } from "vitest";
import { analyzeJson } from "../../../src/tools/json/analysis";
import { createJsonFoldSteps } from "../../../src/tools/json/folding";

describe("JSON fold steps", () => {
  it("creates collapse, level, and expand steps for formatted JSON depth", () => {
    expect(createJsonFoldSteps(4).map((step) => step.label)).toEqual([
      "全部折叠",
      "展开 1 级",
      "展开 2 级",
      "展开 3 级",
      "全部展开"
    ]);
  });

  it("caps concrete level steps at level 9", () => {
    const labels = createJsonFoldSteps(12).map((step) => step.label);

    expect(labels).toContain("展开 9 级");
    expect(labels).not.toContain("展开 10 级");
    expect(labels.at(-1)).toBe("全部展开");
  });

  it("calculates nested JSON object and array depth", () => {
    expect(analyzeJson('{"a":[{"b":{"c":true}}]}').maxDepth).toBe(4);
    expect(analyzeJson('"text"').maxDepth).toBe(0);
  });
});
