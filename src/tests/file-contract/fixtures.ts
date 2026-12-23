import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach } from "bun:test";
import type { QualityReport } from "../../contract/types";

export const CLI = [
  process.execPath,
  path.join(import.meta.dirname, "..", "..", "index.ts"),
];

export const CLEAN_SOURCE = `export function cleanValue() {
  return 1;
}
`;

export const DIRTY_SOURCE = `export function dirtyValue(n: number) {
  let x = 0;
  if (n > 0) x++;
  if (n > 1) x++;
  if (n > 2) x++;
  if (n > 3) x++;
  if (n > 4) x++;
  if (n > 5) x++;
  if (n > 6) x++;
  return x;
}
`;

export type Project = { dir: string };

let project: Project | null = null;

export function useFileContractProject(): void {
  beforeEach(async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap4ts-contract-"));
    await mkdir(path.join(dir, "src"), { recursive: true });
    await mkdir(path.join(dir, ".quality"), { recursive: true });
    project = { dir };
  });

  afterEach(async () => {
    if (project) await rm(project.dir, { recursive: true, force: true });
    project = null;
  });
}

export async function seedFlaggedTree(): Promise<Project> {
  if (project === null) throw new Error("missing project");
  const dir = project.dir;
  await writeFile(path.join(dir, "src/clean.ts"), CLEAN_SOURCE);
  await writeFile(path.join(dir, "src/dirty-a.ts"), DIRTY_SOURCE);
  await writeFile(path.join(dir, "src/dirty-b.ts"), DIRTY_SOURCE);
  await writeCoverage(
    dir,
    ["src/clean.ts", "src/dirty-a.ts", "src/dirty-b.ts"],
    {
      "src/clean.ts": 1,
      "src/dirty-a.ts": 0,
      "src/dirty-b.ts": 0,
    },
  );
  return { dir };
}

export async function seedManyFiles(count: number): Promise<Project> {
  if (project === null) throw new Error("missing project");
  const dir = project.dir;
  const files: string[] = [];
  const hits: Record<string, number> = {};
  for (let i = 0; i < count; i++) {
    const rel = `src/file-${i}.ts`;
    files.push(rel);
    await writeFile(path.join(dir, rel), CLEAN_SOURCE);
    hits[rel] = 1;
  }
  await writeCoverage(dir, files, hits);
  return { dir };
}

export async function writeCoverage(
  dir: string,
  files: string[],
  hitRatio: Record<string, number>,
): Promise<void> {
  const cov: Record<string, unknown> = {};
  for (const rel of files) {
    const abs = path.join(dir, rel);
    const lines = (await Bun.file(abs).text()).split("\n").length;
    const statementMap: Record<
      string,
      {
        start: { line: number; column: number };
        end: { line: number; column: number };
      }
    > = {};
    const s: Record<string, number> = {};
    for (let line = 1; line <= lines; line++) {
      const id = String(line - 1);
      statementMap[id] = {
        start: { line, column: 0 },
        end: { line, column: 1 },
      };
      s[id] = (hitRatio[rel] ?? 0) > 0 ? 1 : 0;
    }
    cov[rel] = {
      path: rel,
      statementMap,
      s,
    };
  }
  await mkdir(path.join(dir, "coverage"), { recursive: true });
  await writeFile(
    path.join(dir, "coverage/coverage-final.json"),
    `${JSON.stringify(cov, null, 2)}\n`,
  );
}

export type RunResult = {
  exit: number;
  stdout: string;
  stderr: string;
  report?: QualityReport;
};

export async function runIn(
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
