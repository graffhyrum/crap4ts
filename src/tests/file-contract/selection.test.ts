import { describe, expect, test } from "bun:test";
import {
  CLI,
  runIn,
  seedFlaggedTree,
  seedManyFiles,
  useFileContractProject,
} from "./fixtures";

useFileContractProject();

describe("file-list contract selection", () => {
  test("empty --files-from equals full scan", async () => {
    const { dir } = await seedFlaggedTree();
    const full = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
    ]);
    const empty = await runIn(
      dir,
      [
        ...CLI,
        "-c",
        "coverage/coverage-final.json",
        "--report",
        "json",
        "--files-from",
        "-",
      ],
      "",
    );
    expect(empty.exit).toBe(full.exit);
    expect(empty.report?.totals).toEqual(full.report?.totals);
  });

  test("scoped clean file does not report dirty siblings", async () => {
    const { dir } = await seedFlaggedTree();
    const result = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/clean.ts",
    ]);
    expect(result.exit).toBe(0);
    expect(result.report?.files.map((f: { path: string }) => f.path)).toEqual([
      "src/clean.ts",
    ]);
    expect(result.report?.totals.failed).toBe(0);
  });

  test("scoped dirty file fails without the other dirty file", async () => {
    const { dir } = await seedFlaggedTree();
    const result = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/dirty-a.ts",
    ]);
    expect(result.exit).toBe(1);
    expect(result.report?.totals.failed).toBe(1);
    expect(
      result.report?.files.some(
        (f: { path: string }) => f.path === "src/dirty-b.ts",
      ),
    ).toBe(false);
  });

  test("2000 stdin paths filters extensions and missing files", async () => {
    const { dir } = await seedManyFiles(1998);
    const lines = [
      ...Array.from({ length: 1998 }, (_, i) => `src/file-${i}.ts`),
      "src/missing.ts",
      "README.md",
    ];
    const scopedOne = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/file-0.ts",
    ]);
    const bulk = await runIn(
      dir,
      [
        ...CLI,
        "-c",
        "coverage/coverage-final.json",
        "--report",
        "json",
        "--files-from",
        "-",
      ],
      `${lines.join("\n")}\n`,
    );
    expect(bulk.report?.files.length).toBe(1998);
    expect(bulk.exit).toBe(scopedOne.exit);
  });

  test("missing-only list exits 0 with files []", async () => {
    const { dir } = await seedFlaggedTree();
    const result = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/missing.ts",
    ]);
    expect(result.exit).toBe(0);
    expect(result.report?.files).toEqual([]);
  });

  test("unlisted dirty file does not fail scoped run", async () => {
    const { dir } = await seedFlaggedTree();
    const result = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/clean.ts",
    ]);
    expect(result.exit).toBe(0);
  });
});
