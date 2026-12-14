import { expect, test } from "bun:test";
import {
  bunGateSpawn,
  fileScopedSteps,
  main,
  mutationPaths,
  parseSelectorText,
  sourcePaths,
} from "../pre-commit";
import {
  gateStep,
  resolveArgv,
  runStep,
  stepArgv,
  stepEnv,
  stepLabel,
  type GateSpawn,
} from "../run";
import { CRAP_ARGV, runVet, skipMutationTarget, steps } from "../vet";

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
  expect(stepArgv(steps[7])).toEqual([...CRAP_ARGV]);
  expect(CRAP_ARGV[0]).toBe("bun");
  expect(CRAP_ARGV[1]).toBe("src/index.ts");
  const mutate = stepArgv(steps[9]);
  expect(mutate[0]).toBe("mutate4ts");
  expect(mutate).toContain("--files");
  expect(mutate).toContain("src/index.ts");
  expect(mutate.some((arg) => arg.includes("node_modules"))).toBe(false);
});

test("pre-commit feeds staged sources through --files-from", () => {
  expect(parseSelectorText("src/cli.ts\n\nplugin/hooks/stop.ts\na\n")).toEqual([
    "src/cli.ts",
    "plugin/hooks/stop.ts",
    "a",
  ]);
  expect(
    sourcePaths([
      "README.md",
      "src/cli.ts",
      "notes.txt",
      "a.b/readme",
      "dir/b.tsx",
    ]),
  ).toEqual(["src/cli.ts", "dir/b.tsx"]);
  const gated = fileScopedSteps("/tmp/files.txt");
  for (const step of gated) {
    expect(stepArgv(step)).toContain("--files-from");
    expect(stepArgv(step)).toContain("/tmp/files.txt");
  }
  expect(stepArgv(gated[0])).toContain("analyze");
  expect(stepArgv(gated[2])[1]).toBe("src/index.ts");
  const mutateStep = fileScopedSteps("/tmp/files.txt", "/tmp/mutate.txt")[3];
  if (mutateStep === undefined) throw new Error("missing mutate step");
  expect(stepArgv(mutateStep)).toContain("/tmp/mutate.txt");
  expect(
    mutationPaths(["src/index.ts", "src/index.test.ts", "types.d.ts"]),
  ).toEqual(["src/index.ts"]);
});

test("runStep returns the child exit code", async () => {
  expect(await runStep(gateStep("ok", ["bun", "-e", "process.exit(0)"]))).toBe(
    0,
  );
  expect(await runStep(gateStep("bad", ["bun", "-e", "process.exit(4)"]))).toBe(
    4,
  );
});

test("runVet stops on the first failing step", async () => {
  expect(await runVet([gateStep("ok", ["bun", "-e", "process.exit(0)"])])).toBe(
    0,
  );
  expect(
    await runVet([gateStep("bad", ["bun", "-e", "process.exit(5)"])]),
  ).toBe(5);
  expect(
    await runVet([gateStep("bad", ["bun", "-e", "process.exit(1)"])]),
  ).toBe(1);
});

test("gate spawn runs a command", async () => {
  const child = bunGateSpawn(["git", "rev-parse", "--is-inside-work-tree"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  expect(await child.exited).toBe(0);
});

test("pre-commit skips scoring and mutation for a staged test file", async () => {
  const names = await stagedNames("src/index.test.ts\n");
  expect(names).toContain("stepdown-rule");
  expect(names).toContain("rule-validator");
  expect(names).not.toContain("crap4ts");
  expect(names).not.toContain("mutate4ts");
});

test("pre-commit scores and mutates one staged source file", async () => {
  const names = await stagedNames("src/cli.ts\n");
  expect(names).toContain("crap4ts");
  expect(names).toContain("mutate4ts");
});

async function stagedNames(stdout: string): Promise<string[]> {
  const names: string[] = [];
  let calls = 0;
  const spawn: GateSpawn = (argv) => {
    names.push(commandName(argv));
    calls += 1;
    return {
      stdout: new Response(calls === 1 ? stdout : "").body,
      stderr: new Response("").body,
      exited: Promise.resolve(0),
    };
  };
  expect(await main(spawn)).toBe(0);
  return names;
}

function commandName(argv: readonly string[]): string {
  const head = argv[0] ?? "";
  if (head === "bun" && argv[1] === "src/index.ts") return "crap4ts";
  if (head === "bun") return argv[1] ?? "bun";
  return head.split("/").at(-1) ?? head;
}

test("pre-commit runs file-scoped gates for staged sources", async () => {
  expect(await main(scripted([{ out: "" }]))).toBe(0);
  expect(await main(scripted([{ code: 2, err: "drift\n" }]))).toBe(2);
  expect(await main(scripted([{ out: "src/index.test.ts\n" }]))).toBe(0);
  expect(await main(scripted([{ out: "src/cli.ts\n" }, { code: 1 }]))).toBe(1);
  expect(await main(scripted([{ out: "src/cli.ts\n" }, { code: 9 }]))).toBe(9);
  expect(
    await main(scripted([{ out: "src/cli.ts\n" }, { code: 0 }, { code: 6 }])),
  ).toBe(6);
  expect(
    await main(
      scripted([
        { out: "src/cli.ts\n" },
        { code: 0 },
        { code: 1 },
        { code: 0 },
      ]),
    ),
  ).toBe(1);
  expect(
    await main(
      scripted([
        { out: "README.md\nsrc/cli.ts\n" },
        { code: 0 },
        { code: 0 },
        { code: 0 },
        { code: 0 },
        { code: 0 },
      ]),
    ),
  ).toBe(0);
});

function scripted(
  outputs: ReadonlyArray<{ out?: string; err?: string; code?: number }>,
): GateSpawn {
  let index = 0;
  return () => {
    const next = outputs[index] ?? {};
    index += 1;
    return {
      stdout: new Response(next.out ?? "").body,
      stderr: new Response(next.err ?? "").body,
      exited: Promise.resolve(next.code ?? 0),
    };
  };
}

test("local binaries resolve inside node_modules", () => {
  expect(resolveArgv([])).toEqual([]);
  expect(resolveArgv(["bun", "fmt"])[0]).toBe("bun");
  expect(
    resolveArgv(["rule-validator"])[0]?.endsWith(
      "/node_modules/.bin/rule-validator",
    ),
  ).toBe(true);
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
});

test("pre-commit prints a one-character selector error and skips an empty one", async () => {
  const chunks: string[] = [];
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((chunk: string | Uint8Array) => {
    chunks.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  try {
    expect(await main(scripted([{ code: 3, err: "x" }]))).toBe(3);
    expect(chunks).toEqual(["x"]);
    chunks.length = 0;
    expect(await main(scripted([{ code: 3, err: "" }]))).toBe(3);
    expect(chunks).toEqual([]);
  } finally {
    process.stderr.write = write;
  }
});
