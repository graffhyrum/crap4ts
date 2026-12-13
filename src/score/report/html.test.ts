import { test, expect, describe } from "bun:test";
import { renderHtml } from "./html";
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
    fn("bar", "a.ts", 6, 8, 1, null, 2, false),
  ],
  2,
  1,
  50,
  true,
);

describe("html reporter", () => {
  test("produces valid HTML structure", () => {
    const output = renderHtml(summary);
    expect(output).toContain("<!DOCTYPE html>");
    expect(output).toContain("</html>");
    expect(output).toContain("<table");
    expect(output).toContain("</table>");
  });

  test("includes function names", () => {
    const output = renderHtml(summary);
    expect(output).toContain("foo");
    expect(output).toContain("bar");
  });

  test("marks crappy rows", () => {
    const output = renderHtml(summary);
    expect(output).toContain('class="crappy"');
    expect(output).toContain("CRAPPY");
  });

  test("shows N/A for null coverage", () => {
    const output = renderHtml(summary);
    expect(output).toContain("N/A");
  });

  test("includes sort script", () => {
    const output = renderHtml(summary);
    expect(output).toContain("sortTable");
  });

  test("shows 'Showing X of Y' when filtered", () => {
    const filtered = new ProjectSummary([summary.functions[0]], 5, 1, 20, true);
    const output = renderHtml(filtered);
    expect(output).toContain("Showing:");
    expect(output).toContain("1 of 5 functions");
  });

  test("shows empty message when no functions displayed", () => {
    const empty = new ProjectSummary([], 10, 0, 0, false);
    const output = renderHtml(empty);
    expect(output).toContain("No crappy functions found");
    expect(output).not.toContain("<table");
    expect(output).toContain("Showing:");
    expect(output).toContain("0 of 10 functions");
    expect(output).toContain("PASS");
  });

  test("escapes HTML entities", () => {
    const xssSummary = new ProjectSummary(
      [fn('<script>alert("xss")</script>', "a.ts", 1, 1, 1, 1, 1, false)],
      1,
      0,
      0,
      false,
    );
    const output = renderHtml(xssSummary);
    expect(output).not.toContain('<script>alert("xss")</script>');
    expect(output).toContain("&lt;script&gt;");
  });

  test("renders styles, counts, and each coverage branch", () => {
    const output = renderHtml(
      new ProjectSummary(
        [
          fn("zero", "a.ts", 1, 2, 10, 0, 110, true),
          fn("full", "b.ts", 3, 4, 1, 1, 1, false),
          fn("none", "c.ts", 5, 6, 2, null, 6, false),
        ],
        3,
        1,
        50,
        true,
      ),
    );
    expect(output).toContain("background: #f5f5f5");
    expect(output).toContain(".crappy { background: #fff0f0; }");
    expect(output).toContain('class="flagged"');
    expect(output).toContain("(50.0%)");
    expect(output).toContain("<strong>Total:</strong> 3 functions");
    expect(output).not.toContain("Showing:");
    expect(output).toContain("let sortDir = {}");
    expect(output).toContain('data-sort="0">0.0%');
    expect(output).toContain('data-sort="1">100.0%');
    expect(output).toContain('data-sort="-1">N/A');
    expect(output).toContain(">110.0<");
    expect(output).toContain('class="bad">CRAPPY');
    expect(output).toContain('class="ok">OK');
    expect(output).toContain('class="warn">&#9888; no cov');
  });
});
