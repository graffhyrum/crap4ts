export const typeAwareFlag = "--type-aware";

if (import.meta.main) process.exit(await lintCli());

export async function lintCli(
  argv: readonly string[] = process.argv.slice(2),
  spawn: (argv: string[]) => { exited: Promise<number> } = inheritSpawn,
): Promise<number> {
  return runLint(argv, spawn);
}

export async function runLint(
  argv: readonly string[],
  spawn: (argv: string[]) => { exited: Promise<number> },
): Promise<number> {
  const proc = spawn(oxlintArgv(argv));
  return proc.exited;
}

export function oxlintArgv(argv: readonly string[]): string[] {
  return [
    "oxlint",
    typeAwareFlag,
    ...argv.filter((arg) => arg !== typeAwareFlag),
  ];
}

export function inheritSpawn(argv: string[]) {
  return Bun.spawn(argv, {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
  });
}
