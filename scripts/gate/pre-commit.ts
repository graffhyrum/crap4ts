import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { type } from "arktype";
import {
  appendMetric,
  partialStageMessage,
  partialStagePaths,
  type PreCommitMetric,
} from "./hooks";
import { oxlintArgv } from "./lint";
import {
  childOutput,
  gateStep,
  resolveArgv,
  runStep,
  stepLabel,
  type GateSpawn,
  type Step,
} from "./run";

const FORMAT_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
  ".json",
  ".md",
  ".css",
  ".html",
]);

const SOURCE_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
]);

const Selection = type({
  schema: "string",
  files: "string[]",
  renames: type({ from: "string", to: "string" }).array(),
  deletes: "string[]",
});

type Rename = { readonly from: string; readonly to: string };

type Outcome = {
  readonly exitCode: number;
  readonly fileCount: number;
  readonly failedStep: string | null;
};

type Capture = {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
};

type Parsed =
  | {
      readonly ok: true;
      readonly files: readonly string[];
      readonly renames: readonly Rename[];
    }
  | { readonly ok: false; readonly code: number };

type Clock = () => number;

if (import.meta.main) process.exit(await main());

export async function main(
  spawn: GateSpawn = bunGateSpawn,
  record: (entry: PreCommitMetric) => Promise<void> = appendMetric,
  now: Clock = Date.now,
): Promise<number> {
  const started = now();
  const outcome = await execute(spawn);
  const finished = now();
  await record(preCommitRecord(finished, started, outcome));
  return outcome.exitCode;
}

async function execute(spawn: GateSpawn): Promise<Outcome> {
  const status = await captured(spawn, ["git", "status", "--porcelain=v1"]);
  const blocked = statusOutcome(status);
  if (blocked !== undefined) return blocked;
  const selected = await captured(
    spawn,
    resolveArgv(["file-selector", "--staged", "--format", "json"]),
  );
  const refused = selectorOutcome(selected);
  if (refused !== undefined) return refused;
  const parsed = parseSelection(selected.stdout);
  if (!parsed.ok) return failSelection(parsed.code);
  if (parsed.files.length === 0) return passEmpty();
  return runGates(spawn, parsed.files, parsed.renames);
}

function statusOutcome(status: Capture): Outcome | undefined {
  if (status.code !== 0) {
    writeCaptured(status.stdout, status.stderr);
    return { exitCode: status.code, fileCount: 0, failedStep: "status" };
  }
  const partial = partialStagePaths(status.stdout);
  if (partial.length === 0) return undefined;
  process.stderr.write(`${partialStageMessage(partial)}\n`);
  return {
    exitCode: 1,
    fileCount: partial.length,
    failedStep: "partial-stage",
  };
}

function selectorOutcome(selected: Capture): Outcome | undefined {
  if (selected.code === 0) return undefined;
  writeCaptured(selected.stdout, selected.stderr);
  return { exitCode: selected.code, fileCount: 0, failedStep: "file-selector" };
}

function parseSelection(stdout: string): Parsed {
  if (stdout.trim().length === 0) return { ok: true, files: [], renames: [] };
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch (error) {
    process.stderr.write(`pre-commit: ${errorText(error)}\n`);
    return { ok: false, code: 2 };
  }
  const selection = Selection(value);
  if (selection instanceof type.errors) {
    process.stderr.write(`pre-commit: ${selection.summary}\n`);
    return { ok: false, code: 2 };
  }
  return { ok: true, files: selection.files, renames: selection.renames };
}

function failSelection(code: number): Outcome {
  return { exitCode: code, fileCount: 0, failedStep: "file-selector" };
}

function passEmpty(): Outcome {
  return { exitCode: 0, fileCount: 0, failedStep: null };
}

async function runGates(
  spawn: GateSpawn,
  files: readonly string[],
  renames: readonly Rename[],
): Promise<Outcome> {
  const sources = sourcePaths(files);
  const dir = sources.length === 0 ? undefined : await mkdtemp(tempPrefix());
  try {
    const lists = await writeLists(dir, sources, renames);
    return await runPlanned(spawn, files, lists.filesFrom, lists.renamesFrom);
  } finally {
    if (dir !== undefined) await rm(dir, { recursive: true });
  }
}

