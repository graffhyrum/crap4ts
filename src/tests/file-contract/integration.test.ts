import path from "node:path";
import { writeFile } from "node:fs/promises";
import { describe, expect, test } from "bun:test";
import type { QualityReport } from "../../contract/types";
import {
  CLI,
  DIRTY_SOURCE,
  seedFlaggedTree,
  seedManyFiles,
  useFileContractProject,
  writeCoverage,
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

describe("file-list contract baseline", () => {
  test("shrink-only baseline respects stored counts", async () => {
    const { dir } = await seedFlaggedTree();
    await writeFile(
      path.join(dir, ".quality/crap4ts-baseline.json"),
      `${JSON.stringify({ version: 1, files: { "src/dirty-a.ts": 2 } }, null, 2)}\n`,
    );
    const stillTwo = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/dirty-a.ts",
    ]);
    expect(stillTwo.exit).toBe(0);
    expect(stillTwo.report?.files[0]?.violations).toBe(1);
    expect(stillTwo.report?.files[0]?.baseline).toBe(2);
    const tripleDirty = `${DIRTY_SOURCE}\n${DIRTY_SOURCE.replaceAll("dirtyValue", "dirtyValueB")}\n${DIRTY_SOURCE.replaceAll("dirtyValue", "dirtyValueC")}\n`;
    await writeFile(path.join(dir, "src/dirty-a.ts"), tripleDirty);
    await writeCoverage(dir, ["src/dirty-a.ts"], { "src/dirty-a.ts": 0 });
    const over = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/dirty-a.ts",
    ]);
    expect(over.exit).toBe(1);
    expect(over.report?.files[0]?.violations).toBeGreaterThan(2);
    const baselineText = await Bun.file(
      path.join(dir, ".quality/crap4ts-baseline.json"),
    ).text();
    expect(baselineText).toContain('"src/dirty-a.ts": 2');
  });

  test("rename carry via --renames-from", async () => {
    const { dir } = await seedFlaggedTree();
    await writeFile(
      path.join(dir, ".quality/crap4ts-baseline.json"),
      `${JSON.stringify({ version: 1, files: { "old.ts": 2 } }, null, 2)}\n`,
    );
    await writeFile(path.join(dir, "new.ts"), DIRTY_SOURCE);
    await writeCoverage(dir, ["new.ts"], { "new.ts": 0 });
    const mapPath = path.join(dir, "renames.txt");
    await writeFile(mapPath, "old.ts\tnew.ts\n");
    const before = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "new.ts",
      "--renames-from",
      mapPath,
    ]);
    expect(before.exit).toBe(0);
    expect(before.report?.files[0]?.path).toBe("new.ts");
    expect(before.report?.files[0]?.baseline).toBe(2);
    let onDisk = await Bun.file(
      path.join(dir, ".quality/crap4ts-baseline.json"),
    ).text();
    expect(onDisk).toContain("old.ts");
    await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--files",
      "new.ts",
      "--renames-from",
      mapPath,
      "--update-baseline",
    ]);
    onDisk = await Bun.file(
      path.join(dir, ".quality/crap4ts-baseline.json"),
    ).text();
    expect(onDisk).toContain("new.ts");
    expect(onDisk).not.toContain("old.ts");
  });

  test("--update-baseline shrinks on-disk count", async () => {
    const { dir } = await seedFlaggedTree();
    await writeFile(
      path.join(dir, ".quality/crap4ts-baseline.json"),
      `${JSON.stringify({ version: 1, files: { "src/dirty-a.ts": 2 } }, null, 2)}\n`,
    );
    const oneViolationSource = `export function dirtyValue() {
  let x = 0;
  if (x > 0) x++;
  if (x > 1) x++;
  if (x > 2) x++;
  if (x > 3) x++;
  return x;
}
`;
    await writeFile(path.join(dir, "src/dirty-a.ts"), oneViolationSource);
    await writeCoverage(dir, ["src/dirty-a.ts"], { "src/dirty-a.ts": 0 });
    const check = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--report",
      "json",
      "--files",
      "src/dirty-a.ts",
      "--update-baseline",
    ]);
    expect(check.exit).toBe(0);
    const onDisk = await Bun.file(
      path.join(dir, ".quality/crap4ts-baseline.json"),
    ).text();
    expect(onDisk).toMatch(/"src\/dirty-a\.ts": 1/);
  });

  test("baseline present ignores project-threshold for exit", async () => {
    const { dir } = await seedFlaggedTree();
    await writeFile(
      path.join(dir, ".quality/crap4ts-baseline.json"),
      `${JSON.stringify({ version: 1, files: { "src/dirty-a.ts": 9, "src/dirty-b.ts": 9 } }, null, 2)}\n`,
    );
    const result = await runIn(dir, [
      ...CLI,
      "-c",
      "coverage/coverage-final.json",
      "--project-threshold",
      "0",
      "--report",
      "json",
    ]);
    expect(result.exit).toBe(0);
  });
});

type RunResult = {
  exit: number;
  stdout: string;
  stderr: string;
  report?: QualityReport;
};

async function runIn(
  dir: string,
  argv: string[],
  stdin: string = "",
): Promise<RunResult> {
  const proc = Bun.spawn(argv, {
    cwd: dir,
    stdin: new Blob([stdin]),
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const report = parseReport(stdout);
  return { exit, stdout, stderr, report };
}

function parseReport(stdout: string): QualityReport | undefined {
  const line = stdout
    .split("\n")
    .find((l) => l.startsWith("{") && l.includes("ts-quality/quality-report"));
  if (!line) return undefined;
  return JSON.parse(line) as QualityReport;
}
