import { existsSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test } from "bun:test";
import { partialStageMessage, partialStagePaths } from "../hooks";
import {
  bunGateSpawn,
  errorText,
  fileScopedSteps,
  main,
  sourcePaths,
} from "../pre-commit";
import { stepArgv, stepLabel, type GateSpawn, type Step } from "../run";
import type { PreCommitMetric } from "../hooks";

const SOURCE_EXT = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
];
const FORMAT_EXT = [...SOURCE_EXT, ".json", ".md", ".css", ".html"];

test("file-scoped gates check every format and source suffix", () => {
  const sources = SOURCE_EXT.map((ext) => `src/a${ext}`);
  const formatted = FORMAT_EXT.map((ext) => `src/a${ext}`);
  expect(sourcePaths([...formatted, "notes.txt", "a.b/readme"])).toEqual(
    sources,
  );
  const gated = fileScopedSteps(formatted, "/tmp/files.txt");
  expect(gated.map((step) => stepLabel(step))).toEqual([
    "fmt",
    "oxlint",
    "stepdown-rule",
    "rule-validator",
  ]);
  expect(stepArgv(stepAt(gated, 0)).slice(5)).toEqual(formatted);
  expect(stepArgv(stepAt(gated, 0)).slice(0, 5)).toEqual([
    "bun",
    "fmt",
    "--no-script",
    "--check",
    "--",
  ]);
  expect(stepArgv(stepAt(gated, 1))).toEqual([
    "oxlint",
    "--type-aware",
    ...sources,
  ]);
  expect(stepArgv(stepAt(gated, 2))).toEqual([
    "stepdown-rule",
    "analyze",
    "--files-from",
    "/tmp/files.txt",
  ]);
  expect(stepArgv(stepAt(gated, 3))).toEqual([
    "rule-validator",
    "--files-from",
    "/tmp/files.txt",
  ]);
  const renamed = fileScopedSteps(
    ["src/b.ts"],
    "/tmp/files.txt",
    "/tmp/renames.txt",
  );
  expect(stepArgv(stepAt(renamed, 2))).toEqual([
    "stepdown-rule",
    "analyze",
    "--files-from",
    "/tmp/files.txt",
    "--renames-from",
    "/tmp/renames.txt",
  ]);
  expect(stepArgv(stepAt(renamed, 3))).toContain("/tmp/renames.txt");
  expect(
    fileScopedSteps(["README.md"], "/tmp/files.txt").map(stepLabel),
  ).toEqual(["fmt"]);
  expect(fileScopedSteps(["pic.png"], "/tmp/files.txt")).toEqual([]);
});

