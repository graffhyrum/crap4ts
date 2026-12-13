import { test, expect, describe } from "bun:test";
import { computeCrapScore, isCrappy, summarize } from "./score";
import { CrapError, FunctionCrap } from "../../engine/types";

describe("CRAP score", () => {
  test("comp=1, cov=1 → CRAP=1", () => {
    expect(computeCrapScore(1, 1)).toBeCloseTo(1, 5);
  });

  test("comp=1, cov=0 → CRAP=2", () => {
    expect(computeCrapScore(1, 0)).toBeCloseTo(2, 5);
  });

  test("comp=10, cov=0 → CRAP=110", () => {
    expect(computeCrapScore(10, 0)).toBeCloseTo(110, 5);
  });

  test("comp=10, cov=1 → CRAP=10", () => {
    expect(computeCrapScore(10, 1)).toBeCloseTo(10, 5);
  });

  test("null coverage treated as 0", () => {
    expect(computeCrapScore(5, null)).toBeCloseTo(computeCrapScore(5, 0), 5);
  });

  test("partial coverage", () => {
    const score = computeCrapScore(5, 0.5);
    expect(score).toBeCloseTo(5 * 5 * Math.pow(0.5, 3) + 5, 5);
  });

  test("isCrappy with threshold 30", () => {
    expect(isCrappy(30, 30)).toBe(true);
    expect(isCrappy(29.9, 30)).toBe(false);
  });
});

describe("summarize", () => {
  test("flags project when crappy percent exceeds threshold", () => {
    const functions = Array.from(
      { length: 20 },
      (_, i) =>
        new FunctionCrap(
          `fn${i}`,
          "test.ts",
          i,
          i + 1,
          1,
          i < 2 ? 0 : 1,
          i < 2 ? 35 : 1,
          i < 2,
        ),
    );
    const result = summarize(functions, 5);
    expect(result.crappyCount).toBe(2);
    expect(result.crappyPercent).toBe(10);
    expect(result.isFlagged).toBe(true);
  });

  test("does not flag when under threshold", () => {
    const functions = Array.from(
      { length: 100 },
      (_, i) => new FunctionCrap(`fn${i}`, "test.ts", i, i + 1, 1, 1, 1, false),
    );
    const result = summarize(functions, 5);
    expect(result.isFlagged).toBe(false);
  });

  test("zero functions yield crappy percent 0 and are not flagged at threshold 0", () => {
    const result = JSON.parse(JSON.stringify(summarize([], 0)));
    expect(result).toEqual({
      functions: [],
      totalFunctions: 0,
      crappyCount: 0,
      crappyPercent: 0,
      isFlagged: false,
    });
  });

  test("forReport keeps the counts and replaces the flagged set", () => {
    const summary = summarize(
      [new FunctionCrap("bad", "test.ts", 1, 2, 1, 0, 30, true)],
      0,
    );
    const report = JSON.parse(JSON.stringify(summary.forReport([], false)));
    expect(report.functions).toEqual([]);
    expect(report.totalFunctions).toBe(1);
    expect(report.crappyCount).toBe(1);
    expect(report.isFlagged).toBe(false);
  });

  test("CrapError carries its message", () => {
    const error = new CrapError("boom");
    expect(String(error)).toContain("boom");
  });

  test("does not flag when the crappy percent equals the threshold", () => {
    const functions = [
      new FunctionCrap("bad", "test.ts", 1, 2, 1, 0, 30, true),
      new FunctionCrap("ok", "test.ts", 3, 4, 1, 1, 1, false),
    ];
    const result = JSON.parse(JSON.stringify(summarize(functions, 50)));
    expect(result.crappyPercent).toBe(50);
    expect(result.isFlagged).toBe(false);
  });
});
