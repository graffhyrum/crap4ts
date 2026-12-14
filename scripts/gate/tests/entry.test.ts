import { expect, test } from "bun:test";
import { childOutput, gateStep, spawnEnv } from "../run";
import {
  gitSpawn,
  installHooks,
  installingAsDependency,
} from "../install-hooks";
import {
  inheritSpawn,
  lintCli,
  oxlintArgv,
  runLint,
  typeAwareFlag,
} from "../lint";
import { CRAP_ARGV } from "../vet";
import { runScore, scoreArgv, scoreSpawn } from "../score";

test("installHooks sets core.hooksPath inside a work tree", async () => {
  const calls: string[][] = [];
  const code = await installHooks((argv) => {
    calls.push(argv);
    const inside = argv[1] === "rev-parse";
    return {
      stdout: new Blob([inside ? "true\n" : ""]).stream(),
      exited: Promise.resolve(0),
    };
  });
  expect(code).toBe(0);
  expect(calls).toEqual([
    ["git", "rev-parse", "--is-inside-work-tree"],
    ["git", "config", "core.hooksPath", ".githooks"],
  ]);
});

test("installHooks skips config when git is not a work tree", async () => {
  const calls: string[][] = [];
  const exited = await installHooks((argv) => {
    calls.push(argv);
    return {
      stdout: new Blob(["false\n"]).stream(),
      exited: Promise.resolve(0),
    };
  });
  expect(exited).toBe(0);
  expect(calls).toEqual([["git", "rev-parse", "--is-inside-work-tree"]]);
});

test("installHooks does not set git config when installed as a dependency", async () => {
  const calls: string[][] = [];
  const exited = await installHooks(() => {
    calls.push(["git"]);
    return {
      stdout: new Blob(["true\n"]).stream(),
      exited: Promise.resolve(0),
    };
  }, "/app/node_modules/@graffhyrum/crap4ts/scripts/gate");
  expect(exited).toBe(0);
  expect(calls).toEqual([]);
  expect(installingAsDependency("/repo/scripts/gate")).toBe(false);
});

test("installHooks skips config when git fails", async () => {
  const calls: string[][] = [];
  const exited = await installHooks((argv) => {
    calls.push(argv);
    return {
      stdout: new Blob([""]).stream(),
      exited: Promise.resolve(128),
    };
  });
  expect(exited).toBe(0);
  expect(calls).toHaveLength(1);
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
  expect(
    await gitSpawn(["git", "rev-parse", "--is-inside-work-tree"], {
      stdout: "pipe",
      stderr: "ignore",
    }).exited,
  ).toBe(0);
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
