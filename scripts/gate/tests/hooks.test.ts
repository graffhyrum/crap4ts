import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";
import {
  METRICS_PATH,
  appendMetric,
  bunVet,
  fullHookMain,
  isFullHook,
  runFullHook,
} from "../hooks";

test("appendMetric writes one JSON object per line", async () => {
  expect(METRICS_PATH).toBe(".vet-metrics.jsonl");
  const dir = await mkdtemp(join(tmpdir(), "crap4ts-metrics-"));
  const path = join(dir, "metrics.jsonl");
  const first = {
    timestamp: "2026-01-01T00:00:00.000Z",
    hook: "pre-commit" as const,
    durationMs: 4,
    fileCount: 1,
    exitCode: 0,
    failedStep: null,
  };
  const second = {
    timestamp: "2026-01-01T00:00:01.000Z",
    hook: "pre-push" as const,
    durationMs: 9,
    exitCode: 0,
  };
  try {
    await appendMetric(first, path);
    expect(await Bun.file(path).text()).toBe(`${JSON.stringify(first)}\n`);
    await Bun.write(path, "abc");
    await appendMetric(second, path);
    expect(await Bun.file(path).text()).toBe(
      `abc\n${JSON.stringify(second)}\n`,
    );
    await Bun.write(path, "");
    await appendMetric(first, path);
    expect((await Bun.file(path).text()).startsWith("{")).toBe(true);
    await Bun.write(path, `${JSON.stringify(first)}\n`);
    await appendMetric(second, path);
    const lines = (await Bun.file(path).text()).trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1] ?? "")).toEqual(second);
    expect(JSON.parse(lines[1] ?? "")).not.toHaveProperty("fileCount");
    expect(JSON.parse(lines[1] ?? "")).not.toHaveProperty("failedStep");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("full hooks record vet and reject other names", async () => {
  const records: {
    timestamp: string;
    hook: string;
    durationMs: number;
    exitCode: number;
  }[] = [];
  const seen: string[][] = [];
  const spawn = (argv: readonly string[]) => {
    seen.push([...argv]);
    return Promise.resolve(argv[0] === "bun" ? 0 : 5);
  };
  expect(
    await fullHookMain(
      ["pre-push"],
      spawn,
      async (entry) => {
        records.push(entry);
      },
      clock([2_000, 2_050]),
    ),
  ).toBe(0);
  expect(seen).toEqual([["bun", "run", "vet"]]);
  expect(records).toEqual([
    {
      timestamp: new Date(2_050).toISOString(),
      hook: "pre-push",
      durationMs: 50,
      exitCode: 0,
    },
  ]);
  const merge: {
    timestamp: string;
    hook: string;
    durationMs: number;
    exitCode: number;
  }[] = [];
  expect(
    await runFullHook(
      "pre-merge-commit",
      async () => 7,
      async (entry) => {
        merge.push(entry);
      },
      clock([8, 11]),
    ),
  ).toBe(7);
  expect(merge[0]).toEqual({
    timestamp: new Date(11).toISOString(),
    hook: "pre-merge-commit",
    durationMs: 3,
    exitCode: 7,
  });
  const stderr = await capture(async () => {
    expect(
      await fullHookMain(
        ["pre-commit"],
        async () => 0,
        async () => {
          throw new Error("should not record");
        },
      ),
    ).toBe(2);
    expect(await fullHookMain([])).toBe(2);
  });
  expect(stderr).toBe(
    "full-hook: expected pre-push or pre-merge-commit\n".repeat(2),
  );
  expect(isFullHook("pre-push")).toBe(true);
  expect(isFullHook("pre-merge-commit")).toBe(true);
  expect(isFullHook("pre-commit")).toBe(false);
  expect(isFullHook(undefined)).toBe(false);
});

test("bunVet returns the child exit code", async () => {
  expect(await bunVet(["bun", "-e", "process.exit(0)"])).toBe(0);
  expect(await bunVet(["bun", "-e", "process.exit(3)"])).toBe(3);
});

function clock(times: readonly number[]): () => number {
  let index = 0;
  return () => {
    const value = times[index];
    index += 1;
    if (value === undefined) throw new Error("clock exhausted");
    return value;
  };
}

async function capture(run: () => Promise<void>): Promise<string> {
  const chunks: string[] = [];
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((chunk: string | Uint8Array) => {
    chunks.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  try {
    await run();
  } finally {
    process.stderr.write = write;
  }
  return chunks.join("");
}
