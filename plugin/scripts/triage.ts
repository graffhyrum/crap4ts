import { join } from "node:path";
import { bunExists, bunReadText } from "./bun-io";
import { classify } from "./classify";
import { type GateConfig } from "./model/config";
import { type ProjectSummary, TriageResult } from "./model/summary";
import {
  isInsideRepo,
  parseGateConfig,
  parseProjectSummary,
  scrubText,
} from "./model/parse";
export type TriageFs = {
  exists: (path: string) => boolean | Promise<boolean>;
  readText: (path: string) => string | Promise<string>;
};
if (import.meta.main)
  process.exit(await main(process.argv.slice(2), cliDeps()));
export async function main(
  argv: string[],
  deps: Parameters<typeof runTriage>[1],
): Promise<number> {
  try {
    const { result, exit, message } = await runTriage(argv, deps);
    if (message !== null) {
      console.error(scrubText(message, "triage failed"));
    }
    console.log(JSON.stringify(result));
    return exit;
  } catch (err) {
    console.error(
      scrubText(err instanceof Error ? err.message : "", "triage failed"),
    );
    console.log(
      JSON.stringify(
        new TriageResult(
          false,
          0,
          null,
          0,
          join(deps.cwd, ".crap4ts", "report.json"),
        ),
      ),
    );
    return 2;
  }
}
export async function runTriage(
  argv: string[],
  deps: {
    cwd: string;
    fs: TriageFs;
  },
): Promise<{
  result: TriageResult;
  exit: 0 | 2;
  message: string | null;
}> {
  const every = argv.includes("--every");
  const reportPath = join(deps.cwd, ".crap4ts", "report.json");
  const configPath = join(deps.cwd, ".crap4ts", "gate.json");
  const empty = (
    message: string,
  ): {
    result: TriageResult;
    exit: 2;
    message: string;
  } => ({
    result: new TriageResult(false, 0, null, 0, reportPath),
    exit: 2,
    message,
  });
  if (!(await deps.fs.exists(reportPath))) {
    return empty("report is missing");
  }
  if (!(await deps.fs.exists(configPath))) {
    return empty("gate config is missing");
  }
  let summary: ProjectSummary | null;
  try {
    summary = parseProjectSummary(
      JSON.parse(await deps.fs.readText(reportPath)),
    );
  } catch {
    return empty("report is invalid");
  }
  if (summary === null) return empty("report is invalid");
  let config: GateConfig | null;
  try {
    config = parseGateConfig(JSON.parse(await deps.fs.readText(configPath)));
  } catch {
    return empty("gate config is invalid");
  }
  if (config === null) return empty("gate config is invalid");
  if (summary.isFlagged !== summary.crappyPercent > config.projectThreshold) {
    return empty("report is invalid");
  }
  const classified = classify(summary, config.threshold, every);
  const actions = classified.actions.filter((action) =>
    isInsideRepo(action.filePath, deps.cwd),
  );
  const action = actions[0] ?? null;
  const remaining = Math.max(0, actions.length - 1);
  return {
    result: new TriageResult(
      classified.isFlagged,
      classified.crappyPercent,
      action,
      remaining,
      reportPath,
    ),
    exit: 0,
    message: null,
  };
}
export async function depPackageJson(
  deps: Parameters<typeof runTriage>[1],
): Promise<string> {
  return deps.fs.readText(join(deps.cwd, "package.json"));
}
export function cliDeps(): Parameters<typeof runTriage>[1] {
  return {
    cwd: process.cwd(),
    fs: { exists: bunExists, readText: bunReadText },
  };
}
