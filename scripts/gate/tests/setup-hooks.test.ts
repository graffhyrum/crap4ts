import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";
import {
  gitSpawn,
  isRepoRoot,
  setupHooks,
  type HookSpawn,
} from "../../setup-hooks";
import { gitWorkTreeAvailable } from "./fixtures";

test("setupHooks sets core.hooksPath only at the git root", async () => {
  const root = "/repo";
  const calls: Call[] = [];
  const code = await setupHooks(fake(calls, root, 0), root);
  expect(code).toBe(0);
  expect(calls).toEqual([probeCall(root), configCall(root)]);
  const crlf: Call[] = [];
  expect(await setupHooks(fake(crlf, `${root}\r\n`, 0), `${root}/`)).toBe(0);
  expect(crlf).toEqual([probeCall(`${root}/`), configCall(`${root}/`)]);
  const other: Call[] = [];
  expect(await setupHooks(fake(other, "/other", 0), root)).toBe(0);
  expect(other).toEqual([probeCall(root)]);
  const failed: Call[] = [];
  expect(await setupHooks(fake(failed, root, 128), root)).toBe(0);
  expect(failed).toEqual([probeCall(root)]);
  const empty: Call[] = [];
  expect(await setupHooks(fake(empty, " \n", 0), root)).toBe(0);
  expect(empty).toEqual([probeCall(root)]);
  const missing: Call[] = [];
  expect(
    await setupHooks((argv, options) => {
      missing.push({ argv, options });
      return { stdout: null, exited: Promise.resolve(0) };
    }, root),
  ).toBe(0);
  expect(missing).toEqual([probeCall(root)]);
  const denied: Call[] = [];
  expect(await setupHooks(fake(denied, root, 0, 4), root)).toBe(4);
  expect(denied).toEqual([probeCall(root), configCall(root)]);
});

test("a blank toplevel is not the git root", async () => {
  const blank: Call[] = [];
  expect(await isRepoRoot(fake(blank, " \n", 0), process.cwd())).toBe(false);
  expect(blank).toEqual([probeCall(process.cwd())]);
});

test("isRepoRoot is false when rev-parse fails", async () => {
  const calls: Call[] = [];
  expect(await isRepoRoot(fake(calls, "/repo", 128), "/repo")).toBe(false);
  expect(calls).toEqual([probeCall("/repo")]);
});

test("gitSpawn returns a child process handle", async () => {
  const child = gitSpawn([process.execPath, "-e", "process.exit(0)"], {
    cwd: process.cwd(),
    stdout: "pipe",
    stderr: "ignore",
  });
  expect(await child.exited).toBe(0);
});

test("setupHooks uses the real git root", async () => {
  if (!(await gitWorkTreeAvailable())) return;
  expect(await isRepoRoot(gitSpawn, process.cwd())).toBe(true);
  const dir = await mkdtemp(join(tmpdir(), "crap4ts-hooks-"));
  try {
    expect(await isRepoRoot(gitSpawn, dir)).toBe(false);
    expect(await setupHooks(gitSpawn, dir)).toBe(0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const child = gitSpawn(["git", "rev-parse", "--show-toplevel"], {
    cwd: process.cwd(),
    stdout: "pipe",
    stderr: "ignore",
  });
  expect(await child.exited).toBe(0);
});

type Call = {
  argv: string[];
  options: {
    cwd: string;
    stdout: "pipe" | "inherit";
    stderr: "ignore" | "inherit";
  };
};

function probeCall(cwd: string): Call {
  return {
    argv: ["git", "rev-parse", "--show-toplevel"],
    options: { cwd, stdout: "pipe", stderr: "ignore" },
  };
}

function configCall(cwd: string): Call {
  return {
    argv: ["git", "config", "core.hooksPath", ".githooks"],
    options: { cwd, stdout: "inherit", stderr: "inherit" },
  };
}

function fake(
  calls: Call[],
  top: string,
  probeCode: number,
  configCode = 0,
): HookSpawn {
  return (argv, options) => {
    calls.push({ argv, options });
    const probe = argv[1] === "rev-parse";
    return {
      stdout: new Blob([probe ? top : ""]).stream(),
      exited: Promise.resolve(probe ? probeCode : configCode),
    };
  };
}
