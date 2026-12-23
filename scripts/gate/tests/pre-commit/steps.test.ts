import { expect, test } from "bun:test";
import { partialStageMessage, partialStagePaths } from "../../hooks";
import { RULE_VALIDATOR_OXLINTRC } from "../../lint";
import {
  bunGateSpawn,
  errorText,
  fileScopedSteps,
  sourcePaths,
} from "../../pre-commit";
import { gitWorkTreeAvailable } from "../fixtures";
import { stepAt, stepArgv, stepLabel } from "./fixtures";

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
    "bun",
    "lint",
    "--no-script",
    "--config",
    RULE_VALIDATOR_OXLINTRC,
    "--quiet",
    ...sources,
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
  expect(stepArgv(stepAt(renamed, 3))[0]).toBe("bun");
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

test("error text uses the message or the value", () => {
  expect(errorText(new Error("broken"))).toBe("broken");
  expect(errorText("broken")).toBe("broken");
  expect(errorText(2)).toBe("2");
});

test("bunGateSpawn returns a child process handle", async () => {
  const child = bunGateSpawn([process.execPath, "-e", "process.exit(0)"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  expect(await child.exited).toBe(0);
});

test("bun gate spawn runs git", async () => {
  if (!(await gitWorkTreeAvailable())) return;
  const child = bunGateSpawn(["git", "rev-parse", "--is-inside-work-tree"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  expect(await child.exited).toBe(0);
});
