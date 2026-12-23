import { expect, test } from "bun:test";
import { childOutput, gateStep, spawnEnv } from "../run";
import {
  inheritSpawn,
  lintCli,
  oxlintArgv,
  RULE_VALIDATOR_OXLINTRC,
  runLint,
  typeAwareFlag,
} from "../lint";
import { CRAP_ARGV } from "../vet";
import { runScore, scoreArgv, scoreSpawn } from "../score";

test("rule validator oxlint config points at the packaged rules", () => {
  expect(RULE_VALIDATOR_OXLINTRC).toContain("@graffhyrum/rule-validator");
  expect(RULE_VALIDATOR_OXLINTRC.endsWith(".oxlintrc.json")).toBe(true);
});

test("oxlint always receives the type-aware flag once", () => {
  expect(typeAwareFlag).toBe("--type-aware");
  expect(oxlintArgv(["--deny", "--type-aware"])).toEqual([
    "oxlint",
    "--type-aware",
    "--deny",
  ]);
});

test("lint cli runs oxlint for this process", async () => {
  const previous = process.env.PATH;
  process.env.PATH = `${process.cwd()}/node_modules/.bin:${previous ?? ""}`;
  try {
    expect(await lintCli()).toBe(0);
  } finally {
    process.env.PATH = previous;
  }
});

test("runLint returns the oxlint exit code", async () => {
  let argv: string[] = [];
  const code = await runLint(["src/index.ts"], (next) => {
    argv = next;
    return { exited: Promise.resolve(0) };
  });
  expect(code).toBe(0);
  expect(argv).toEqual(["oxlint", "--type-aware", "src/index.ts"]);
});

test("spawnEnv copies process env only when the step sets one", () => {
  expect(spawnEnv(gateStep("plain", ["bun"]))).toBeUndefined();
  const env = spawnEnv(gateStep("agent", ["bun"], { AGENT: "1" }));
  expect(env?.AGENT).toBe("1");
});

test("child output treats a missing stream as empty text", async () => {
  const [stdout, stderr, code] = await childOutput({
    stdout: null,
    stderr: null,
    exited: Promise.resolve(0),
  });
  expect(stdout).toBe("");
  expect(stderr).toBe("");
  expect(code).toBe(0);
  const plain = await childOutput({
    stdout: {},
    stderr: {},
    exited: Promise.resolve(4),
  });
  expect(plain[0]).toBe("");
  expect(plain[1]).toBe("");
  expect(plain[2]).toBe(4);
});

test("spawn helpers run a command", async () => {
  expect(await inheritSpawn([process.execPath, "--version"]).exited).toBe(0);
  expect(await scoreSpawn([process.execPath, "--version"]).exited).toBe(0);
});

test("score runs the local crap4ts gate", async () => {
  expect(scoreArgv()).toEqual([...CRAP_ARGV]);
  let argv: string[] = [];
  const code = await runScore((next) => {
    argv = next;
    return { exited: Promise.resolve(0) };
  });
  expect(code).toBe(0);
  expect(argv).toEqual([...CRAP_ARGV]);
});
