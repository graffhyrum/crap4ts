import { describe, expect, test } from "bun:test";
import {
  clampText,
  parseGateConfig,
  parseProjectSummary,
  parseTriageResult,
} from "../model/parse";

describe("parseProjectSummary", () => {
  test("accepts a consistent summary", () => {
    expect(JSON.parse(JSON.stringify(parseProjectSummary(summary())))).toEqual(
      summary(),
    );
  });

  test("accepts zero functions and a zero percent", () => {
    const raw = {
      functions: [],
      totalFunctions: 0,
      crappyCount: 0,
      crappyPercent: 0,
      isFlagged: false,
    };
    expect(JSON.parse(JSON.stringify(parseProjectSummary(raw)))).toEqual(raw);
  });

  test("rejects a negative total and a negative crappy count", () => {
    expect(
      parseProjectSummary({
        functions: [],
        totalFunctions: -1,
        crappyCount: 0,
        crappyPercent: 0,
        isFlagged: false,
      }),
    ).toBeNull();
    expect(
      parseProjectSummary({
        functions: [],
        totalFunctions: 0,
        crappyCount: -1,
        crappyPercent: 0,
        isFlagged: false,
      }),
    ).toBeNull();
  });

  test("rejects a fractional totalFunctions", () => {
    expect(
      parseProjectSummary({
        functions: [],
        totalFunctions: 0.5,
        crappyCount: 0,
        crappyPercent: 0,
        isFlagged: false,
      }),
    ).toBeNull();
  });

  test("rejects a negative percent and a non-number percent", () => {
    expect(parseProjectSummary(summary({ crappyPercent: -1 }))).toBeNull();
    expect(parseProjectSummary(summary({ crappyPercent: "100" }))).toBeNull();
    expect(
      parseProjectSummary(summary({ crappyPercent: Number.NaN })),
    ).toBeNull();
  });

  test("accepts coverage 1 and 0.5, equal lines, and a zero score", () => {
    expect(
      parseProjectSummary(summary({ functions: [fn({ coverage: 1 })] })),
    ).not.toBeNull();
    expect(
      parseProjectSummary(summary({ functions: [fn({ coverage: 0.5 })] })),
    ).not.toBeNull();
    expect(
      parseProjectSummary(
        summary({ functions: [fn({ startLine: 4, endLine: 4 })] }),
      ),
    ).not.toBeNull();
    expect(
      parseProjectSummary(summary({ functions: [fn({ crapScore: 0 })] })),
    ).not.toBeNull();
  });

  test("accepts a name of length 240", () => {
    expect(
      parseProjectSummary(
        summary({ functions: [fn({ name: "n".repeat(240) })] }),
      ),
    ).not.toBeNull();
  });

  test.each([
    ["non-record", null],
    ["functions not an array", summary({ functions: {} })],
    ["negative totalFunctions", summary({ totalFunctions: -1 })],
    ["fractional crappyCount", summary({ crappyCount: 0.5 })],
    ["crappyPercent above 100", summary({ crappyPercent: 101 })],
    ["non-boolean isFlagged", summary({ isFlagged: "yes" })],
    ["invalid function entry", summary({ functions: [null] })],
    [
      "crappyCount disagrees with list",
      summary({ crappyCount: 0, crappyPercent: 0 }),
    ],
    [
      "more functions than total",
      summary({
        functions: [fn(), fn({ isCrappy: false })],
        totalFunctions: 1,
      }),
    ],
    [
      "crappyCount above total",
      summary({ functions: [fn(), fn()], totalFunctions: 1, crappyCount: 2 }),
    ],
    [
      "percent disagrees with counts",
      summary({ totalFunctions: 2, crappyPercent: 100 }),
    ],
  ])("rejects %s", (_label, raw) => {
    expect(parseProjectSummary(raw)).toBeNull();
  });

  test.each([
    ["non-record function", "x"],
    ["unsafe name", fn({ name: "a;b" })],
    ["over-long name", fn({ name: "n".repeat(241) })],
    ["unsafe filePath", fn({ filePath: 1 })],
    ["startLine below 1", fn({ startLine: 0 })],
    ["endLine before startLine", fn({ startLine: 3, endLine: 2 })],
    ["complexity below 1", fn({ complexity: 0 })],
    ["coverage above 1", fn({ coverage: 2 })],
    ["coverage of 1.5", fn({ coverage: 1.5 })],
    ["coverage below 0", fn({ coverage: -0.1 })],
    ["negative crapScore", fn({ crapScore: -1 })],
    ["NaN crapScore", fn({ crapScore: Number.NaN })],
    ["infinite crapScore", fn({ crapScore: Number.POSITIVE_INFINITY })],
    ["name with a newline", fn({ name: "a\nb" })],
    ["non-boolean isCrappy", fn({ isCrappy: 1 })],
  ])("rejects a function with %s", (_label, item) => {
    expect(parseProjectSummary(summary({ functions: [item] }))).toBeNull();
  });
});

