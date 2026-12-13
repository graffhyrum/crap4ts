import type { Config } from "../config/config";
import type { FunctionCrap, ProjectSummary, SortField } from "../types";
import { summarize } from "../../score/crap/score";
import { renderTable } from "../../score/report/table";
import { renderJson } from "../../score/report/json";
import { renderHtml } from "../../score/report/html";
import {
  buildQualityReport,
  printQualityReport,
} from "../../contract/report/quality";
import { buildReportRows } from "../../contract/report/violations";

export async function emitOutputs(
  config: Config,
  ctx: {
    functions: FunctionCrap[];
    rows: ReturnType<typeof buildReportRows>;
    exitCode: 0 | 1 | 2;
    quiet: boolean;
    warnings: string[];
  },
): Promise<void> {
  const { functions, rows, exitCode, quiet, warnings } = ctx;
  const flagged = exitCode !== 0;
  if (!quiet || flagged) {
    for (const message of warnings) console.warn(message);
  }
  if (config.reportJson) {
    const report = buildQualityReport(rows, exitCode);
    printQualityReport(report);
    return;
  }
  const sorted = sortFunctions(functions, config.sort);
  const summary = summarize(sorted, config.projectThreshold);
  const displayed = config.showAll ? sorted : sorted.filter((f) => f.isCrappy);
  const legacySummary = summary.forReport(displayed, flagged);
  const output = renderOutput(legacySummary, config);
  await writeOutput(output, config, { quiet, flagged });
}

function sortFunctions(
  functions: FunctionCrap[],
  sort: SortField,
): FunctionCrap[] {
  const sorted = [...functions];
  sorted.sort(comparator(sort));
  return sorted;
}

function comparator(
  sort: SortField,
): (a: FunctionCrap, b: FunctionCrap) => number {
  switch (sort) {
    case "score":
      return (a, b) => b.crapScore - a.crapScore;
    case "name":
      return (a, b) => a.name.localeCompare(b.name);
    case "complexity":
      return (a, b) => b.complexity - a.complexity;
    case "coverage":
      return (a, b) => (a.coverage ?? -1) - (b.coverage ?? -1);
  }
}

function renderOutput(summary: ProjectSummary, config: Config): string {
  switch (config.output) {
    case "table":
      return renderTable(summary);
    case "json":
      return renderJson(summary);
    case "html":
      return renderHtml(summary);
  }
}

async function writeOutput(
  output: string,
  config: Config,
  options: { quiet: boolean; flagged: boolean },
): Promise<void> {
  const dest = config.outputFile ?? defaultOutputFile(config);
  const printConsole = !(options.quiet && !options.flagged);
  if (dest) {
    await Bun.write(dest, output);
    if (printConsole) console.log(`Report written to ${dest}`);
  } else if (printConsole) {
    console.log(output);
  }
}

function defaultOutputFile(config: Config): string | undefined {
  if (config.output === "html") return "crap-report.html";
}
