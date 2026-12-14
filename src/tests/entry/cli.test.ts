import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { test, expect, describe } from "bun:test";
import { parseCli } from "../../cli/cli";
import { CrapError } from "../../engine/types";

async function captureExit(argv: string[]): Promise<string[]> {
  const logs: string[] = [];
  const log = console.log;
  const exit = process.exit;
  console.log = (message?: unknown) => {
    logs.push(String(message));
  };
  process.exit = ((status?: number) => {
    throw new Error(`exit ${status ?? 0}`);
  }) as typeof process.exit;
  try {
    await expect(parseCli(argv)).rejects.toThrow("exit 0");
  } finally {
    console.log = log;
    process.exit = exit;
  }
  return logs;
}

describe("CLI parsing", () => {
  test("parses defaults with no args", async () => {
    const config = await parseCli(["node", "crap4ts"]);
    expect(config.coveragePath).toBe("./coverage/coverage-final.json");
    expect(config.threshold).toBe(30);
    expect(config.projectThreshold).toBe(0);
    expect(config.output).toBe("table");
    expect(config.sort).toBe("score");
    expect(config.showAll).toBe(false);
    expect(config.format).toBeUndefined();
    expect(config.skipGitignore).toBe(false);
    expect(config.quiet).toBe(false);
    expect(config.seed).toBe(false);
    expect(config.targeting.filesFromPresent).toBe(false);
    expect(config.targeting.filesFromEmpty).toBe(false);
    expect(config.targeting.legacyPresent).toBe(false);
  });

  test("parses coverage path", async () => {
    const config = await parseCli(["node", "crap4ts", "-c", "my-cov.json"]);
    expect(config.coveragePath).toBe("my-cov.json");
  });

  test("parses format", async () => {
    const config = await parseCli(["node", "crap4ts", "-f", "lcov"]);
    expect(config.format).toBe("lcov");
  });

  test("throws on invalid format", async () => {
    await expect(parseCli(["node", "crap4ts", "-f", "bad"])).rejects.toThrow(
      CrapError,
    );
  });

  test("unknown option throws the parser error", async () => {
    await expect(parseCli(["node", "crap4ts", "--nope"])).rejects.toThrow(
      "Unknown option '--nope'",
    );
  });

  test("missing option value throws the parser error", async () => {
    await expect(parseCli(["node", "crap4ts", "-c"])).rejects.toThrow(
      "argument missing",
    );
  });

  test("throws on invalid output", async () => {
    await expect(parseCli(["node", "crap4ts", "-o", "bad"])).rejects.toThrow(
      CrapError,
    );
  });

  test("throws on invalid sort", async () => {
    await expect(
      parseCli(["node", "crap4ts", "--sort", "bad"]),
    ).rejects.toThrow(CrapError);
  });

  test("throws on invalid threshold", async () => {
    await expect(parseCli(["node", "crap4ts", "-t", "abc"])).rejects.toThrow(
      CrapError,
    );
  });

  test("parses a numeric threshold", async () => {
    expect((await parseCli(["node", "crap4ts", "-t", "15"])).threshold).toBe(
      15,
    );
    expect(
      (await parseCli(["node", "crap4ts", "--project-threshold", "12"]))
        .projectThreshold,
    ).toBe(12);
  });

  test("--help prints usage and exits 0", async () => {
    const logs = await captureExit(["node", "crap4ts", "--help"]);
    expect(logs[0]).toContain("Usage: crap4ts");
    expect(logs[0]).toContain("--coverage");
    expect(logs[0]).toContain("--files-from");
  });

  test("--version prints the package version and exits 0", async () => {
    const pkg = (await Bun.file("package.json").json()) as { version: string };
    const logs = await captureExit(["node", "crap4ts", "--version"]);
    expect(logs).toEqual([pkg.version]);
  });

  test("parses positional files", async () => {
    const config = await parseCli(["node", "crap4ts", "a.ts", "b.ts"]);
    expect(config.files).toEqual(["a.ts", "b.ts"]);
    expect(config.targeting.legacyPresent).toBe(true);
  });

  test("one positional file is still a legacy list", async () => {
    const config = await parseCli(["node", "crap4ts", "src/only.ts"]);
    expect(config.files).toEqual(["src/only.ts"]);
    expect(config.targeting.legacyPresent).toBe(true);
  });

  test("gitignore, quiet, and seed turn on independently", async () => {
    const gitignore = await parseCli(["node", "crap4ts", "--no-gitignore"]);
    expect(gitignore.skipGitignore).toBe(true);
    expect(gitignore.quiet).toBe(false);
    expect(gitignore.seed).toBe(false);
    const quiet = await parseCli(["node", "crap4ts", "-q"]);
    expect(quiet.quiet).toBe(true);
    expect(quiet.skipGitignore).toBe(false);
    const seed = await parseCli(["node", "crap4ts", "--seed"]);
    expect(seed.seed).toBe(true);
    expect(seed.targeting.filesFromPresent).toBe(false);
    expect(seed.targeting.legacyPresent).toBe(false);
  });

  test("files-from reads paths and an empty list is empty", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-cli-files-"));
    try {
      const filled = path.join(dir, "paths.txt");
      const empty = path.join(dir, "empty.txt");
      await writeFile(filled, "src/a.ts\n");
      await writeFile(empty, "\n");
      const present = await parseCli([
        "node",
        "crap4ts",
        "--files-from",
        filled,
      ]);
      expect(present.targeting.filesFromPaths).toEqual(["src/a.ts"]);
      expect(present.targeting.filesFromPresent).toBe(true);
      expect(present.targeting.filesFromEmpty).toBe(false);
      const blank = await parseCli(["node", "crap4ts", "--files-from", empty]);
      expect(blank.targeting.filesFromPaths).toEqual([]);
      expect(blank.targeting.filesFromPresent).toBe(true);
      expect(blank.targeting.filesFromEmpty).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("CrapError names itself", () => {
    expect(String(new CrapError("boom"))).toBe("CrapError: boom");
  });

  test("parses --all flag", async () => {
    const config = await parseCli(["node", "crap4ts", "--all"]);
    expect(config.showAll).toBe(true);
  });

  test("--only-crappy sets deprecated flag", async () => {
    const config = await parseCli(["node", "crap4ts", "--only-crappy"]);
    expect(config.onlyCrappyDeprecated).toBe(true);
  });

  test("--all with --only-crappy sets both flags", async () => {
    const config = await parseCli([
      "node",
      "crap4ts",
      "--all",
      "--only-crappy",
    ]);
    expect(config.showAll).toBe(true);
    expect(config.onlyCrappyDeprecated).toBe(true);
  });

  test("--init sets init to true", async () => {
    const config = await parseCli(["node", "crap4ts", "--init"]);
    expect(config.init).toBe(true);
  });

  test("no --init sets init to false", async () => {
    const config = await parseCli(["node", "crap4ts"]);
    expect(config.init).toBe(false);
  });
});
