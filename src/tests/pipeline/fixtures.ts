import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import type { FileSystem } from "../../detect/types";
import { Config, type ConfigCreateInput } from "../../engine/config/config";
import { FileTargeting } from "../../engine/config/targeting";

export const DIRTY_SOURCE = `export function dirtyValue(n: number) {
  let x = 0;
  if (n > 0) x++; if (n > 1) x++; if (n > 2) x++; if (n > 3) x++;
  if (n > 4) x++; if (n > 5) x++; if (n > 6) x++;
  return x;
}
`;

const STUB_STATEMENT_COUNT = 12;

export type PipelineConfigPreset = "injected-fs" | "disk-scan" | "disk-output";

const COVERAGE_RELATIVE: Record<PipelineConfigPreset, string> = {
  "injected-fs": "cov.json",
  "disk-scan": "coverage/coverage-final.json",
  "disk-output": "coverage/coverage-final.json",
};

const PRESETS: Record<PipelineConfigPreset, ConfigCreateInput> = {
  "injected-fs": {
    coveragePath: COVERAGE_RELATIVE["injected-fs"],
    format: "istanbul",
    threshold: 30,
    projectThreshold: 5,
    output: "json",
    outputFile: undefined,
    sort: "score",
    showAll: true,
    onlyCrappyDeprecated: false,
    include: "**/*.ts",
    exclude: "**/node_modules/**",
    files: ["src/a.ts"],
    init: false,
    skipGitignore: true,
    quiet: false,
    reportJson: false,
    baselinePath: ".quality/crap4ts-baseline.json",
    updateBaseline: false,
    seed: false,
    targeting: FileTargeting.legacy(["src/a.ts"]),
  },
  "disk-scan": {
    coveragePath: COVERAGE_RELATIVE["disk-scan"],
    format: "istanbul",
    threshold: 30,
    projectThreshold: 0,
    output: "table",
    outputFile: undefined,
    sort: "score",
    showAll: true,
    onlyCrappyDeprecated: false,
    include: "**/*.{ts,tsx,js,jsx}",
    exclude: "**/node_modules/**",
    files: [],
    init: false,
    skipGitignore: true,
    quiet: true,
    reportJson: false,
    baselinePath: ".quality/crap4ts-baseline.json",
    updateBaseline: false,
    seed: false,
    targeting: FileTargeting.empty(),
  },
  "disk-output": {
    coveragePath: COVERAGE_RELATIVE["disk-output"],
    format: "istanbul",
    threshold: 30,
    projectThreshold: 0,
    output: "json",
    outputFile: undefined,
    sort: "score",
    showAll: true,
    onlyCrappyDeprecated: false,
    include: "src/**/*.ts",
    exclude: "**/node_modules/**",
    files: [],
    init: false,
    skipGitignore: true,
    quiet: true,
    reportJson: false,
    baselinePath: ".quality/crap4ts-baseline.json",
    updateBaseline: false,
    seed: false,
    targeting: FileTargeting.empty(),
  },
};

export function pipelineConfig(
  patches: ReadonlyArray<readonly [string, unknown]> = [],
  preset: PipelineConfigPreset = "disk-scan",
): Config {
  let current = Config.assemble({
    ...PRESETS[preset],
    coveragePath: path.resolve(COVERAGE_RELATIVE[preset]),
  });
  for (const [key, value] of patches) current = current.patch(key, value);
  return current;
}

export function makeMemoryFs(files: Record<string, string>): FileSystem {
  return {
    exists: async (file) => Object.hasOwn(files, file),
    readText: async (file) => files[file] ?? null,
    realPath: async (file) => file,
  };
}

export function baselineFileContent(files: Record<string, number>): string {
  return `${JSON.stringify({ version: 1, files }, null, 2)}\n`;
}

export async function withTempProject(
  files: Record<string, string>,
  run: () => Promise<void>,
  tempPrefix = "crap-pipe-",
): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), tempPrefix));
  const prev = process.cwd();
  try {
    for (const [name, text] of Object.entries(files)) {
      const dest = path.join(dir, name);
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, text);
    }
    process.chdir(dir);
    await run();
  } finally {
    process.chdir(prev);
    await rm(dir, { recursive: true, force: true });
  }
}

export async function captureStdout(
  run: () => Promise<void>,
): Promise<string[]> {
  const logs: string[] = [];
  const log = console.log;
  console.log = (message?: unknown) => logs.push(String(message));
  try {
    await run();
  } finally {
    console.log = log;
  }
  return logs;
}

export async function captureWarn(run: () => Promise<void>): Promise<string[]> {
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (message?: unknown) => warnings.push(String(message));
  try {
    await run();
  } finally {
    console.warn = warn;
  }
  return warnings;
}

export async function seedDirtyProjectTree(
  dir: string,
  hits: Record<string, number>,
): Promise<void> {
  await mkdir(path.join(dir, "src"), { recursive: true });
  await writeFile(path.join(dir, "src/dirty-a.ts"), DIRTY_SOURCE);
  await writeIstanbulCoverageJson(dir, hits);
}

export async function writeIstanbulCoverageJson(
  rootDir: string,
  fileHits: Record<string, number>,
): Promise<void> {
  await mkdir(path.join(rootDir, "coverage"), { recursive: true });
  await writeFile(
    path.join(rootDir, "coverage/coverage-final.json"),
    JSON.stringify(stubIstanbulCoverage(fileHits)),
  );
}

export function stubIstanbulCoverage(
  fileHits: Record<string, number>,
): Record<string, unknown> {
  const { statementMap, s } = stubIstanbulStatementMap();
  const cov: Record<string, unknown> = {};
  for (const [file, ratio] of Object.entries(fileHits)) {
    cov[file] = {
      path: file,
      statementMap,
      s: { ...s, "0": ratio > 0 ? 1 : 0 },
    };
  }
  return cov;
}

function stubIstanbulStatementMap(): {
  statementMap: Record<string, unknown>;
  s: Record<string, number>;
} {
  const statementMap: Record<string, unknown> = {};
  const s: Record<string, number> = {};
  for (let i = 0; i < STUB_STATEMENT_COUNT; i++) {
    statementMap[String(i)] = {
      start: { line: i + 1, column: 0 },
      end: { line: i + 1, column: 1 },
    };
    s[String(i)] = 0;
  }
  return { statementMap, s };
}
