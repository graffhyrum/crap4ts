import { rmSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import path from "path";
import { runPipeline } from "../../engine/pipeline/pipeline";
import { CrapError } from "../../engine/types";
import type { SortField } from "../../engine/types";
import { FileTargeting } from "../../engine/config/targeting";
import {
  captureStdout,
  captureWarn,
  makeMemoryFs,
  pipelineConfig,
} from "./fixtures";

describe("runPipeline filesystem", () => {
  test("memory fs resolves paths unchanged", async () => {
    const fs = makeMemoryFs({});
    expect(await fs.exists("/missing")).toBe(false);
    expect(await fs.readText("/missing")).toBeNull();
    expect(await fs.realPath("/any")).toBe("/any");
  });

  test("reads explicit sources and coverage from the injected filesystem", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    const logs = await captureStdout(async () => {
      const code = await runPipeline(
        pipelineConfig([], "injected-fs"),
        makeMemoryFs({
          [sourcePath]: "function fromFake() { return 1; }\n",
          [covPath]: "{}",
        }),
      );
      expect(code).toBe(0);
    });
    expect(logs.join("\n")).toContain("fromFake");
  });

  test("missing coverage throws CrapError", async () => {
    const sourcePath = path.resolve("src/a.ts");
    await expect(
      runPipeline(
        pipelineConfig([], "injected-fs"),
        makeMemoryFs({ [sourcePath]: "function fromFake() { return 1; }\n" }),
      ),
    ).rejects.toThrow(CrapError);
  });

  test("a missing source read throws CrapError", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    await expect(
      runPipeline(pipelineConfig([], "injected-fs"), {
        exists: async () => true,
        readText: async (file) => (file === covPath ? "{}" : null),
        realPath: async (file) => file,
      }),
    ).rejects.toThrow(`Source file not found: ${sourcePath}`);
  });

  test("a missing coverage read throws CrapError", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    await expect(
      runPipeline(pipelineConfig([], "injected-fs"), {
        exists: async () => true,
        readText: async (file) =>
          file === sourcePath ? "function fromFake() { return 1; }\n" : null,
        realPath: async (file) => file,
      }),
    ).rejects.toThrow(`Coverage file not found: ${covPath}`);
  });

  test("seed with a file list is rejected", async () => {
    const sourcePath = path.resolve("src/config.ts");
    const covPath = path.resolve("cov.json");
    await expect(
      runPipeline(
        pipelineConfig(
          [
            ["seed", true],
            ["targeting", FileTargeting.flags(["src/config.ts"])],
          ],
          "injected-fs",
        ),
        makeMemoryFs({
          [sourcePath]: "export const n = 1;\n",
          [covPath]: "{}",
        }),
      ),
    ).rejects.toThrow("--seed requires a full scan");
  });

  test("report json is emitted for a scanned project", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    const logs = await captureStdout(async () => {
      const code = await runPipeline(
        pipelineConfig([["reportJson", true]], "injected-fs"),
        makeMemoryFs({
          [sourcePath]: "function fromFake() { return 1; }\n",
          [covPath]: "{}",
        }),
      );
      expect(code).toBe(0);
    });
    expect(logs[0]).toContain('"schema":"ts-quality/quality-report/v1"');
  });

  test("a missing scoped path yields exit 0 with no analyzed files", async () => {
    const code = await runPipeline(
      pipelineConfig([["files", ["src/pipeline.ts"]]], "injected-fs"),
      makeMemoryFs({}),
    );
    expect(code).toBe(0);
  });

  test("--only-crappy prints the deprecation warning", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    const fs = makeMemoryFs({
      [sourcePath]: "function fromFake() { return 1; }\n",
      [covPath]: "{}",
    });
    let code = 0;
    const warnings = await captureWarn(async () => {
      code = await runPipeline(
        pipelineConfig(
          [
            ["onlyCrappyDeprecated", true],
            ["output", "json"],
          ],
          "injected-fs",
        ),
        fs,
      );
    });
    expect(code).toBe(0);
    expect(warnings[0]).toBe(
      "--only-crappy is deprecated (now the default). Use --all to show all functions.",
    );
  });

  test("an empty file list scans the include glob", async () => {
    const sourcePath = path.resolve("src/detect/fs.ts");
    const covPath = path.resolve("cov.json");
    const code = await runPipeline(
      pipelineConfig(
        [
          ["files", []],
          ["include", "src/detect/fs.ts"],
          ["exclude", "**/does-not-match/**"],
          ["output", "table"],
          ["showAll", true],
        ],
        "injected-fs",
      ),
      makeMemoryFs({
        [sourcePath]: "export function covered() { return 1; }\n",
        [covPath]: "{}",
      }),
    );
    expect(code).toBe(0);
  });

  test("sort name, complexity, and coverage change the json order", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    const source =
      "function zzz() { if (x) return 1; return 2; }\nfunction aaa() { return 1; }\n";
    const names = async (sort: SortField) => {
      const logs = await captureStdout(async () => {
        await runPipeline(
          pipelineConfig(
            [
              ["sort", sort],
              ["output", "json"],
              ["showAll", true],
            ],
            "injected-fs",
          ),
          makeMemoryFs({ [sourcePath]: source, [covPath]: "{}" }),
        );
      });
      const parsed = JSON.parse(logs.join("\n")) as {
        functions: Array<{ name: string }>;
      };
      return parsed.functions.map((fn) => fn.name);
    };
    expect(await names("name")).toEqual(["aaa", "zzz"]);
    expect(await names("complexity")).toEqual(["zzz", "aaa"]);
    expect(await names("coverage")).toEqual(["zzz", "aaa"]);
    expect(await names("score")).toEqual(["zzz", "aaa"]);
  });

  test("default view lists only crappy functions", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    const source =
      "function zzz() { if (x) return 1; return 2; }\nfunction aaa() { return 1; }\n";
    const logs = await captureStdout(async () => {
      await runPipeline(
        pipelineConfig(
          [
            ["output", "json"],
            ["showAll", false],
            ["threshold", 1],
          ],
          "injected-fs",
        ),
        makeMemoryFs({ [sourcePath]: source, [covPath]: "{}" }),
      );
    });
    const parsed = JSON.parse(logs.join("\n")) as {
      functions: Array<{ isCrappy: boolean }>;
    };
    expect(parsed.functions.length).toBeGreaterThan(0);
    expect(parsed.functions.every((f) => f.isCrappy)).toBe(true);
  });

  test("html output is written to the requested file", async () => {
    const sourcePath = path.resolve("src/a.ts");
    const covPath = path.resolve("cov.json");
    const dest = path.resolve("crap-report-test.html");
    try {
      const code = await runPipeline(
        pipelineConfig(
          [
            ["output", "html"],
            ["outputFile", dest],
            ["showAll", true],
          ],
          "injected-fs",
        ),
        makeMemoryFs({
          [sourcePath]: "function fromFake() { return 1; }\n",
          [covPath]: "{}",
        }),
      );
      expect(code).toBe(0);
      const html = await Bun.file(dest).text();
      expect(html).toContain("<html");
      expect(html).toContain("fromFake");
    } finally {
      rmSync(dest, { force: true });
    }
  });
});
