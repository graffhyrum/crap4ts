import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import {
  childOutput,
  gateStep,
  resolveArgv,
  runStep,
  stepLabel,
  type GateSpawn,
  type Step,
} from "./run";
import { skipMutationTarget } from "./vet";

const SOURCE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

if (import.meta.main) process.exit(await main());

export async function main(spawn: GateSpawn = bunGateSpawn): Promise<number> {
  const selected = spawn(resolveArgv(["file-selector", "--staged"]), {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  const [stdout, stderr, selectedCode] = await childOutput(selected);
  if (selectedCode !== 0) {
    if (stderr.length > 0) process.stderr.write(stderr);
    return selectedCode;
  }
  const files = sourcePaths(parseSelectorText(stdout));
  if (files.length === 0) return 0;

  const dir = await mkdtemp(join(tmpdir(), "crap4ts-files-"));
  const list = join(dir, "files.txt");
  try {
    await Bun.write(list, `${files.join("\n")}\n`);
    const mutateList = join(dir, "mutate.txt");
    const mutateFiles = mutationPaths(files);
    await Bun.write(mutateList, `${mutateFiles.join("\n")}\n`);
    const coverage = spawn(["bun", "test", "--coverage"], {
      stdout: "inherit",
      stderr: "inherit",
      stdin: "inherit",
      env: { ...process.env, AGENT: "1" },
    });
    const coverageOutput = await childOutput(coverage);
    const coverageCode = coverageOutput[2];
    if (coverageCode !== 0) return coverageCode;
    const planned =
      mutateFiles.length === 0
        ? fileScopedSteps(list).filter((step) => {
            const label = stepLabel(step);
            return label !== "mutate4ts" && label !== "crap4ts";
          })
        : fileScopedSteps(list, mutateList);
    for (const step of planned) {
      const exitCode = await runStep(step, spawn);
      if (exitCode !== 0) return exitCode;
    }
    return 0;
  } finally {
    await rm(dir, { recursive: true });
  }
}

export function fileScopedSteps(
  filesFrom: string,
  mutateFrom = filesFrom,
): readonly Step[] {
  return [
    gateStep("stepdown-rule", [
      "stepdown-rule",
      "analyze",
      "--files-from",
      filesFrom,
    ]),
    gateStep("rule-validator", ["rule-validator", "--files-from", filesFrom]),
    gateStep("crap4ts", [
      "bun",
      "src/index.ts",
      "-c",
      "coverage/lcov.info",
      "-f",
      "lcov",
      "--exclude",
      "**/*.test.ts",
      "--quiet",
      "--files-from",
      mutateFrom,
    ]),
    gateStep("mutate4ts", ["mutate4ts", "--files-from", mutateFrom], {
      AGENT: "1",
    }),
  ];
}

export function parseSelectorText(stdout: string): string[] {
  return stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function sourcePaths(paths: readonly string[]): string[] {
  return paths.filter((file) => SOURCE_EXT.has(extname(file)));
}

export function mutationPaths(paths: readonly string[]): string[] {
  return paths.filter((file) => !skipMutationTarget(file));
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
