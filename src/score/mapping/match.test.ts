import { test, expect, describe } from "bun:test";
import { matchFunctions } from "./match";
import {
  FileCoverage,
  FunctionInfo,
  StatementCoverage,
} from "../../engine/types";
import path from "path";

function info(
  name: string,
  file: string,
  startLine: number,
  endLine: number,
  complexity: number,
): FunctionInfo {
  return new FunctionInfo(name, abs(file), startLine, endLine, complexity);
}

function lines(
  count: number,
  hit: (line: number) => number,
): StatementCoverage[] {
  return Array.from(
    { length: count },
    (_, i) => new StatementCoverage(i + 1, i + 1, hit(i + 1)),
  );
}

function covered(file: string, statements: StatementCoverage[]): FileCoverage {
  return new FileCoverage(abs(file), statements);
}

function abs(file: string): string {
  return path.resolve(file);
}

function scored(
  functions: FunctionInfo[],
  coverage: FileCoverage[],
): { name: string; coverage: number | null }[] {
  return JSON.parse(JSON.stringify(matchFunctions(functions, coverage, 30)));
}

describe("function-to-coverage matching", () => {
  test("coverage records round-trip through JSON", () => {
    const file = new FileCoverage("a.ts", [new StatementCoverage(1, 2, 3)]);
    expect(JSON.parse(JSON.stringify(file))).toEqual({
      filePath: "a.ts",
      statements: [{ startLine: 1, endLine: 2, hits: 3 }],
    });
  });

  test("full coverage yields score near complexity", () => {
    const functions = [info("foo", "a.ts", 1, 3, 1)];
    const coverage = [
      covered(
        "a.ts",
        lines(3, () => 1),
      ),
    ];
    const result = matchFunctions(functions, coverage, 30);
    expect(result[0].coverage).toBe(1);
    expect(result[0].crapScore).toBeCloseTo(1, 5);
  });

  test("no coverage data yields null coverage", () => {
    const functions = [info("foo", "a.ts", 1, 3, 5)];
    const result = matchFunctions(functions, [], 30);
    expect(result[0].coverage).toBeNull();
    expect(result[0].crapScore).toBeCloseTo(30, 5);
  });

  test("partial coverage", () => {
    const functions = [info("foo", "a.ts", 1, 4, 2)];
    const coverage = [
      covered(
        "a.ts",
        lines(4, (line) => (line % 2 === 1 ? 1 : 0)),
      ),
    ];
    const result = matchFunctions(functions, coverage, 30);
    expect(result[0].coverage).toBe(0.5);
  });

  test("nested function lines excluded from parent coverage", () => {
    const functions = [
      info("outer", "a.ts", 1, 10, 2),
      info("inner", "a.ts", 3, 7, 2),
    ];
    const result = matchFunctions(
      functions,
      [
        covered(
          "a.ts",
          lines(10, () => 1),
        ),
      ],
      30,
    );
    const outer = result.find((f) => f.name === "outer");
    const inner = result.find((f) => f.name === "inner");
    expect(inner?.coverage).toBe(1);
    expect(outer?.coverage).toBe(1);
  });

  test("warns once when a file has no coverage data", () => {
    const warnings: string[] = [];
    const functions = [info("a", "a.ts", 1, 2, 1), info("b", "a.ts", 4, 5, 1)];
    matchFunctions(functions, [], 30, (msg) => warnings.push(msg));
    expect(warnings).toEqual([`Warning: no coverage data for ${abs("a.ts")}`]);
  });

  test("does not warn when the file has coverage data", () => {
    const warnings: string[] = [];
    matchFunctions(
      [info("a", "a.ts", 1, 1, 1)],
      [covered("a.ts", [new StatementCoverage(1, 1, 1)])],
      30,
      (msg) => warnings.push(msg),
    );
    expect(warnings).toEqual([]);
  });

  test("no statements inside the function score coverage 0", () => {
    const rows = scored(
      [info("foo", "a.ts", 5, 6, 4)],
      [covered("a.ts", [new StatementCoverage(1, 1, 1)])],
    );
    expect(rows[0].coverage).toBe(0);
  });

  test("one covered statement scores coverage 1", () => {
    const rows = scored(
      [info("foo", "a.ts", 2, 2, 1)],
      [covered("a.ts", [new StatementCoverage(2, 2, 1)])],
    );
    expect(rows[0].coverage).toBe(1);
  });

  test("a 0-hit statement is uncovered and a 1-hit statement is covered", () => {
    const rows = scored(
      [info("foo", "a.ts", 1, 2, 1)],
      [
        covered("a.ts", [
          new StatementCoverage(1, 1, 0),
          new StatementCoverage(2, 2, 1),
        ]),
      ],
    );
    expect(rows[0].coverage).toBe(0.5);
  });

  test("a statement on the function edges counts and one a line outside does not", () => {
    const rows = scored(
      [info("foo", "a.ts", 5, 10, 1)],
      [
        covered("a.ts", [
          new StatementCoverage(4, 10, 0),
          new StatementCoverage(5, 10, 1),
          new StatementCoverage(5, 11, 0),
        ]),
      ],
    );
    expect(rows[0].coverage).toBe(1);
  });

  test("a nested function that starts on the parent line is left out of the parent", () => {
    const rows = scored(
      [info("outer", "a.ts", 5, 10, 1), info("inner", "a.ts", 5, 8, 1)],
      [
        covered(
          "a.ts",
          [5, 6, 7, 8, 9, 10].map(
            (line) => new StatementCoverage(line, line, line === 5 ? 0 : 1),
          ),
        ),
      ],
    );
    expect(rows.find((fn) => fn.name === "outer")?.coverage).toBe(1);
  });

  test("a nested function that ends on the parent line is left out of the parent", () => {
    const rows = scored(
      [info("outer", "a.ts", 5, 10, 1), info("inner", "a.ts", 8, 10, 1)],
      [
        covered(
          "a.ts",
          [5, 6, 7, 8, 9, 10].map(
            (line) => new StatementCoverage(line, line, line === 10 ? 0 : 1),
          ),
        ),
      ],
    );
    expect(rows.find((fn) => fn.name === "outer")?.coverage).toBe(1);
  });

  test("two functions with the same span stay inside the parent score", () => {
    const rows = scored(
      [
        info("outer", "a.ts", 1, 20, 1),
        info("a", "a.ts", 5, 10, 1),
        info("b", "a.ts", 5, 10, 1),
      ],
      [
        covered(
          "a.ts",
          Array.from(
            { length: 20 },
            (_, i) =>
              new StatementCoverage(
                i + 1,
                i + 1,
                i + 1 >= 5 && i + 1 <= 10 ? 0 : 1,
              ),
          ),
        ),
      ],
    );
    expect(rows.find((fn) => fn.name === "outer")?.coverage).toBe(14 / 20);
  });

  test("statements that sit only inside a nested function score the parent at 0", () => {
    const rows = scored(
      [info("outer", "a.ts", 1, 10, 1), info("inner", "a.ts", 2, 5, 1)],
      [
        covered(
          "a.ts",
          [2, 3, 4, 5].map((line) => new StatementCoverage(line, line, 1)),
        ),
      ],
    );
    expect(rows.find((fn) => fn.name === "outer")?.coverage).toBe(0);
    expect(rows.find((fn) => fn.name === "inner")?.coverage).toBe(1);
  });

  test("a grandchild is excluded from the middle function, not only the outer one", () => {
    const functions = [
      info("outer", "a.ts", 1, 20, 1),
      info("mid", "a.ts", 2, 10, 1),
      info("inner", "a.ts", 3, 5, 1),
    ];
    const result = matchFunctions(
      functions,
      [
        covered(
          "a.ts",
          lines(20, (line) => (line >= 3 && line <= 5 ? 0 : 1)),
        ),
      ],
      30,
    );
    expect(result.find((fn) => fn.name === "mid")?.coverage).toBe(1);
    expect(result.find((fn) => fn.name === "inner")?.coverage).toBe(0);
  });
});
