import path from "node:path";
import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { RenamePair } from "../../contract/types";
import { FileTargeting } from "../../engine/config/targeting";
import { emitOutputs } from "../../engine/pipeline/pipeline-emit";
import { resolveGlobFiles } from "../../engine/pipeline/pipeline-scan";
import { runPipeline } from "../../engine/pipeline/pipeline";
import { FunctionCrap } from "../../engine/types";
import type { SortField } from "../../engine/types";
import {
  DIRTY_SOURCE,
  baselineFileContent,
  captureStdout,
  makeMemoryFs,
  pipelineConfig,
  withTempProject,
} from "./fixtures";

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
    await withTempProject(
      {},
      async () => {
        const logs = await captureStdout(async () =>
          emitOutputs(outputConfig([["output", "table"]]), reportCtx()),
        );
        expect(logs.join("\n")).toContain("high");
        expect(await Bun.file("crap-report.html").exists()).toBe(false);
      },
      "crap-out-",
    );
  });

  test("html output defaults to crap-report.html", async () => {
    await withTempProject(
      {},
      async () => {
        await emitOutputs(outputConfig([["output", "html"]]), reportCtx());
        expect(await Bun.file("crap-report.html").text()).toContain("high");
      },
      "crap-out-",
    );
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
        makeMemoryFs({
          [sourcePath]: "export function cleanValue() { return 1; }\n",
          [covPath]: "{}",
        }),
      );
      expect(ok).toBe(0);
      expect(logs).toEqual([]);
      expect(warns).toEqual([]);
      const flagged = await runPipeline(
        quietRun(1, 0),
        makeMemoryFs({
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
    await withTempProject(
      sources(),
      async () => {
        const files = await resolveGlobFiles("src/**/*.ts", "**/skip.ts", []);
        expect(files.map((file) => path.basename(file)).sort()).toEqual([
          "keep.ts",
        ]);
      },
      "crap-out-",
    );
  });

  test("gitignore drops a file that is not excluded", async () => {
    await withTempProject(
      sources(),
      async () => {
        const files = await resolveGlobFiles("src/**/*.ts", "**/nomatch/**", [
          new Glob("**/skip.ts"),
        ]);
        expect(files.map((file) => path.basename(file)).sort()).toEqual([
          "keep.ts",
        ]);
      },
      "crap-out-",
    );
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
    await withTempProject(
      { "src/new.ts": "export const x = 1;\n" },
      async () => {
        const code = await runPipeline(
          outputConfig([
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
      },
      "crap-out-",
    );
  });
});

async function printedNames(sort: SortField): Promise<string[]> {
  const logs = await captureStdout(async () =>
    emitOutputs(outputConfig([["sort", sort]]), reportCtx()),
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

async function updated(
  files: Record<string, number>,
  targeting: FileTargeting,
): Promise<{ code: number; text: string }> {
  let code = 0;
  let text = "";
  await withTempProject(
    {
      "src/dirty-a.ts": DIRTY_SOURCE,
      "coverage/coverage-final.json": "{}",
      ".quality/crap4ts-baseline.json": baselineFileContent(files),
    },
    async () => {
      code = await runPipeline(
        outputConfig([
          ["updateBaseline", true],
          ["targeting", targeting],
        ]),
      );
      text = await Bun.file(".quality/crap4ts-baseline.json").text();
    },
    "crap-out-",
  );
  return { code, text };
}

function quietRun(threshold: number, projectThreshold: number) {
  return pipelineConfig(
    [
      ["coveragePath", path.resolve("cov.json")],
      ["threshold", threshold],
      ["projectThreshold", projectThreshold],
      ["onlyCrappyDeprecated", true],
      ["files", ["src/a.ts"]],
    ],
    "disk-output",
  );
}

function outputConfig(patches: ReadonlyArray<readonly [string, unknown]> = []) {
  return pipelineConfig(patches, "disk-output");
}

function sources(): Record<string, string> {
  return {
    "src/keep.ts": "export const a = 1;\n",
    "src/skip.ts": "export const b = 1;\n",
  };
}
