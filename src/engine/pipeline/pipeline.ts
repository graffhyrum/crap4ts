import path from "path";
import { Glob } from "bun";
import {
  applyRenamesInMemory,
  buildSeedBaseline,
  readBaselineFile,
} from "../../contract/baseline/baseline";
import {
  assertBaselineAbsent,
  assertBaselinePresent,
  writeBaselineIfChanged,
} from "../../contract/baseline/check";
import { absolutePathForKey, comparePath } from "../../contract/paths/path-key";
import {
  buildScopedKeys,
  resolveSelectionMode,
} from "../../contract/report/selection";
import type { SelectionMode } from "../../contract/report/selection";
import {
  buildReportRows,
  computeUpdatedBaseline,
  functionFileKey,
  violationsByFileKey,
} from "../../contract/report/violations";
import type { BaselineDocument } from "../../contract/types";
import type { Config } from "../config/config";
import type {
  FileCoverage,
  FunctionCrap,
  FunctionInfo,
  ProjectSummary,
  SortField,
} from "../types";
import { CrapError } from "../types";
import {
  buildQualityReport,
  printQualityReport,
} from "../../contract/report/quality";
import { emitOutputs } from "./pipeline-emit";
import {
  analyzeAllFiles,
  readAndParseCoverage,
  resolveGlobFiles,
} from "./pipeline-scan";
import { summarize } from "../../score/crap/score";
import { analyzeComplexity } from "../../score/complexity/analyze";
import { parseCoverage } from "../../coverage/resolve";
import { matchFunctions } from "../../score/mapping/match";
import { bunFileSystem } from "../../detect/fs";
import type { FileSystem } from "../../detect/types";
import { isGitignored, loadGitignoreGlobs } from "../gitignore";

export type AnalysisPlan = {
  mode: SelectionMode;
  scopedKeys: string[];
  sourcePaths: string[];
  reportKeys: string[];
};

export async function runPipeline(
  config: Config,
  fs: FileSystem = bunFileSystem,
): Promise<0 | 1 | 2> {
  const plan = await buildAnalysisPlan(config, fs);
  if (plan.mode === "scoped" && plan.reportKeys.length === 0) {
    return finishWithNoFiles(config, plan, new Map(), fs);
  }
  if (plan.sourcePaths.length === 0) {
    console.error("No source files found.");
    return 2;
  }
  const quiet = config.quiet === true;
  const warnings: string[] = [];
  const warn = (msg: string) => warnings.push(msg);
  try {
    if (config.onlyCrappyDeprecated) {
      warn(
        "--only-crappy is deprecated (now the default). Use --all to show all functions.",
      );
    }
    const functions = await analyzeAllFiles(plan.sourcePaths, fs);
    const coverage = await readAndParseCoverage(config, fs);
    const allMatched = matchFunctions(
      functions,
      coverage,
      config.threshold,
      warn,
    );
    const inScope = filterFunctionsToReportKeys(allMatched, plan.reportKeys);
    const violations = violationsByFileKey(allMatched, plan.reportKeys);
    const baselineState = await loadBaselineState(config, plan);
    if (config.seed) {
      return await runSeed(config, plan, violations, warnings);
    }
    const rows = buildReportRows(
      plan.reportKeys,
      violations,
      baselineState.effective,
    );
    let exitCode = resolveExitCode(
      config,
      rows,
      baselineState.effective,
      inScope,
    );
    if (config.updateBaseline) {
      const updated = await runUpdateBaseline(
        config,
        plan,
        violations,
        baselineState,
      );
      if (updated === "blocked") exitCode = 1;
      else await writeBaselineIfChanged(config.baselinePath, updated);
    }
    await emitOutputs(config, {
      functions: inScope,
      rows,
      exitCode,
      quiet,
      warnings,
    });
    return exitCode;
  } catch (error) {
    for (const message of warnings) console.warn(message);
    throw error;
  }
}