async function runPlanned(
  spawn: GateSpawn,
  files: readonly string[],
  filesFrom: string,
  renamesFrom: string | undefined,
): Promise<Outcome> {
  const planned = fileScopedSteps(files, filesFrom, renamesFrom);
  for (const step of planned) {
    const exitCode = await runStep(step, spawn);
    if (exitCode === 0) continue;
    return { exitCode, fileCount: files.length, failedStep: stepLabel(step) };
  }
  return { exitCode: 0, fileCount: files.length, failedStep: null };
}

export function fileScopedSteps(
  files: readonly string[],
  filesFrom: string,
  renamesFrom?: string,
): readonly Step[] {
  const planned: Step[] = [];
  const formatted = formatPaths(files);
  if (formatted.length > 0) {
    planned.push(gateStep("fmt", formatArgv(formatted)));
  }
  const sources = sourcePaths(files);
  if (sources.length === 0) return planned;
  const renames =
    renamesFrom === undefined ? [] : ["--renames-from", renamesFrom];
  planned.push(
    gateStep("oxlint", oxlintArgv(sources)),
    gateStep("stepdown-rule", stepdownArgv(filesFrom, renames)),
    gateStep("rule-validator", validatorArgv(filesFrom, renames)),
  );
  return planned;
}

function formatArgv(files: readonly string[]): string[] {
  return ["bun", "fmt", "--no-script", "--check", "--", ...files];
}

function stepdownArgv(filesFrom: string, renames: readonly string[]): string[] {
  return ["stepdown-rule", "analyze", "--files-from", filesFrom, ...renames];
}

function validatorArgv(
  filesFrom: string,
  renames: readonly string[],
): string[] {
  return ["rule-validator", "--files-from", filesFrom, ...renames];
}

export function sourcePaths(paths: readonly string[]): string[] {
  return paths.filter((file) => SOURCE_EXT.has(extname(file)));
}

function formatPaths(paths: readonly string[]): string[] {
  return paths.filter((file) => FORMAT_EXT.has(extname(file)));
}

async function writeLists(
  dir: string | undefined,
  sources: readonly string[],
  renames: readonly Rename[],
): Promise<{ filesFrom: string; renamesFrom: string | undefined }> {
  if (dir === undefined) return { filesFrom: "", renamesFrom: undefined };
  const filesFrom = join(dir, "files.txt");
  await Bun.write(filesFrom, `${sources.join("\n")}\n`);
  if (renames.length === 0) return { filesFrom, renamesFrom: undefined };
  const renamesFrom = join(dir, "renames.txt");
  const body = renames
    .map((rename) => `${rename.from}\t${rename.to}`)
    .join("\n");
  await Bun.write(renamesFrom, `${body}\n`);
  return { filesFrom, renamesFrom };
}

function tempPrefix(): string {
  return join(tmpdir(), "crap4ts-files-");
}

async function captured(spawn: GateSpawn, argv: string[]): Promise<Capture> {
  const child = spawn(argv, {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  const [stdout, stderr, code] = await childOutput(child);
  return { code, stdout, stderr };
}

function writeCaptured(stdout: string, stderr: string): void {
  if (stdout.length !== 0) process.stdout.write(stdout);
  if (stderr.length !== 0) process.stderr.write(stderr);
}

function preCommitRecord(
  finished: number,
  started: number,
  outcome: Outcome,
): PreCommitMetric {
  return {
    timestamp: new Date(finished).toISOString(),
    hook: "pre-commit",
    durationMs: finished - started,
    fileCount: outcome.fileCount,
    exitCode: outcome.exitCode,
    failedStep: outcome.failedStep,
  };
}

export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export function bunGateSpawn(
  argv: string[],
  options: {
    stdout: "inherit" | "pipe";
    stderr: "inherit" | "pipe";
    stdin: "inherit" | "ignore";
    env?: Record<string, string | undefined>;
  },
) {
  return Bun.spawn(argv, options);
}
