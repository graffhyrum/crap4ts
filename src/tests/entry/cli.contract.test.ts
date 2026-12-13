import { describe, expect, test } from "bun:test";
import { parseCli } from "../../cli/cli";
import { CrapError } from "../../engine/types";

describe("file-list CLI validation", () => {
  test("rejects unknown report format", async () => {
    await expect(
      parseCli(["node", "crap4ts", "--report", "table"]),
    ).rejects.toThrow(CrapError);
  });

  test("rejects report json with legacy json output", async () => {
    await expect(
      parseCli(["node", "crap4ts", "--report", "json", "-o", "json"]),
    ).rejects.toThrow(CrapError);
  });

  test("rejects each contract flag alone with --init", async () => {
    const cases = [
      ["--files", "a.ts"],
      ["--files-from", "list.txt"],
      ["--renames-from", "map.txt"],
      ["--report", "json"],
      ["--baseline", "base.json"],
      ["--update-baseline"],
      ["--seed"],
    ];
    for (const args of cases) {
      await expect(
        parseCli(["node", "crap4ts", "--init", ...args]),
      ).rejects.toThrow("file-list flags cannot be used with --init");
    }
  });

  test("rejects stdin on both file and rename maps", async () => {
    await expect(
      parseCli(["node", "crap4ts", "--files-from", "-", "--renames-from", "-"]),
    ).rejects.toThrow(CrapError);
  });

  test("rejects seed with each file list source alone", async () => {
    await expect(
      parseCli(["node", "crap4ts", "--seed", "--files", "a.ts"]),
    ).rejects.toThrow("--seed requires a full scan");
    await expect(
      parseCli(["node", "crap4ts", "--seed", "--files-from", "list.txt"]),
    ).rejects.toThrow("--seed requires a full scan");
    await expect(
      parseCli(["node", "crap4ts", "--seed", "a.ts"]),
    ).rejects.toThrow("--seed requires a full scan");
  });

  test("rejects seed combined with update-baseline", async () => {
    await expect(
      parseCli(["node", "crap4ts", "--seed", "--update-baseline"]),
    ).rejects.toThrow(CrapError);
  });

  test("parses repeatable --files flags", async () => {
    const config = await parseCli([
      "node",
      "crap4ts",
      "--files",
      "src/a.ts",
      "--files",
      "src/b.ts",
    ]);
    expect(config.targeting.filesFlags).toEqual(["src/a.ts", "src/b.ts"]);
  });
});
