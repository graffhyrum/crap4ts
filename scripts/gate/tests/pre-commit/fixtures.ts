import { expect } from "bun:test";
import type { PreCommitMetric } from "../../hooks";
import { main } from "../../pre-commit";
import type { GateSpawn, Step } from "../../run";
import { stepArgv, stepLabel } from "../../run";
import { clock } from "../fixtures";

export function stepAt(steps: readonly Step[], index: number): Step {
  const step = steps[index];
  if (step === undefined)
    throw new Error(`missing gate step at index ${index}`);
  return step;
}

export function recorded(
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

export function selection(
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

export function commandName(argv: readonly string[]): string {
  const head = argv[0] ?? "";
  if (head === "bun") return argv[1] ?? "bun";
  return head.split("/").at(-1) ?? head;
}

export async function failingStep(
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

export function scripted(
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

export { stepArgv, stepLabel };
