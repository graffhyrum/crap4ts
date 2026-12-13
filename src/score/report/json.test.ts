import { test, expect, describe } from "bun:test";
import { renderJson } from "./json";
import { FunctionCrap, ProjectSummary } from "../../engine/types";

describe("json reporter", () => {
  test("reflects filtered functions with full totalFunctions", () => {
    const filtered = new ProjectSummary(
      [new FunctionCrap("bad", "a.ts", 1, 5, 10, 0, 110, true)],
      5,
      1,
      20,
      true,
    );
    const output = renderJson(filtered);
    const parsed = JSON.parse(output);
    expect(parsed.functions).toHaveLength(1);
    expect(parsed.totalFunctions).toBe(5);
  });

  test("produces valid JSON with all fields", () => {
    const summary = new ProjectSummary(
      [new FunctionCrap("foo", "a.ts", 1, 3, 5, 0.8, 3.2, false)],
      1,
      0,
      0,
      false,
    );
    const output = renderJson(summary);
    const parsed = JSON.parse(output);
    expect(parsed.totalFunctions).toBe(1);
    expect(parsed.functions[0].name).toBe("foo");
    expect(parsed.isFlagged).toBe(false);
  });
});
