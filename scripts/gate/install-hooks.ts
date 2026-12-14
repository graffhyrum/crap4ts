type HookChild = {
  stdout?: ReadableStream<Uint8Array> | null;
  exited: Promise<number>;
};

type HookSpawn = (
  argv: string[],
  options: {
    stdout: "pipe" | "inherit";
    stderr: "ignore" | "inherit";
  },
) => HookChild;

if (import.meta.main) process.exit(await installHooks(gitSpawn));

export function gitSpawn(
  argv: string[],
  options: {
    stdout: "pipe" | "inherit";
    stderr: "ignore" | "inherit";
  },
) {
  return Bun.spawn(argv, options);
}

export async function installHooks(
  spawn: HookSpawn,
  moduleDir = import.meta.dir,
): Promise<number> {
  if (installingAsDependency(moduleDir)) return 0;
  const probe = spawn(["git", "rev-parse", "--is-inside-work-tree"], {
    stdout: "pipe",
    stderr: "ignore",
  });
  const inside = (
    await new Response(probe.stdout ?? new Blob([]).stream()).text()
  ).trim();
  if ((await probe.exited) !== 0) return 0;
  if (inside !== "true") return 0;
  const set = spawn(["git", "config", "core.hooksPath", ".githooks"], {
    stdout: "inherit",
    stderr: "inherit",
  });
  return set.exited;
}

export function installingAsDependency(moduleDir: string): boolean {
  return moduleDir.split(/[/\\]/).includes("node_modules");
}
