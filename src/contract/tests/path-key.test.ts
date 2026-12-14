import { describe, expect, test } from "bun:test";
import path from "node:path";
import {
  comparePath,
  normalizeBaselineKey,
  UsageError,
} from "../paths/path-key";

describe("normalizeBaselineKey", () => {
  test("normalizes relative paths", () => {
    expect(normalizeBaselineKey("./src/a.ts")).toBe("src/a.ts");
    expect(normalizeBaselineKey("src\\b.ts")).toBe("src/b.ts");
  });

  test("rejects invalid characters", () => {
    expect(() => normalizeBaselineKey("bad\0path")).toThrow(UsageError);
  });

  test("rejects escaping paths", () => {
    expect(() => normalizeBaselineKey("..\\outside.ts")).toThrow(UsageError);
    expect(() =>
      normalizeBaselineKey(path.resolve("..", "outside.ts")),
    ).toThrow("path escapes cwd");
    expect(() => normalizeBaselineKey("\\etc\\passwd")).toThrow("invalid path");
    expect(() => normalizeBaselineKey(".")).toThrow("invalid path");
    expect(() => normalizeBaselineKey("foo/../../x.ts")).toThrow(
      "invalid path",
    );
  });

  test("comparePath orders by UTF-16 code units", () => {
    expect(comparePath("a", "a")).toBe(0);
    expect(comparePath("a", "b")).toBe(-1);
    expect(comparePath("b", "a")).toBe(1);
  });

  test("UsageError names itself", () => {
    expect(String(new UsageError("nope"))).toBe("UsageError: nope");
  });

  test("accepts absolute paths within cwd", () => {
    expect(normalizeBaselineKey(path.resolve("src/a.ts"))).toBe("src/a.ts");
  });
});
