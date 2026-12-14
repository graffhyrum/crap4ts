import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "bun:test";
import { runCli } from "../..";

describe("CLI process exit", () => {
  test("unknown option exits 2", async () => {
    const proc = Bun.spawn([process.execPath, "src/index.ts", "--nope"], {
      stdout: "pipe",
      stderr: "pipe",
      stdin: "ignore",
    });
    const stderr = await new Response(proc.stderr).text();
    expect(await proc.exited).toBe(2);
    expect(stderr).toContain("Unknown option '--nope'");
    expect(stderr).not.toContain("ERR_PARSE_ARGS_UNKNOWN_OPTION");
  });

  test("missing option value exits 2", async () => {
    const proc = Bun.spawn([process.execPath, "src/index.ts", "-c"], {
      stdout: "pipe",
      stderr: "pipe",
      stdin: "ignore",
    });
    const stderr = await new Response(proc.stderr).text();
    expect(await proc.exited).toBe(2);
    expect(stderr).toContain("argument missing");
  });
});

describe("runCli", () => {
  test("unknown option returns 2", async () => {
    const stderr = await captureError(async () => {
      expect(await runCli(["bun", "crap4ts", "--nope"])).toBe(2);
    });
    expect(stderr).toContain("Unknown option '--nope'");
  });

  test("invalid explicit path returns 2", async () => {
    const stderr = await captureError(async () => {
      expect(
        await runCli([
          "bun",
          "crap4ts",
          "--files",
          "../outside.ts",
          "-c",
          "cov.json",
        ]),
      ).toBe(2);
    });
    expect(stderr).toContain("invalid path");
  });

  test("--init with no runner returns 1", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-init-"));
    const previous = process.cwd();
    try {
      await writeFile(path.join(dir, "package.json"), "{}\n");
      process.chdir(dir);
      const stderr = await captureError(async () => {
        expect(await runCli(["bun", "crap4ts", "--init"])).toBe(1);
      });
      expect(stderr).toContain("No supported test runner detected.");
    } finally {
      process.chdir(previous);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("a missing coverage file returns 2", async () => {
    const stderr = await captureError(async () => {
      expect(
        await runCli(["bun", "crap4ts", "-c", "coverage/does-not-exist.json"]),
      ).toBe(2);
    });
    expect(stderr).toContain("Coverage file not found");
  });
});

async function captureError(body: () => Promise<void>): Promise<string> {
  const lines: string[] = [];
  const error = console.error;
  console.error = (message?: unknown) => {
    lines.push(String(message));
  };
  try {
    await body();
  } finally {
    console.error = error;
  }
  return lines.join("\n");
}
