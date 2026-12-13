import { test, expect, describe } from "bun:test";
import { renderTable } from "./table";
import { FunctionCrap, ProjectSummary } from "../../engine/types";

function fn(
  name: string,
  filePath: string,
  startLine: number,
  endLine: number,
  complexity: number,
  coverage: number | null,
  crapScore: number,
  isCrappy: boolean,
): FunctionCrap {
  return new FunctionCrap(
    name,
    filePath,
    startLine,
    endLine,
    complexity,
    coverage,
    crapScore,
    isCrappy,
  );
}

const summary = new ProjectSummary(
  [
    fn("foo", "a.ts", 1, 5, 10, 0, 110, true),
    fn("bar", "a.ts", 6, 8, 1, 1, 1, false),
    fn("baz", "b.ts", 1, 3, 3, null, 12, false),
  ],
  3,
  1,
  33.3,
  true,
);

describe("table reporter", () => {
  test("renders all function names", () => {
    const output = renderTable(summary);
    expect(output).toContain("foo");
    expect(output).toContain("bar");
    expect(output).toContain("baz");
  });

  test("marks crappy functions", () => {
    const output = renderTable(summary);
    expect(output).toContain("CRAPPY");
    expect(output).toContain("OK");
  });

  test("shows N/A for null coverage", () => {
    const output = renderTable(summary);
    expect(output).toContain("N/A");
  });

  test("shows flagged project", () => {
    const output = renderTable(summary);
    expect(output).toContain("FLAGGED");
  });

  test("shows summary counts", () => {
    const output = renderTable(summary);
    expect(output).toContain("Total: 3 functions");
    expect(output).toContain("Crappy: 1");
  });

  test("shows 'Showing X of Y' when filtered", () => {
    const filtered = new ProjectSummary(
      [summary.functions[0]],
      3,
      1,
      33.3,
      true,
    );
    const output = renderTable(filtered);
    expect(output).toContain("Showing 1 of 3 functions");
  });

  test("shows empty message when no functions displayed", () => {
    const empty = new ProjectSummary([], 10, 0, 0, false);
    const output = renderTable(empty);
    expect(output).toContain("No crappy functions found");
    expect(output).toContain("Showing 0 of 10 functions");
    expect(output).toContain("PASS");
  });

  test("renders colors, a zero-hit line, full coverage, and null coverage", () => {
    const output = renderTable(
      new ProjectSummary(
        [
          fn("alphabetical", "a.ts", 1, 2, 10, 0, 110, true),
          fn("ok", "b.ts", 3, 4, 1, 1, 1, false),
          fn("miss", "c.ts", 5, 6, 2, null, 6, false),
        ],
        3,
        1,
        50,
        true,
      ),
    );
    expect(output).toContain("\x1b[31mCRAPPY");
    expect(output).toContain("\x1b[32mOK");
    expect(output).toContain("\x1b[33m⚠ no cov");
    expect(output).toContain("\x1b[31mFLAGGED");
    expect(output).toContain("\x1b[0m");
    expect(output).toContain("\x1b[1m");
    expect(output).toContain("\x1b[2m");
    expect(output).toContain("Cmplx");
    expect(output).toContain("─");
    expect(output).toContain("0.0%");
    expect(output).toContain("100.0%");
    expect(output).toContain("N/A");
    expect(output).toContain("110.0");
    expect(output).toContain("(50.0%)");
    expect(output).toMatch(/alphabetical {2}a\.ts:1/);
  });
});