async function buildAnalysisPlan(
  config: Config,
  fs: FileSystem,
): Promise<AnalysisPlan> {
  const gitignoreGlobs = config.skipGitignore
    ? []
    : await loadGitignoreGlobs(".", fs);
  const mode = resolveSelectionMode(
    config.targeting.filesFlags,
    config.targeting.filesFromPresent,
    config.targeting.filesFromEmpty,
    config.targeting.legacyPresent,
  );
  if (mode === "scoped") {
    const literal = [
      ...config.targeting.filesFlags,
      ...config.targeting.filesFromPaths,
    ];
    const scopedKeys = await buildScopedKeys(
      literal,
      config.targeting.legacyFiles,
      gitignoreGlobs,
      config.skipGitignore,
      fs,
    );
    const sourcePaths = scopedKeys.map((key) => absolutePathForKey(key));
    return { mode, scopedKeys, sourcePaths, reportKeys: scopedKeys };
  }
  const sourcePaths = await resolveGlobFiles(
    config.include,
    config.exclude,
    gitignoreGlobs,
  );
  const reportKeys = sourcePaths
    .map((p) => functionFileKey(p))
    .sort(comparePath);
  return { mode, scopedKeys: [], sourcePaths, reportKeys };
}

function filterFunctionsToReportKeys(
  functions: FunctionCrap[],
  reportKeys: readonly string[],
): FunctionCrap[] {
  const keys = new Set(reportKeys);
  return functions.filter((fn) => keys.has(functionFileKey(fn.filePath)));
}

async function finishWithNoFiles(
  config: Config,
  plan: AnalysisPlan,
  violations: Map<string, number>,
  fs: FileSystem,
): Promise<0 | 1 | 2> {
  const baselineState = await loadBaselineState(config, plan);
  const rows = buildReportRows(
    plan.reportKeys,
    violations,
    baselineState.effective,
  );
  const exitCode = resolveExitCode(config, rows, baselineState.effective, []);
  if (config.reportJson) {
    const report = buildQualityReport(rows, exitCode);
    printQualityReport(report);
    return exitCode;
  }
  return exitCode;
}

function resolveExitCode(
  config: Config,
  rows: ReturnType<typeof buildReportRows>,
  baseline: BaselineDocument | null,
  inScope: FunctionCrap[],
): 0 | 1 {
  if (baseline) {
    return rows.some((r) => r.status === "fail") ? 1 : 0;
  }
  const summary = summarize(inScope, config.projectThreshold);
  return summary.isFlagged ? 1 : 0;
}

type BaselineState = {
  onDisk: BaselineDocument | null;
  effective: BaselineDocument | null;
};

async function loadBaselineState(
  config: Config,
  plan: AnalysisPlan,
): Promise<BaselineState> {
  const onDisk = await readBaselineFile(config.baselinePath);
  if (config.updateBaseline) assertBaselinePresent(onDisk);
  if (config.targeting.renamePairs.length === 0) {
    return { onDisk, effective: onDisk };
  }
  if (!onDisk) {
    for (const pair of config.targeting.renamePairs) {
      if (await Bun.file(pair.to).exists()) continue;
      throw new CrapError(`rename map: to path does not exist: ${pair.to}`);
    }
    return { onDisk, effective: null };
  }
  return {
    onDisk,
    effective: await applyRenamesInMemory(onDisk, config.targeting.renamePairs),
  };
}

async function runSeed(
  config: Config,
  plan: AnalysisPlan,
  violations: Map<string, number>,
  warnings: string[],
): Promise<0 | 1 | 2> {
  if (plan.mode !== "full") {
    throw new CrapError("--seed requires a full scan with no file list");
  }
  await assertBaselineAbsent(config.baselinePath);
  const doc = buildSeedBaseline(violations);
  await writeBaselineIfChanged(config.baselinePath, doc);
  for (const message of warnings) console.warn(message);
  if (config.reportJson) {
    const rows = buildReportRows(plan.reportKeys, violations, null);
    const report = buildQualityReport(rows, 0);
    printQualityReport(report);
  }
  return 0;
}

async function runUpdateBaseline(
  config: Config,
  plan: AnalysisPlan,
  violations: Map<string, number>,
  baselineState: BaselineState,
): Promise<BaselineDocument | "blocked"> {
  const base = baselineState.onDisk as BaselineDocument;
  let effective = base;
  if (config.targeting.renamePairs.length !== 0) {
    effective = await applyRenamesInMemory(
      effective,
      config.targeting.renamePairs,
    );
  }
  const discovered = new Set(plan.reportKeys);
  const updated = computeUpdatedBaseline(
    effective,
    plan.reportKeys,
    violations,
    plan.mode === "full",
    discovered,
  );
  if (!updated) return "blocked";
  return updated;
}
