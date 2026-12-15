export type PreCommitMetric = {
  readonly timestamp: string;
  readonly hook: "pre-commit";
  readonly durationMs: number;
  readonly fileCount: number;
  readonly exitCode: number;
  readonly failedStep: string | null;
};

export type FullHookMetric = {
  readonly timestamp: string;
  readonly hook: "pre-push" | "pre-merge-commit";
  readonly durationMs: number;
  readonly exitCode: number;
};

export type MetricRecord = PreCommitMetric | FullHookMetric;

export const METRICS_PATH = ".vet-metrics.jsonl";

const FULL_HOOKS = ["pre-push", "pre-merge-commit"] as const;

export type FullHookName = (typeof FULL_HOOKS)[number];

type VetSpawn = (argv: readonly string[]) => Promise<number>;

type Clock = () => number;

if (import.meta.main) process.exit(await fullHookMain(process.argv.slice(2)));

export async function fullHookMain(
  argv: readonly string[],
  spawn: VetSpawn = bunVet,
  record: (entry: FullHookMetric) => Promise<void> = appendMetric,
  now: Clock = Date.now,
): Promise<number> {
  const name = argv[0];
  if (!isFullHook(name)) {
    process.stderr.write("full-hook: expected pre-push or pre-merge-commit\n");
    return 2;
  }
  return runFullHook(name, spawn, record, now);
}

export function isFullHook(value: string | undefined): value is FullHookName {
  for (const name of FULL_HOOKS) {
    if (name === value) return true;
  }
  return false;
}

export async function runFullHook(
  hook: FullHookName,
  spawn: VetSpawn = bunVet,
  record: (entry: FullHookMetric) => Promise<void> = appendMetric,
  now: Clock = Date.now,
): Promise<number> {
  const started = now();
  const exitCode = await spawn(["bun", "run", "vet"]);
  const finished = now();
  await record(fullHookRecord(hook, finished, started, exitCode));
  return exitCode;
}

function fullHookRecord(
  hook: FullHookName,
  finished: number,
  started: number,
  exitCode: number,
): FullHookMetric {
  return {
    timestamp: new Date(finished).toISOString(),
    hook,
    durationMs: finished - started,
    exitCode,
  };
}

export async function appendMetric(
  record: MetricRecord,
  metricsPath = METRICS_PATH,
): Promise<void> {
  const file = Bun.file(metricsPath);
  const prior = (await file.exists()) ? await file.text() : "";
  const body =
    prior.length === 0 || prior.endsWith("\n") ? prior : `${prior}\n`;
  await Bun.write(metricsPath, `${body}${JSON.stringify(record)}\n`);
}

export function partialStagePaths(porcelain: string): readonly string[] {
  const paths: string[] = [];
  for (const raw of porcelain.split("\n")) {
    const file = partialPath(stripCr(raw));
    if (file !== null) paths.push(file);
  }
  return paths;
}

export function partialStageMessage(paths: readonly string[]): string {
  const lines = paths.map(
    (file) => `pre-commit: ${file} is staged and also has unstaged edits`,
  );
  lines.push(
    "pre-commit: stage the rest of those edits or restore the working tree before committing",
  );
  return lines.join("\n");
}

function stripCr(line: string): string {
  if (line.endsWith("\r")) return line.slice(0, -1);
  return line;
}

function partialPath(line: string): string | null {
  if (line.length < 4 || line.charAt(2) !== " ") return null;
  if (!isRecordedChange(line.charAt(0)) || !isRecordedChange(line.charAt(1))) {
    return null;
  }
  const file = porcelainPath(line.slice(3));
  if (file.length === 0) return null;
  return file;
}

function isRecordedChange(status: string): boolean {
  return status !== " " && status !== "?" && status !== "!";
}

function porcelainPath(rest: string): string {
  const marker = " -> ";
  const at = rest.lastIndexOf(marker);
  const raw = at === -1 ? rest : rest.slice(at + marker.length);
  return unquote(raw.trimStart());
}

function unquote(value: string): string {
  if (!value.startsWith('"') || !value.endsWith('"')) return value;
  try {
    return JSON.parse(value) as string;
  } catch {
    return value;
  }
}

export async function bunVet(argv: readonly string[]): Promise<number> {
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (key.startsWith("GIT_")) delete env[key];
  const proc = Bun.spawn([...argv], {
    stdin: "ignore",
    stdout: "inherit",
    stderr: "inherit",
    env,
  });
  return proc.exited;
}