describe("parseGateConfig", () => {
  test("accepts a valid config", () => {
    expect(JSON.parse(JSON.stringify(parseGateConfig(gate())))).toEqual(gate());
  });

  test("accepts threshold 0 and 1000 and project threshold 0", () => {
    expect(parseGateConfig(gate({ threshold: 0 }))).not.toBeNull();
    expect(parseGateConfig(gate({ threshold: 1000 }))).not.toBeNull();
    expect(parseGateConfig(gate({ projectThreshold: 0 }))).not.toBeNull();
  });

  test.each([
    ["non-record", []],
    ["wrong version", gate({ version: 2 })],
    ["blank coverageCommand", gate({ coverageCommand: "  " })],
    ["unsafe coverageCommand", gate({ coverageCommand: "bun test | sh" })],
    ["unsafe crapArgs", gate({ crapArgs: ["a&b"] })],
    ["threshold above 1000", gate({ threshold: 1001 })],
    ["threshold below 0", gate({ threshold: -1 })],
    ["projectThreshold of 100", gate({ projectThreshold: 100 })],
    ["projectThreshold below 0", gate({ projectThreshold: -1 })],
    ["crapArgs not an array", gate({ crapArgs: "nope" })],
    ["crapArgs containing a number", gate({ crapArgs: ["ok", 1] })],
  ])("rejects %s", (_label, raw) => {
    expect(parseGateConfig(raw)).toBeNull();
  });
});

describe("parseTriageResult report path", () => {
  test("rejects a report path of length 4096", () => {
    expect(
      parseTriageResult(report("a".repeat(4096)), process.cwd()),
    ).toBeNull();
  });

  test("accepts a report path of length 4095 inside the repo", () => {
    const path = "a".repeat(4095);
    expect(
      JSON.parse(
        JSON.stringify(parseTriageResult(report(path), process.cwd())),
      ),
    ).toEqual({
      version: 1,
      isFlagged: false,
      crappyPercent: 0,
      action: null,
      remaining: 0,
      report: path,
    });
  });

  test("rejects a report path that contains a control character", () => {
    expect(parseTriageResult(report("a\nb"), process.cwd())).toBeNull();
  });

  test("rejects a report path that contains a shell metacharacter", () => {
    expect(parseTriageResult(report("a;b"), process.cwd())).toBeNull();
  });

  test("rejects a report path that contains a format character", () => {
    expect(parseTriageResult(report("a\u200bb"), process.cwd())).toBeNull();
  });
});

describe("clampText", () => {
  test("keeps the first character", () => {
    expect(clampText("h", "fallback")).toBe("h");
  });
});

function report(path: string) {
  return {
    version: 1,
    isFlagged: false,
    crappyPercent: 0,
    action: null,
    remaining: 0,
    report: path,
  };
}

function summary(overrides: Record<string, unknown> = {}) {
  return {
    functions: [fn()],
    totalFunctions: 1,
    crappyCount: 1,
    crappyPercent: 100,
    isFlagged: true,
    ...overrides,
  };
}

function fn(overrides: Record<string, unknown> = {}) {
  return {
    name: "f",
    filePath: "src/a.ts",
    startLine: 1,
    endLine: 2,
    complexity: 1,
    coverage: 0,
    crapScore: 2,
    isCrappy: true,
    ...overrides,
  };
}

function gate(overrides: Record<string, unknown> = {}) {
  return {
    version: 1 as const,
    coverageCommand: "bun test --coverage",
    crapArgs: ["-c", "coverage/lcov.info"],
    threshold: 30,
    projectThreshold: 5,
    ...overrides,
  };
}
