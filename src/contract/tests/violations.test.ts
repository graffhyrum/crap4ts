import { describe, expect, test } from "bun:test";
import path from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import {
  buildReportRows,
  computeUpdatedBaseline,
  functionFileKey,
  violationsByFileKey,
} from "../report/violations";
import { applyRenamesInMemory } from "../baseline/baseline";
import { FunctionCrap } from "../../engine/types";
import { BaselineDocument, RenamePair } from "../types";

describe("violations helpers", () => {
  test("counts only scoped crappy functions", () => {
    const fn = (file: string, crappy: boolean): FunctionCrap =>
      new FunctionCrap("f", file, 1, 1, 1, 0, crappy ? 100 : 1, crappy);
    const counts = violationsByFileKey(
      [fn(path.resolve("src/a.ts"), true), fn(path.resolve("src/b.ts"), true)],
      ["src/a.ts"],
    );
    expect(counts.get("src/a.ts")).toBe(1);
    expect(counts.has("src/b.ts")).toBe(false);
    expect(functionFileKey("src/rel.ts")).toBe("src/rel.ts");
    const again = violationsByFileKey(
      [
        fn(path.resolve("src/a.ts"), true),
        fn(path.resolve("src/a.ts"), true),
        fn(path.resolve("src/a.ts"), false),
      ],
      ["src/a.ts", "src/clean.ts"],
    );
    expect(again.get("src/a.ts")).toBe(2);
    expect(again.get("src/clean.ts")).toBe(0);
  });

  test("a missing violation entry counts as zero", () => {
    const rows = buildReportRows(["a.ts"], new Map(), null);
    expect(rows.map((row) => row.violations)).toEqual([0]);
    expect(rows.map((row) => row.status)).toEqual(["ok"]);
  });

  test("a clean new file does not block a shrink", () => {
    const updated = computeUpdatedBaseline(
      new BaselineDocument({ "a.ts": 2 }),
      ["a.ts", "clean.ts"],
      new Map([["a.ts", 1]]),
      false,
      new Set(["a.ts", "clean.ts"]),
    );
    expect(updated?.files).toEqual({ "a.ts": 1 });
  });

  test("full scan update prunes missing keys", () => {
    const base = new BaselineDocument({ "a.ts": 1, "b.ts": 2 });
    const updated = computeUpdatedBaseline(
      base,
      ["a.ts"],
      new Map([["a.ts", 1]]),
      true,
      new Set(["a.ts"]),
    );
    expect(updated?.files).toEqual({ "a.ts": 1 });
  });
});

describe("rename graph", () => {
  test("rejects rename onto an existing baseline key", async () => {
    const cwd = process.cwd();
    const dir = await mkdtemp(path.join(tmpdir(), "crap-rename-dup-key-"));
    try {
      process.chdir(dir);
      await writeFile("b.ts", "export const x = 1;\n");
      await expect(
        applyRenamesInMemory(doc({ "a.ts": 1, "b.ts": 2 }), [
          pair("a.ts", "b.ts"),
        ]),
      ).rejects.toThrow("already has a baseline key");
    } finally {
      process.chdir(cwd);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("applyRenamePair no-ops when from is absent", async () => {
    const cwd = process.cwd();
    const dir = await mkdtemp(path.join(tmpdir(), "crap-rename-noop-"));
    try {
      process.chdir(dir);
      await writeFile("new.ts", "export const x = 1;\n");
      const moved = await applyRenamesInMemory(doc({}), [
        pair("old.ts", "new.ts"),
      ]);
      expect(moved.files).toEqual({});
    } finally {
      process.chdir(cwd);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("rejects rename cycles and duplicate target keys", async () => {
    const cwd = process.cwd();
    const dir = await mkdtemp(path.join(tmpdir(), "crap-rename-cycle-"));
    try {
      process.chdir(dir);
      await writeFile("a.ts", "export const a = 1;\n");
      await writeFile("b.ts", "export const b = 1;\n");
      await expect(
        applyRenamesInMemory(doc({ "a.ts": 1, "b.ts": 1 }), [
          pair("a.ts", "b.ts"),
          pair("b.ts", "a.ts"),
        ]),
      ).rejects.toThrow("cycle");
      await expect(
        applyRenamesInMemory(doc({ "a.ts": 1 }), [pair("a.ts", "missing.ts")]),
      ).rejects.toThrow("does not exist");
    } finally {
      process.chdir(cwd);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("rename graph validation errors", async () => {
    const cwd = process.cwd();
    const dir = await mkdtemp(path.join(tmpdir(), "crap-rename-bad-"));
    try {
      process.chdir(dir);
      await writeFile("b.ts", "export const b = 1;\n");
      await expect(
        applyRenamesInMemory(doc({ "a.ts": 1, "c.ts": 1 }), [
          pair("a.ts", "b.ts"),
          pair("c.ts", "b.ts"),
        ]),
      ).rejects.toThrow("duplicate to");
    } finally {
      process.chdir(cwd);
      await rm(dir, { recursive: true, force: true });
    }
  });
});

function doc(files: Record<string, number>): BaselineDocument {
  return new BaselineDocument(files);
}

function pair(from: string, to: string): RenamePair {
  return new RenamePair(from, to);
}
