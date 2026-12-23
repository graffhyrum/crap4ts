import { resolveArgv } from "./run";

export const typeAwareFlag = "--type-aware";

export const RULE_VALIDATOR_OXLINTRC =
  "node_modules/@graffhyrum/rule-validator/lint/.oxlintrc.json";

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

export function ruleValidatorArgv(paths: readonly string[]): string[] {
  return [
    "bun",
    "lint",
    "--no-script",
    "--config",
    RULE_VALIDATOR_OXLINTRC,
    "--quiet",
    ...paths,
  ];
}

export function inheritSpawn(argv: string[]) {
  return Bun.spawn(resolveArgv(argv), {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
  });
}
