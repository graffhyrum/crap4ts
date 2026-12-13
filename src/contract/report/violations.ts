import path from "node:path";
import type { FunctionCrap } from "../../engine/types";
import { normalizeBaselineKey } from "../paths/path-key";
import { allowedCount } from "../baseline/baseline";
import { BaselineDocument, QualityReportFile } from "../types";

export function violationsByFileKey(
  functions: FunctionCrap[],
  reportKeys: readonly string[],
): Map<string, number> {
  const keySet = new Set(reportKeys);
  const counts = new Map<string, number>();
  for (const fn of functions) {
    const key = functionFileKey(fn.filePath);
    if (!keySet.has(key)) continue;
    if (!fn.isCrappy) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const key of reportKeys) {
    if (counts.has(key)) continue;
    counts.set(key, 0);
  }
  return counts;
}

export function functionFileKey(filePath: string): string {
  const relative = path.isAbsolute(filePath)
    ? path.relative(process.cwd(), filePath)
    : filePath;
  return normalizeBaselineKey(relative.replaceAll("\\", "/"));
}

export function buildReportRows(
  reportKeys: readonly string[],
  violations: Map<string, number>,
  baseline: BaselineDocument | null,
): QualityReportFile[] {
  const rows: QualityReportFile[] = [];
  for (const key of reportKeys) {
    const count = violations.get(key) ?? 0;
    const allowed = baseline ? allowedCount(baseline, key) : 0;
    const status: "ok" | "fail" = count > allowed ? "fail" : "ok";
    rows.push(new QualityReportFile(key, count, allowed, status));
  }
  return rows;
}

export function computeUpdatedBaseline(
  baseline: BaselineDocument,
  reportKeys: readonly string[],
  violations: Map<string, number>,
  fullScan: boolean,
  discoveredKeys: Set<string>,
): BaselineDocument | null {
  const files = { ...baseline.files };
  for (const key of reportKeys) {
    const count = violations.get(key) ?? 0;
    const allowed = files[key];
    if (allowed === undefined) {
      if (count > 0) return null;
      continue;
    }
    if (count > allowed) return null;
    if (count === 0) delete files[key];
    else files[key] = count;
  }
  if (fullScan) {
    for (const key of Object.keys(files)) {
      if (!discoveredKeys.has(key)) delete files[key];
    }
  }
  return new BaselineDocument(files);
}
