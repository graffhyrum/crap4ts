import { dirname } from "node:path";
import { expect, test } from "bun:test";
import type { PreCommitMetric } from "../../hooks";
import { main } from "../../pre-commit";
import { clock } from "../fixtures";
import {
  commandName,
  failingStep,
  recorded,
  scripted,
  selection,
} from "./fixtures";

test("pre-commit checks staged sources and deletes the file lists", async () => {
  let filesPath = "";
  let renamesPath = "";
  let filesBody = "";
  let renamesBody = "";
  let listReads = Promise.resolve();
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
      const renamesAt = argv.indexOf("--renames-from");
      renamesPath = argv[renamesAt + 1] ?? "";
      listReads = Promise.all([
        Bun.file(filesPath).text(),
        Bun.file(renamesPath).text(),
      ]).then(([files, renames]) => {
        filesBody = files;
        renamesBody = renames;
      });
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
  await listReads;
  expect(filesBody).toBe("src/cli.ts\n");
  expect(renamesBody).toBe("src/old.ts\tsrc/cli.ts\nsrc/a.ts\tsrc/b.ts\n");
  expect(await Bun.file(filesPath).exists()).toBe(false);
  expect(await Bun.file(dirname(filesPath)).exists()).toBe(false);
  expect(await Bun.file(renamesPath).exists()).toBe(false);
  expect(records[0]).toEqual(recorded(25, 10, 2, 0, null));
  expect(seen.map(commandName)).toEqual([
    "git",
    "file-selector",
    "fmt",
    "oxlint",
    "stepdown-rule",
    "lint",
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