test("partial staging names only paths that are staged and dirty", () => {
  expect(partialStagePaths("")).toEqual([]);
  expect(partialStagePaths("\n")).toEqual([]);
  expect(partialStagePaths("M  src/a.ts")).toEqual([]);
  expect(partialStagePaths(" M src/a.ts")).toEqual([]);
  expect(partialStagePaths("?? src/a.ts")).toEqual([]);
  expect(partialStagePaths("!! src/a.ts")).toEqual([]);
  expect(partialStagePaths("M! src/a.ts")).toEqual([]);
  expect(partialStagePaths("MM")).toEqual([]);
  expect(partialStagePaths("MMsrc/a.ts")).toEqual([]);
  expect(partialStagePaths("MM  -> ")).toEqual([]);
  expect(partialStagePaths("R  old.ts -> src/b.ts")).toEqual([]);
  expect(partialStagePaths("MM x")).toEqual(["x"]);
  expect(partialStagePaths("MM src/a.ts")).toEqual(["src/a.ts"]);
  expect(partialStagePaths("AM src/b.ts")).toEqual(["src/b.ts"]);
  expect(partialStagePaths("CM src/d.ts")).toEqual(["src/d.ts"]);
  expect(partialStagePaths("MM src/a.ts\r\n")).toEqual(["src/a.ts"]);
  expect(partialStagePaths("MM  src/a.ts")).toEqual(["src/a.ts"]);
  expect(partialStagePaths("RM old.ts -> src/b.ts")).toEqual(["src/b.ts"]);
  expect(partialStagePaths("MM old -> mid -> new.ts")).toEqual(["new.ts"]);
  expect(partialStagePaths('MM "src/a b.ts"')).toEqual(["src/a b.ts"]);
  expect(partialStagePaths('MM "src/a\\"b.ts"')).toEqual(['src/a"b.ts']);
  expect(partialStagePaths('MM "true"')).toEqual(["true"]);
  expect(partialStagePaths('MM "foo\\"')).toEqual(['"foo\\"']);
  expect(partialStagePaths('MM "abc" ')).toEqual(['"abc" ']);
  expect(
    partialStagePaths("MM src/a.ts\n?? other\n M work.ts\nMM src/c.ts"),
  ).toEqual(["src/a.ts", "src/c.ts"]);
  expect(partialStageMessage(["src/a.ts"])).toBe(
    [
      "pre-commit: src/a.ts is staged and also has unstaged edits",
      "pre-commit: stage the rest of those edits or restore the working tree before committing",
    ].join("\n"),
  );
});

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
  const stderr = await capture(async () => {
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
  const statusErr = await capture(async () => {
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
  const quiet = await capture(async () => {
    expect(
      await main(scripted([{ code: 4 }]), async () => {}, clock([0, 1])),
    ).toBe(4);
  });
  expect(quiet).toBe("");
  const selector = await capture(async () => {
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
  const stderr = await capture(async () => {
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
  const schema = await capture(async () => {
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

test("pre-commit checks staged sources and deletes the file lists", async () => {
  let filesPath = "";
  let renamesPath = "";
  let filesBody = "";
  let renamesBody = "";
  const seen: string[][] = [];
  const spawn = scripted(
    [
      { out: "" },
      {
        out: selection(
          ["README.md", "src/cli.ts"],
          [
            { from: "src/old.ts", to: "src/cli.ts" },
            { from: "src/a.ts", to: "src/b.ts" },
          ],
        ),
      },
      { code: 0 },
      { code: 0 },
      { code: 0 },
      { code: 0 },
    ],
    seen,
    (argv) => {
      const filesAt = argv.indexOf("--files-from");
      if (filesAt === -1) return;
      filesPath = argv[filesAt + 1] ?? "";
      filesBody = readFileSync(filesPath, "utf8");
      const renamesAt = argv.indexOf("--renames-from");
      renamesPath = argv[renamesAt + 1] ?? "";
      renamesBody = readFileSync(renamesPath, "utf8");
    },
  );
  const records: PreCommitMetric[] = [];
  expect(
    await main(
      spawn,
      async (entry) => {
        records.push(entry);
      },
      clock([10, 25]),
    ),
  ).toBe(0);
  expect(filesBody).toBe("src/cli.ts\n");
  expect(renamesBody).toBe("src/old.ts\tsrc/cli.ts\nsrc/a.ts\tsrc/b.ts\n");
  expect(existsSync(filesPath)).toBe(false);
  expect(existsSync(dirname(filesPath))).toBe(false);
  expect(existsSync(renamesPath)).toBe(false);
  expect(records[0]).toEqual(recorded(25, 10, 2, 0, null));
  expect(seen.map(commandName)).toEqual([
    "git",
    "file-selector",
    "fmt",
    "oxlint",
    "stepdown-rule",
    "rule-validator",
  ]);
});

test("pre-commit stops at the first failing file-scoped gate", async () => {
  const fmtSeen: string[][] = [];
  let fmtList = "";
  expect(
    await main(
      scripted(
        [{ out: "" }, { out: selection(["src/cli.ts"]) }, { code: 1 }],
        fmtSeen,
        (argv) => {
          if (argv[1] !== "fmt") return;
          fmtList = argv.at(-1) ?? "";
        },
      ),
      async () => {},
      clock([0, 1]),
    ),
  ).toBe(1);
  expect(fmtSeen.map(commandName)).toEqual(["git", "file-selector", "fmt"]);
  expect(fmtList).toBe("src/cli.ts");
  expect(
    await failingStep(
      [
        { out: "" },
        { out: selection(["src/cli.ts"]) },
        { code: 0 },
        { code: 6 },
      ],
      6,
    ),
  ).toEqual(recorded(1, 0, 1, 6, "oxlint"));
  expect(
    await failingStep(
      [
        { out: "" },
        { out: selection(["README.md", "src/cli.ts"]) },
        { code: 0 },
        { code: 0 },
        { code: 0 },
        { code: 8 },
      ],
      8,
    ),
  ).toEqual(recorded(1, 0, 2, 8, "rule-validator"));
  const markdown: string[][] = [];
  expect(
    await main(
      scripted(
        [
          { out: "" },
          { out: selection(["README.md", "pic.png"]) },
          { code: 0 },
        ],
        markdown,
      ),
      async () => {},
      clock([0, 1]),
    ),
  ).toBe(0);
  expect(markdown.map(commandName)).toEqual(["git", "file-selector", "fmt"]);
  const binary: string[][] = [];
  const records: PreCommitMetric[] = [];
  expect(
    await main(
      scripted([{ out: "" }, { out: selection(["pic.png"]) }], binary),
      async (entry) => {
        records.push(entry);
      },
      clock([0, 1]),
    ),
  ).toBe(0);
  expect(binary).toHaveLength(2);
  expect(records[0]).toEqual(recorded(1, 0, 1, 0, null));
});

test("pre-commit omits renames when nothing was renamed", async () => {
  const seen: string[][] = [];
  expect(
    await main(
      scripted(
        [
          { out: "" },
          { out: selection(["src/cli.ts"]) },
          { code: 0 },
          { code: 0 },
          { code: 0 },
          { code: 0 },
        ],
        seen,
      ),
      async () => {},
      clock([0, 1]),
    ),
  ).toBe(0);
  const stepdown = seen.find((argv) => commandName(argv) === "stepdown-rule");
  expect(stepdown?.includes("--renames-from")).toBe(false);
});

test("captured status output keeps a one-character stream", async () => {
  const stdout = await captureOut(async () => {
    expect(
      await main(
        scripted([{ code: 7, out: "x", err: "" }]),
        async () => {},
        clock([0, 1]),
      ),
    ).toBe(7);
  });
  expect(stdout).toBe("x");
  const stderr = await capture(async () => {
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
  const stdout = await captureOut(async () => {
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
  const stdout = await captureOut(async () => {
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

test("error text uses the message or the value", () => {
  expect(errorText(new Error("broken"))).toBe("broken");
  expect(errorText("broken")).toBe("broken");
  expect(errorText(2)).toBe("2");
});

test("bun gate spawn runs git", async () => {
  const child = bunGateSpawn(["git", "rev-parse", "--is-inside-work-tree"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  expect(await child.exited).toBe(0);
});

async function failingStep(
  outputs: readonly { out?: string; code?: number }[],
  expected: number,
): Promise<PreCommitMetric | undefined> {
  const records: PreCommitMetric[] = [];
  expect(
    await main(
      scripted(outputs),
      async (entry) => {
        records.push(entry);
      },
      clock([0, 1]),
    ),
  ).toBe(expected);
  return records[0];
}

function stepAt(steps: readonly Step[], index: number): Step {
  const step = steps[index];
  if (step === undefined)
    throw new Error(`missing gate step at index ${index}`);
  return step;
}

function recorded(
  finished: number,
  started: number,
  fileCount: number,
  exitCode: number,
  failedStep: string | null,
) {
  return {
    timestamp: new Date(finished).toISOString(),
    hook: "pre-commit" as const,
    durationMs: finished - started,
    fileCount,
    exitCode,
    failedStep,
  };
}

function selection(
  files: readonly string[],
  renames: readonly { from: string; to: string }[] = [],
): string {
  return `${JSON.stringify({
    schema: "ts-quality/file-selector/v1",
    files,
    renames,
    deletes: [],
  })}\n`;
}

function scripted(
  outputs: readonly { out?: string; err?: string; code?: number }[],
  seen: string[][] = [],
  inspect: (argv: readonly string[]) => void = () => {},
): GateSpawn {
  let index = 0;
  return (argv) => {
    seen.push([...argv]);
    inspect(argv);
    const next = outputs[index] ?? {};
    index += 1;
    return {
      stdout: new Response(next.out ?? "").body,
      stderr: new Response(next.err ?? "").body,
      exited: Promise.resolve(next.code ?? 0),
    };
  };
}

function commandName(argv: readonly string[]): string {
  const head = argv[0] ?? "";
  if (head === "bun") return argv[1] ?? "bun";
  return head.split("/").at(-1) ?? head;
}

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
  return captureStream(process.stderr, run);
}

async function captureOut(run: () => Promise<void>): Promise<string> {
  return captureStream(process.stdout, run);
}

async function captureStream(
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
