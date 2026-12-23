import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { RenamePair } from "../contract/types";
import type { FileSystem } from "../detect/types";
import { Config } from "../engine/config/config";
import { FileTargeting } from "../engine/config/targeting";
import { emitOutputs } from "../engine/pipeline/pipeline-emit";
import { resolveGlobFiles } from "../engine/pipeline/pipeline-scan";
import { runPipeline } from "../engine/pipeline/pipeline";
import { FunctionCrap } from "../engine/types";
import type { SortField } from "../engine/types";

const DIRTY = `export function dirtyValue(n: number) {
  let x = 0;
  if (n > 0) x++; if (n > 1) x++; if (n > 2) x++; if (n > 3) x++;
  if (n > 4) x++; if (n > 5) x++; if (n > 6) x++;
  return x;
}
`;

const ranked = [
  new FunctionCrap("low", "src/a.ts", 1, 1, 2, 0, 10, false),
  new FunctionCrap("high", "src/a.ts", 2, 2, 8, 1, 40, true),
  new FunctionCrap("mid", "src/a.ts", 3, 3, 4, null, 20, false),
];

describe("pipeline output", () => {
  test("sorts score, complexity, and coverage independently", async () => {
    expect(await printedNames("score")).toEqual(["high", "mid", "low"]);
    expect(await printedNames("complexity")).toEqual(["high", "mid", "low"]);
    expect(await printedNames("coverage")).toEqual(["mid", "low", "high"]);
    expect(await printedNames("name")).toEqual(["high", "low", "mid"]);
  });

  test("prints a table and does not invent an html file", async () => {
    await withProject({}, async () => {
      const logs = await capture(() =>
        emitOutputs(config([["output", "table"]]), reportCtx()),
      );
      expect(logs.join("\n")).toContain("high");
      expect(await Bun.file("crap-report.html").exists()).toBe(false);
    });
  });

  test("html output defaults to crap-report.html", async () => {
    await withProject({}, async () => {
      await emitOutputs(config([["output", "html"]]), reportCtx());
      expect(await Bun.file("crap-report.html").text()).toContain("high");
    });
  });

  test("quiet hides a clean report and still prints a flagged one", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    const logs: string[] = [];
    const warns: string[] = [];
    const log = console.log;
    const warn = console.warn;
    console.log = (message?: unknown) => logs.push(String(message));
    console.warn = (message?: unknown) => warns.push(String(message));
    try {
      const ok = await runPipeline(
        quietRun(30, 100),
        fakeFs({
          [sourcePath]: "export function cleanValue() { return 1; }\n",
          [covPath]: "{}",
        }),
      );
      expect(ok).toBe(0);
      expect(logs).toEqual([]);
      expect(warns).toEqual([]);
      const flagged = await runPipeline(
        quietRun(1, 0),
        fakeFs({
          [sourcePath]: "function z() { if (x) return 1; return 2; }\n",
          [covPath]: "{}",
        }),
      );
      expect(flagged).toBe(1);
      expect(logs.length).toBeGreaterThan(0);
      expect(warns[0]).toContain("only-crappy");
    } finally {
      console.log = log;
      console.warn = warn;
    }
  });

  test("exclude drops a file that is not gitignored", async () => {
    await withProject(sources(), async () => {
      const files = await resolveGlobFiles("src/**/*.ts", "**/skip.ts", []);
      expect(files.map((file) => path.basename(file)).sort()).toEqual([
        "keep.ts",
      ]);
    });
  });

  test("gitignore drops a file that is not excluded", async () => {
    await withProject(sources(), async () => {
      const files = await resolveGlobFiles("src/**/*.ts", "**/nomatch/**", [
        new Glob("**/skip.ts"),
      ]);
      expect(files.map((file) => path.basename(file)).sort()).toEqual([
        "keep.ts",
      ]);
    });
  });

  test("update is blocked when a new file is crappy", async () => {
    const result = await updated({}, FileTargeting.flags(["src/dirty-a.ts"]));
    expect(result.code).toBe(1);
    expect(result.text).not.toContain("dirty-a");
  });

  test("full update drops baseline keys that were not discovered", async () => {
    const result = await updated(
      { "src/dirty-a.ts": 3, "src/gone.ts": 2 },
      FileTargeting.empty(),
    );
    expect(result.code).toBe(0);
    expect(result.text).toContain("src/dirty-a.ts");
    expect(result.text).not.toContain("gone.ts");
  });

  test("scoped update keeps baseline keys outside the selection", async () => {
    const result = await updated(
      { "src/dirty-a.ts": 3, "src/other.ts": 2 },
      FileTargeting.flags(["src/dirty-a.ts"]),
    );
    expect(result.code).toBe(0);
    expect(result.text).toContain("src/other.ts");
  });

  test("a rename without a baseline accepts an existing target", async () => {
    await withProject({ "src/new.ts": "export const x = 1;\n" }, async () => {
      const code = await runPipeline(
        config([
          [
            "targeting",
            new FileTargeting(
              ["src/missing.ts"],
              [],
              false,
              false,
              [],
              false,
              undefined,
              [new RenamePair("old.ts", "src/new.ts")],
            ),
          ],
        ]),
      );
      expect(code).toBe(0);
    });
  });
});

