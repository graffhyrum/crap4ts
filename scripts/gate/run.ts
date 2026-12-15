export type Step = {
  readonly label: string;
  readonly argv: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
};

export type GateChild = {
  readonly stdout: unknown;
  readonly stderr: unknown;
  readonly exited: Promise<number>;
};

export type GateSpawn = (
  argv: string[],
  options: {
    stdout: "inherit" | "pipe";
    stderr: "inherit" | "pipe";
    stdin: "inherit" | "ignore";
    env?: Record<string, string | undefined>;
  },
) => GateChild;

export function gateStep(
  label: string,
  argv: readonly string[],
  env?: Readonly<Record<string, string>>,
): Step {
  return { label, argv, env };
}

export function stepLabel(step: Step): string {
  return step.label;
}

export function stepArgv(step: Step): readonly string[] {
  return step.argv;
}

export function stepEnv(
  step: Step,
): Readonly<Record<string, string>> | undefined {
  return step.env;
}

export async function childOutput(
  child: GateChild,
): Promise<readonly [string, string, number]> {
  const [stdout, stderr, exited] = await Promise.all([
    textOf(child.stdout),
    textOf(child.stderr),
    child.exited,
  ]);
  return [stdout, stderr, exited];
}

export async function runStep(
  step: Step,
  spawn?: GateSpawn,
  quiet = false,
): Promise<number> {
  if (!quiet) process.stderr.write(`vet: ${step.label}\n`);
  const proc = (spawn ?? bunSpawn)(resolveArgv(step.argv), {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
    env: spawnEnv(step),
  });
  return proc.exited;
}

export function spawnEnv(
  step: Step,
): Record<string, string | undefined> | undefined {
  if (step.env === undefined) return undefined;
  return { ...process.env, ...step.env };
}

function textOf(stream: unknown): Promise<string> {
  if (!isReadable(stream)) return Promise.resolve("");
  return new Response(stream).text();
}

function isReadable(stream: unknown): stream is ReadableStream {
  return typeof stream === "object" && stream !== null && "getReader" in stream;
}

function bunSpawn(
  argv: string[],
  options: {
    stdout: "inherit" | "pipe";
    stderr: "inherit" | "pipe";
    stdin: "inherit" | "ignore";
    env?: Record<string, string | undefined>;
  },
): GateChild {
  return Bun.spawn(argv, options);
}

export function resolveArgv(argv: readonly string[]): string[] {
  const [bin, ...rest] = argv;
  if (bin === undefined) return [];
  if (bin === "bun" || bin.includes("/")) return [...argv];
  return [localBin(bin), ...rest];
}

function localBin(name: string): string {
  return `${process.cwd()}/node_modules/.bin/${name}`;
}
