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
  gateStep("rule-validator", ["rule-validator"]),
  gateStep("crap4ts", CRAP_ARGV),
  gateStep("deslop-please-ts", ["deslop-please-ts"]),
  gateStep("mutate4ts", mutationArgv()),
];

export async function runVet(
  planned: readonly Step[] = steps,
): Promise<number> {
  for (const step of planned) {
    const exitCode = await runStep(step);
    if (exitCode === 0) continue;
    process.stderr.write(
      `vet: step "${stepLabel(step)}" failed (exit ${exitCode})\n`,
    );
    return exitCode;
  }
  return 0;
}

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

export function skipMutationTarget(key: string): boolean {
  if (key.endsWith(".d.ts")) return true;
  if (key.startsWith("node_modules/") || key.includes("/node_modules/"))
    return true;
  if (key.startsWith("dist/") || key.includes("/dist/")) return true;
  if (key.startsWith("coverage/")) return true;
  return /\.(test|spec)\.(ts|tsx|mts|cts)$/.test(key);
}

if (import.meta.main) process.exit(await runVet());
