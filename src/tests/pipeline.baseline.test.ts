import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "bun:test";
import { runPipeline } from "../engine/pipeline/pipeline";
import { Config } from "../engine/config/config";
import { FileTargeting } from "../engine/config/targeting";
import { RenamePair } from "../contract/types";
import { CrapError } from "../engine/types";

const DIRTY = `export function dirtyValue(n: number) {
  let x = 0;
  if (n > 0) x++; if (n > 1) x++; if (n > 2) x++; if (n > 3) x++;
  if (n > 4) x++; if (n > 5) x++; if (n > 6) x++;
  return x;
}
`;

describe("runPipeline baseline update", () => {
  test("reports JSON for an empty scoped list", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-empty-"));
    const prev = process.cwd();
    const logs: string[] = [];
    const log = console.log;
    console.log = (m?: unknown) => logs.push(String(m));
    try {
      process.chdir(dir);
      const code = await runPipeline(
        pipelineConfig([
          ["reportJson", true],
          ["targeting", FileTargeting.flags(["src/missing.ts"])],
        ]),
      );
      expect(code).toBe(0);
      expect(logs[0]).toContain('"files":[]');
    } finally {
      console.log = log;
      process.chdir(prev);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("seeds baseline on a full scan", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-seed-"));
    const prev = process.cwd();
    try {
      await seedProjectTree(dir, { "src/dirty-a.ts": 0 });
      process.chdir(dir);
      const logs: string[] = [];
      const log = console.log;
      console.log = (message?: unknown) => {
        logs.push(String(message));
      };
      let code = 0;
      try {
        code = await runPipeline(
          pipelineConfig([
            ["seed", true],
            ["reportJson", true],
            ["targeting", FileTargeting.empty()],
          ]),
        );
      } finally {
        console.log = log;
      }
      expect(code).toBe(0);
      expect(logs.join("\n")).toContain('"exitCode":0');
      const baseline = await Bun.file(".quality/crap4ts-baseline.json").text();
      expect(baseline).toContain("src/dirty-a.ts");
    } finally {
      process.chdir(prev);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("full scan with no discoverable sources exits 2", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-nosrc-"));
    const prev = process.cwd();
    const errors: string[] = [];
    const err = console.error;
    console.error = (m?: unknown) => errors.push(String(m));
    try {
      await mkdir(path.join(dir, "coverage"), { recursive: true });
      await writeFile(path.join(dir, "coverage/coverage-final.json"), "{}");
      process.chdir(dir);
      const code = await runPipeline(
        pipelineConfig([["include", "nope/**/*.ts"]]),
      );
      expect(code).toBe(2);
      expect(errors.join("\n")).toContain("No source files found");
    } finally {
      console.error = err;
      process.chdir(prev);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("shrinks baseline for a selected file", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-pipe-baseline-"));
    const prev = process.cwd();
    try {
      await mkdir(path.join(dir, "src"), { recursive: true });
      await mkdir(path.join(dir, ".quality"), { recursive: true });
      await mkdir(path.join(dir, "coverage"), { recursive: true });
      await writeFile(path.join(dir, "src/dirty-a.ts"), DIRTY);
      await writeFile(
        path.join(dir, ".quality/crap4ts-baseline.json"),
        `${JSON.stringify({ version: 1, files: { "src/dirty-a.ts": 3 } }, null, 2)}\n`,
      );
      const statementMap: Record<string, unknown> = {};
      const s: Record<string, number> = {};
      for (let i = 0; i < 12; i++) {
        statementMap[String(i)] = {
          start: { line: i + 1, column: 0 },
          end: { line: i + 1, column: 1 },
        };
        s[String(i)] = 0;
      }
      await writeFile(
        path.join(dir, "coverage/coverage-final.json"),
        JSON.stringify({
          "src/dirty-a.ts": { path: "src/dirty-a.ts", statementMap, s },
        }),
      );
      process.chdir(dir);
      const code = await runPipeline(
        pipelineConfig([
          ["updateBaseline", true],
          ["targeting", FileTargeting.flags(["src/dirty-a.ts"])],
        ]),
      );
      expect(code).toBe(0);
      const baseline = await Bun.file(".quality/crap4ts-baseline.json").text();
      expect(baseline).toMatch(/"src\/dirty-a\.ts": 1/);
    } finally {
      process.chdir(prev);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("carries a baseline key across a rename while updating", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-rename-"));
    const prev = process.cwd();
    try {
      await mkdir(path.join(dir, "src"), { recursive: true });
      await mkdir(path.join(dir, ".quality"), { recursive: true });
      await mkdir(path.join(dir, "coverage"), { recursive: true });
      await writeFile(path.join(dir, "src/dirty-a.ts"), DIRTY);
      await writeFile(path.join(dir, "src/renamed.ts"), DIRTY);
      await writeFile(
        path.join(dir, ".quality/crap4ts-baseline.json"),
        `${JSON.stringify({ version: 1, files: { "src/dirty-a.ts": 3 } }, null, 2)}\n`,
      );
      const statementMap: Record<string, unknown> = {};
      const s: Record<string, number> = {};
      for (let i = 0; i < 12; i++) {
        statementMap[String(i)] = {
          start: { line: i + 1, column: 0 },
          end: { line: i + 1, column: 1 },
        };
        s[String(i)] = 0;
      }
      await writeFile(
        path.join(dir, "coverage/coverage-final.json"),
        JSON.stringify({
          "src/dirty-a.ts": { path: "src/dirty-a.ts", statementMap, s },
          "src/renamed.ts": { path: "src/renamed.ts", statementMap, s },
        }),
      );
      process.chdir(dir);
      const code = await runPipeline(
        pipelineConfig([
          ["updateBaseline", true],
          [
            "targeting",
            new FileTargeting(
              ["src/renamed.ts"],
              [],
              false,
              false,
              [],
              false,
              undefined,
              [new RenamePair("src/dirty-a.ts", "src/renamed.ts")],
            ),
          ],
        ]),
      );
      expect(code).toBe(0);
      const baseline = await Bun.file(".quality/crap4ts-baseline.json").text();
      expect(baseline).toContain("src/renamed.ts");
    } finally {
      process.chdir(prev);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("a rename with no baseline rejects a missing destination", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-rename-missing-"));
    const prev = process.cwd();
    try {
      process.chdir(dir);
      await expect(
        runPipeline(
          pipelineConfig([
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
                [new RenamePair("src/old.ts", "src/nope.ts")],
              ),
            ],
          ]),
        ),
      ).rejects.toThrow(CrapError);
    } finally {
      process.chdir(prev);
      await rm(dir, { recursive: true, force: true });
    }
  });
});

async function seedProjectTree(
  dir: string,
  hits: Record<string, number>,
): Promise<void> {
  await mkdir(path.join(dir, "src"), { recursive: true });
  await mkdir(path.join(dir, "coverage"), { recursive: true });
  await writeFile(path.join(dir, "src/dirty-a.ts"), DIRTY);
  const statementMap: Record<string, unknown> = {};
  const s: Record<string, number> = {};
  for (let i = 0; i < 12; i++) {
    statementMap[String(i)] = {
      start: { line: i + 1, column: 0 },
      end: { line: i + 1, column: 1 },
    };
    s[String(i)] = 0;
  }
  const cov: Record<string, unknown> = {};
  for (const [file, ratio] of Object.entries(hits)) {
    cov[file] = {
      path: file,
      statementMap,
      s: { ...s, "0": ratio > 0 ? 1 : 0 },
    };
  }
  await writeFile(
    path.join(dir, "coverage/coverage-final.json"),
    JSON.stringify(cov),
  );
}

function pipelineConfig(
  patches: ReadonlyArray<readonly [string, unknown]> = [],
): Config {
  let current = Config.assemble({
    coveragePath: path.resolve("coverage/coverage-final.json"),
    format: "istanbul",
    threshold: 30,
    projectThreshold: 0,
    output: "table",
    outputFile: undefined,
    sort: "score",
    showAll: true,
    onlyCrappyDeprecated: false,
    include: "**/*.{ts,tsx,js,jsx}",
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
