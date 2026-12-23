import { test, expect, describe } from "bun:test";
import { parseIstanbul } from "./istanbul";
import path from "node:path";

describe("Istanbul parser", () => {
  test("parses coverage-final.json fixture", async () => {
    const content = await Bun.file(
      path.resolve("test/fixtures/coverage-istanbul.json"),
    ).text();
    const result = parseIstanbul(content, "coverage-istanbul.json");
    expect(result).toHaveLength(1);
    expect(result[0].filePath).toBe("test/fixtures/simple.ts");
    expect(result[0].statements.length).toBe(7);
  });

  test("statement hits are correct", async () => {
    const content = await Bun.file(
      path.resolve("test/fixtures/coverage-istanbul.json"),
    ).text();
    const result = parseIstanbul(content, "coverage-istanbul.json");
    const hits = result[0].statements.map((s) => s.hits);
    expect(hits).toEqual([1, 1, 1, 0, 1, 1, 0]);
  });

  test("a statement id missing from the hits map counts as zero", () => {
    const content = JSON.stringify({
      "src/a.ts": {
        path: "src/a.ts",
        statementMap: {
          "0": {
            start: { line: 1, column: 0 },
            end: { line: 1, column: 1 },
          },
        },
        s: {},
      },
    });
    const result = parseIstanbul(content, "coverage-final.json");
    expect(result[0]?.statements[0]?.toJSON()).toEqual({
      startLine: 1,
      endLine: 1,
      hits: 0,
    });
  });
});