async function printedNames(sort: SortField): Promise<string[]> {
  const logs = await capture(() =>
    emitOutputs(config([["sort", sort]]), reportCtx()),
  );
  const parsed = JSON.parse(logs.join("\n")) as {
    functions: Array<{ name: string }>;
  };
  return parsed.functions.map((fn) => fn.name);
}

function reportCtx() {
  return {
    functions: ranked,
    rows: [],
    exitCode: 0 as const,
    quiet: false,
    warnings: [],
  };
}

async function capture(run: () => Promise<void>): Promise<string[]> {
  const logs: string[] = [];
  const log = console.log;
  console.log = (message?: unknown) => logs.push(String(message));
  try {
    await run();
  } finally {
    console.log = log;
  }
  return logs;
}

async function updated(
  files: Record<string, number>,
  targeting: FileTargeting,
): Promise<{ code: number; text: string }> {
  let code = 0;
  let text = "";
  await withProject(
    {
      "src/dirty-a.ts": DIRTY,
      "coverage/coverage-final.json": "{}",
      ".quality/crap4ts-baseline.json": baseline(files),
    },
    async () => {
      code = await runPipeline(
        config([
          ["updateBaseline", true],
          ["targeting", targeting],
        ]),
      );
      text = await Bun.file(".quality/crap4ts-baseline.json").text();
    },
  );
  return { code, text };
}

function quietRun(threshold: number, projectThreshold: number): Config {
  return config([
    ["coveragePath", path.resolve("cov.json")],
    ["threshold", threshold],
    ["projectThreshold", projectThreshold],
    ["onlyCrappyDeprecated", true],
    ["files", ["src/a.ts"]],
  ]);
}

function config(
  patches: ReadonlyArray<readonly [string, unknown]> = [],
): Config {
  let current = Config.assemble({
    coveragePath: path.resolve("coverage/coverage-final.json"),
    format: "istanbul",
    threshold: 30,
    projectThreshold: 0,
    output: "json",
    outputFile: undefined,
    sort: "score",
    showAll: true,
    onlyCrappyDeprecated: false,
    include: "src/**/*.ts",
    exclude: "**/node_modules/**",
    files: [],
    init: false,
    skipGitignore: true,
    quiet: true,
    reportJson: false,
    baselinePath: ".quality/crap4ts-baseline.json",
    updateBaseline: false,
    seed: false,
    targeting: FileTargeting.empty(),
  });
  for (const [key, value] of patches) current = current.patch(key, value);
  return current;
}

function fakeFs(files: Record<string, string>): FileSystem {
  return {
    exists: async (file) => Object.hasOwn(files, file),
    readText: async (file) => files[file] ?? null,
    realPath: async (file) => file,
  };
}

function sources(): Record<string, string> {
  return {
    "src/keep.ts": "export const a = 1;\n",
    "src/skip.ts": "export const b = 1;\n",
  };
}

function baseline(files: Record<string, number>): string {
  return `${JSON.stringify({ version: 1, files }, null, 2)}\n`;
}

async function withProject(
  files: Record<string, string>,
  run: () => Promise<void>,
): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "crap-out-"));
  const prev = process.cwd();
  try {
    for (const [name, text] of Object.entries(files)) {
      const dest = path.join(dir, name);
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, text);
    }
    process.chdir(dir);
    await run();
  } finally {
    process.chdir(prev);
    await rm(dir, { recursive: true, force: true });
  }
}
