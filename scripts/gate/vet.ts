import { ruleValidatorArgv } from "./lint";
import { gateStep, runStep, stepLabel, type Step } from "./run";
const SOURCE_GLOBS = [
  "src/**/*.ts",
  "plugin/**/*.ts",
  "scripts/**/*.ts",
] as const;
export const CRAP_ARGV = [
  "bun",
  "src/index.ts",
  "-c",
  "coverage/lcov.info",
  "-f",
  "lcov",
  "--exclude",
  "**/*.test.ts",
  "--quiet",
] as const;
export const steps: readonly Step[] = [
  gateStep("fmt", ["bun", "fmt"]),
  gateStep("audit", ["bun", "audit"]),
  gateStep("check", ["bun", "check"]),
  gateStep("lint", ["bun", "lint", "--type-aware"]),
  gateStep("test", ["bun", "test", "--coverage"], { AGENT: "1" }),
  gateStep("stepdown-rule", ["stepdown-rule", "analyze", ...SOURCE_GLOBS]),
  gateStep("rule-validator", ruleValidatorArgv(SOURCE_GLOBS)),
  gateStep("crap4ts", CRAP_ARGV),
  gateStep("deslop-please-ts", ["deslop-please-ts"]),
  gateStep("mutate4ts", mutationArgv()),
];
if (import.meta.main) process.exit(await vetCli());
function mutationArgv(): string[] {
  const argv = ["mutate4ts"];
  const files: string[] = [];
  for (const file of new Bun.Glob("**/*.{ts,tsx,mts,cts}").scanSync({
    cwd: process.cwd(),
  })) {
    const key = file.replaceAll("\\", "/");
    if (skipMutationTarget(key)) continue;
    files.push(key);
  }
  files.sort();
  for (const file of files) argv.push("--files", file);
  return argv;
}
export async function vetCli(
  argv: readonly string[] = process.argv.slice(2),
  planned: readonly Step[] = steps,
): Promise<number> {
  const flags = parseVetArgs(argv);
  if (flags.help) {
    process.stdout.write(`${vetUsage()}\n`);
    return 0;
  }
  if (flags.unknown.length > 0) {
    process.stderr.write(`vet: unknown option ${flags.unknown.join(", ")}\n`);
    return 2;
  }
  return runVet(planned, flags.quiet);
}
function parseVetArgs(argv: readonly string[]): {
  readonly help: boolean;
  readonly quiet: boolean;
  readonly unknown: readonly string[];
} {
  return {
    help: argv.includes("--help"),
    quiet: argv.includes("--quiet"),
    unknown: argv.filter((arg) => arg !== "--quiet" && arg !== "--help"),
  };
}
function vetUsage(): string {
  return [
    "usage: bun run vet [--quiet] [--help]",
    "",
    "Run the ten quality gates in order. Stop at the first failure.",
    "",
    "options:",
    "  --quiet   hide the per-step banner",
    "  --help    show this message",
  ].join("\n");
}
export async function runVet(
  planned: readonly Step[] = steps,
  quiet = false,
): Promise<number> {
  for (const step of planned) {
    const exitCode = await runStep(step, undefined, quiet);
    if (exitCode === 0) continue;
    process.stderr.write(
      `vet: step "${stepLabel(step)}" failed (exit ${exitCode})\n`,
    );
    return exitCode;
  }
  return 0;
}
export function skipMutationTarget(key: string): boolean {
  if (key.endsWith(".d.ts")) return true;
  if (key.startsWith("node_modules/") || key.includes("/node_modules/"))
    return true;
  if (key.startsWith("dist/") || key.includes("/dist/")) return true;
  if (key.startsWith("coverage/")) return true;
  if (key.endsWith("/fixtures.ts")) return true;
  return /\.(test|spec)\.(ts|tsx|mts|cts)$/.test(key);
}
