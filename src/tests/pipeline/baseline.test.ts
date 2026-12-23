import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "bun:test";
import { runPipeline } from "../../engine/pipeline/pipeline";
import { FileTargeting } from "../../engine/config/targeting";
import { RenamePair } from "../../contract/types";
import { CrapError } from "../../engine/types";
import {
  DIRTY_SOURCE,
  captureStdout,
  pipelineConfig,
  seedDirtyProjectTree,
  stubIstanbulCoverage,
  writeIstanbulCoverageJson,
} from "./fixtures";

describe("runPipeline baseline update", () => {
  test("reports JSON for an empty scoped list", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-empty-"));
    const prev = process.cwd();
    try {
      process.chdir(dir);
      const logs = await captureStdout(async () => {
        const code = await runPipeline(
          pipelineConfig([
            ["reportJson", true],
            ["targeting", FileTargeting.flags(["src/missing.ts"])],
          ]),
        );
        expect(code).toBe(0);
      });
      expect(logs[0]).toContain('"files":[]');
    } finally {
      process.chdir(prev);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("seeds baseline on a full scan", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "crap-seed-"));
    const prev = process.cwd();
    try {
      await seedDirtyProjectTree(dir, { "src/dirty-a.ts": 0 });
      process.chdir(dir);
      const logs = await captureStdout(async () => {
        const code = await runPipeline(
          pipelineConfig([
            ["seed", true],
            ["reportJson", true],
            ["targeting", FileTargeting.empty()],
          ]),
        );
        expect(code).toBe(0);
      });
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
      await writeFile(path.join(dir, "src/dirty-a.ts"), DIRTY_SOURCE);
      await writeFile(
        path.join(dir, ".quality/crap4ts-baseline.json"),
        `${JSON.stringify({ version: 1, files: { "src/dirty-a.ts": 3 } }, null, 2)}\n`,
      );
      await writeIstanbulCoverageJson(dir, { "src/dirty-a.ts": 0 });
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
      await writeFile(path.join(dir, "src/dirty-a.ts"), DIRTY_SOURCE);
      await writeFile(path.join(dir, "src/renamed.ts"), DIRTY_SOURCE);
      await writeFile(
        path.join(dir, ".quality/crap4ts-baseline.json"),
        `${JSON.stringify({ version: 1, files: { "src/dirty-a.ts": 3 } }, null, 2)}\n`,
      );
      await mkdir(path.join(dir, "coverage"), { recursive: true });
      await writeFile(
        path.join(dir, "coverage/coverage-final.json"),
        JSON.stringify(
          stubIstanbulCoverage({
            "src/dirty-a.ts": 0,
            "src/renamed.ts": 0,
          }),
        ),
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
