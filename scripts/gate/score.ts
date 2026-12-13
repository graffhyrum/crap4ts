import { CRAP_ARGV } from "./vet";

if (import.meta.main) process.exit(await runScore(scoreSpawn));

export function scoreSpawn(argv: string[]) {
  return Bun.spawn(argv);
}

export async function runScore(
  spawn: (argv: string[]) => { exited: Promise<number> },
): Promise<number> {
  const proc = spawn(scoreArgv());
  return proc.exited;
}

export function scoreArgv(): string[] {
  return [...CRAP_ARGV];
}
