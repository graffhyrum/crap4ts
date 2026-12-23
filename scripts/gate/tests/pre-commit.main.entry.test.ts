import { expect, test } from "bun:test";
import type { PreCommitMetric } from "../hooks";
import { partialStageMessage } from "../hooks";
import { main } from "../pre-commit";
import { captureStderr, captureStdout, clock } from "./gate-test.fixtures";
import { recorded, scripted, selection } from "./pre-commit.fixtures";

test("pre-commit exits 0 when nothing is staged", async () => {
  const seen: string[][] = [];
  const records: PreCommitMetric[] = [];
  const code = await main(
    scripted([{ out: "" }, { out: selection([]) }], seen),
    async (entry) => {
      records.push(entry);
    },
    clock([1_000, 1_400]),
  );
  expect(code).toBe(0);
  expect(seen[0]).toEqual(["git", "status", "--porcelain=v1"]);
  expect(seen[1]?.[0]?.endsWith("/node_modules/.bin/file-selector")).toBe(true);
  expect(seen[1]?.slice(1)).toEqual(["--staged", "--format", "json"]);
  expect(seen).toHaveLength(2);
  expect(records).toEqual([
    {
      timestamp: new Date(1_400).toISOString(),
      hook: "pre-commit",
      durationMs: 400,
      fileCount: 0,
      exitCode: 0,
      failedStep: null,
    },
  ]);
  const blank = await main(
    scripted([{ out: "M  src/a.ts\n" }, { out: " \n" }], []),
    async () => {},
    clock([0, 1]),
  );
  expect(blank).toBe(0);
});

test("pre-commit refuses a partially staged file before selecting", async () => {
  const seen: string[][] = [];
  const records: PreCommitMetric[] = [];
  const stderr = await captureStderr(async () => {
    const code = await main(
      scripted([{ out: "MM src/a.ts\nAM src/b.ts\n" }], seen),
      async (entry) => {
        records.push(entry);
      },
      clock([5, 15]),
    );
    expect(code).toBe(1);
  });
  expect(stderr).toBe(`${partialStageMessage(["src/a.ts", "src/b.ts"])}\n`);
  expect(seen).toHaveLength(1);
  expect(records[0]).toEqual(recorded(15, 5, 2, 1, "partial-stage"));
});

test("pre-commit reports status and selector failures", async () => {
  const statusErr = await captureStderr(async () => {
    const records: PreCommitMetric[] = [];
    const code = await main(
      scripted([{ code: 4, out: "out\n", err: "err\n" }]),
      async (entry) => {
        records.push(entry);
      },
      clock([0, 1]),
    );
    expect(code).toBe(4);
    expect(records[0]).toEqual(recorded(1, 0, 0, 4, "status"));
  });
  expect(statusErr).toBe("err\n");
  const quiet = await captureStderr(async () => {
    expect(
      await main(scripted([{ code: 4 }]), async () => {}, clock([0, 1])),
    ).toBe(4);
  });
  expect(quiet).toBe("");
  const selector = await captureStderr(async () => {
    const records: PreCommitMetric[] = [];
    const seen: string[][] = [];
    const code = await main(
      scripted(
        [{ out: "" }, { code: 3, out: "ignored\n", err: "drift\n" }],
        seen,
      ),
      async (entry) => {
        records.push(entry);
      },
      clock([0, 1]),
    );
    expect(code).toBe(3);
    expect(seen).toHaveLength(2);
    expect(records[0]).toEqual(recorded(1, 0, 0, 3, "file-selector"));
  });
  expect(selector).toBe("drift\n");
});

test("pre-commit rejects a selection that is not the schema", async () => {
  let message = "";
  try {
    JSON.parse("{");
  } catch (error) {
    message = error instanceof Error ? error.message : "";
  }
  const stderr = await captureStderr(async () => {
    const records: PreCommitMetric[] = [];
    expect(
      await main(
        scripted([{ out: "" }, { out: "{" }]),
        async (entry) => {
          records.push(entry);
        },
        clock([0, 1]),
      ),
    ).toBe(2);
    expect(records[0]).toEqual(recorded(1, 0, 0, 2, "file-selector"));
  });
  expect(stderr).toBe(`pre-commit: ${message}\n`);
  const schema = await captureStderr(async () => {
    expect(
      await main(
        scripted([{ out: "" }, { out: '{"files":[]}' }]),
        async () => {},
        clock([0, 1]),
      ),
    ).toBe(2);
  });
  expect(schema.startsWith("pre-commit: ")).toBe(true);
});

test("captured status output keeps a one-character stream", async () => {
  const stdout = await captureStdout(async () => {
    expect(
      await main(
        scripted([{ code: 7, out: "x", err: "" }]),
        async () => {},
        clock([0, 1]),
      ),
    ).toBe(7);
  });
  expect(stdout).toBe("x");
  const stderr = await captureStderr(async () => {
    expect(
      await main(
        scripted([{ code: 7, out: "", err: "y" }]),
        async () => {},
        clock([0, 1]),
      ),
    ).toBe(7);
  });
  expect(stderr).toBe("y");
});

test("selector stdout is shown when the selector fails", async () => {
  const stdout = await captureStdout(async () => {
    expect(
      await main(
        scripted([{ out: "" }, { code: 2, out: "nope\n" }]),
        async () => {},
        clock([0, 1]),
      ),
    ).toBe(2);
  });
  expect(stdout).toBe("nope\n");
});

test("status stdout is shown when git status fails", async () => {
  const stdout = await captureStdout(async () => {
    expect(
      await main(
        scripted([{ code: 7, out: "status-out\n" }]),
        async () => {},
        clock([0, 1]),
      ),
    ).toBe(7);
  });
  expect(stdout).toBe("status-out\n");
});
