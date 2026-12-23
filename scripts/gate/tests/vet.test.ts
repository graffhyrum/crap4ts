import { expect, test } from "bun:test";
import { bunGateSpawn } from "../pre-commit";
import {
  gateStep,
  resolveArgv,
  runStep,
  stepArgv,
  stepEnv,
  stepLabel,
} from "../run";
import { gitWorkTreeAvailable } from "./fixtures";
import { RULE_VALIDATOR_OXLINTRC } from "../lint";
import { CRAP_ARGV, runVet, skipMutationTarget, steps, vetCli } from "../vet";

test("vet runs the ten gates in order", () => {
  expect(steps.map((step) => stepLabel(step))).toEqual([
    "fmt",
    "audit",
    "check",
    "lint",
    "test",
    "stepdown-rule",
    "rule-validator",
    "crap4ts",
    "deslop-please-ts",
    "mutate4ts",
  ]);
  expect(stepArgv(steps[0])).toEqual(["bun", "fmt"]);
  expect(stepArgv(steps[1])).toEqual(["bun", "audit"]);
  expect(stepArgv(steps[2])).toEqual(["bun", "check"]);
  expect(stepArgv(steps[3])).toEqual(["bun", "lint", "--type-aware"]);
  expect(stepArgv(steps[4])).toEqual(["bun", "test", "--coverage"]);
  expect(stepEnv(steps[4])).toEqual({ AGENT: "1" });
  expect(stepArgv(steps[5])[0]).toBe("stepdown-rule");
  expect(stepArgv(steps[5])[1]).toBe("analyze");
  expect(stepArgv(steps[6])).toEqual([
    "bun",
    "lint",
    "--no-script",
    "--config",
    RULE_VALIDATOR_OXLINTRC,
    "--quiet",
    "src/**/*.ts",
    "plugin/**/*.ts",
    "scripts/**/*.ts",
  ]);
  expect(stepArgv(steps[7])).toEqual([...CRAP_ARGV]);
  expect(CRAP_ARGV[0]).toBe("bun");
  expect(CRAP_ARGV[1]).toBe("src/index.ts");
  const mutate = stepArgv(steps[9]);
  expect(mutate[0]).toBe("mutate4ts");
  expect(mutate).toContain("--files");
  expect(mutate).toContain("src/index.ts");
  expect(mutate.some((arg) => arg.includes("node_modules"))).toBe(false);
});

test("runStep returns the child exit code", async () => {
  expect(await runStep(gateStep("ok", ["bun", "-e", "process.exit(0)"]))).toBe(
    0,
  );
  expect(await runStep(gateStep("bad", ["bun", "-e", "process.exit(4)"]))).toBe(
    4,
  );
});

test("quiet hides the banner and still reports a failure", async () => {
  const stderr = await capture(process.stderr, async () => {
    expect(
      await runStep(
        gateStep("ok", ["bun", "-e", "process.exit(0)"]),
        undefined,
        true,
      ),
    ).toBe(0);
    expect(
      await runVet([gateStep("bad", ["bun", "-e", "process.exit(5)"])], true),
    ).toBe(5);
  });
  expect(stderr).toBe('vet: step "bad" failed (exit 5)\n');
  const loud = await capture(process.stderr, async () => {
    expect(
      await runStep(gateStep("ok", ["bun", "-e", "process.exit(0)"])),
    ).toBe(0);
  });
  expect(loud).toBe("vet: ok\n");
});

test("runVet stops on the first failing step", async () => {
  const stderr = await capture(process.stderr, async () => {
    expect(
      await runVet([gateStep("ok", ["bun", "-e", "process.exit(0)"])]),
    ).toBe(0);
  });
  expect(stderr).toBe("vet: ok\n");
  expect(
    await runVet([gateStep("bad", ["bun", "-e", "process.exit(5)"])]),
  ).toBe(5);
  expect(
    await runVet([gateStep("bad", ["bun", "-e", "process.exit(1)"])]),
  ).toBe(1);
});

test("vet --help exits 0 without running gates", async () => {
  const failing = [gateStep("bad", ["bun", "-e", "process.exit(9)"])];
  const stdout = await capture(process.stdout, async () => {
    expect(await vetCli(["--help"], failing)).toBe(0);
    expect(await vetCli(["--quiet", "--help"], failing)).toBe(0);
  });
  expect(stdout).toBe(
    `${[
      "usage: bun run vet [--quiet] [--help]",
      "",
      "Run the ten quality gates in order. Stop at the first failure.",
      "",
      "options:",
      "  --quiet   hide the per-step banner",
      "  --help    show this message",
    ].join("\n")}\n`.repeat(2),
  );
});

test("vet rejects an unknown option and honors --quiet", async () => {
  const failing = [gateStep("bad", ["bun", "-e", "process.exit(9)"])];
  const stderr = await capture(process.stderr, async () => {
    expect(await vetCli(["--nope"], failing)).toBe(2);
    expect(await vetCli(["--quiet"], failing)).toBe(9);
    expect(
      await vetCli([], [gateStep("ok", ["bun", "-e", "process.exit(0)"])]),
    ).toBe(0);
  });
  expect(stderr).toBe(
    'vet: unknown option --nope\nvet: step "bad" failed (exit 9)\nvet: ok\n',
  );
  expect(stderr.includes("vet: bad\n")).toBe(false);
});

test("gitWorkTreeAvailable is true in this repository", async () => {
  if (!(await gitWorkTreeAvailable())) return;
  expect(await gitWorkTreeAvailable()).toBe(true);
});

test("gate spawn runs a command", async () => {
  if (!(await gitWorkTreeAvailable())) return;
  const child = bunGateSpawn(["git", "rev-parse", "--is-inside-work-tree"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  expect(await child.exited).toBe(0);
});

test("local binaries resolve inside node_modules", () => {
  expect(resolveArgv([])).toEqual([]);
  expect(resolveArgv(["bun", "fmt"])[0]).toBe("bun");
  expect(resolveArgv(["oxlint", "--config", RULE_VALIDATOR_OXLINTRC])[0]).toBe(
    `${process.cwd()}/node_modules/.bin/oxlint`,
  );
  expect(resolveArgv(["./tools/fmt"])[0]).toBe("./tools/fmt");
});

test("mutation targets skip dependencies, build output, and tests", () => {
  expect(skipMutationTarget("src/index.ts")).toBe(false);
  expect(skipMutationTarget("src/coverage/lcov.ts")).toBe(false);
  expect(skipMutationTarget("types.d.ts")).toBe(true);
  expect(skipMutationTarget("node_modules/pkg/index.ts")).toBe(true);
  expect(skipMutationTarget("vendor/node_modules/pkg/index.ts")).toBe(true);
  expect(skipMutationTarget("dist/index.ts")).toBe(true);
  expect(skipMutationTarget("pkg/dist/index.ts")).toBe(true);
  expect(skipMutationTarget("coverage/lcov.ts")).toBe(true);
  expect(skipMutationTarget("src/index.test.ts")).toBe(true);
  expect(skipMutationTarget("src/index.spec.tsx")).toBe(true);
  expect(skipMutationTarget("src/tests/pipeline/fixtures.ts")).toBe(true);
});

async function capture(
  stream: NodeJS.WriteStream,
  run: () => Promise<void>,
): Promise<string> {
  const chunks: string[] = [];
  const write = stream.write.bind(stream);
  stream.write = ((chunk: string | Uint8Array) => {
    chunks.push(String(chunk));
    return true;
  }) as typeof stream.write;
  try {
    await run();
  } finally {
    stream.write = write;
  }
  return chunks.join("");
}
