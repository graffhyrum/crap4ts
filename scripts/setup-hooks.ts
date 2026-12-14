import path from "node:path";

const HOOKS_PATH = ".githooks";

type HookChild = {
  stdout?: ReadableStream<Uint8Array> | null;
  exited: Promise<number>;
};

export type HookSpawn = (
  argv: string[],
  options: {
    cwd: string;
    stdout: "pipe" | "inherit";
    stderr: "ignore" | "inherit";
  },
) => HookChild;

if (import.meta.main) process.exit(await setupHooks());

export async function setupHooks(
  spawn: HookSpawn = gitSpawn,
  cwd = process.cwd(),
): Promise<number> {
  if (!(await isRepoRoot(spawn, cwd))) return 0;
  const set = spawn(["git", "config", "core.hooksPath", HOOKS_PATH], {
    cwd,
    stdout: "inherit",
    stderr: "inherit",
  });
  return set.exited;
}

export async function isRepoRoot(
  spawn: HookSpawn,
  cwd: string,
): Promise<boolean> {
  const probe = spawn(["git", "rev-parse", "--show-toplevel"], {
    cwd,
    stdout: "pipe",
    stderr: "ignore",
  });
  const top = (await readStdout(probe.stdout)).trim();
  if ((await probe.exited) !== 0) return false;
  if (top.length === 0) return false;
  return path.resolve(top) === path.resolve(cwd);
}

async function readStdout(
  stream: ReadableStream<Uint8Array> | null | undefined,
): Promise<string> {
  if (stream == null) return "";
  return new Response(stream).text();
}

export function gitSpawn(
  argv: string[],
  options: {
    cwd: string;
    stdout: "pipe" | "inherit";
    stderr: "ignore" | "inherit";
  },
) {
  return Bun.spawn(argv, options);
}
