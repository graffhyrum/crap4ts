import { comparePath } from "../paths/path-key";
import { QualityReport, type QualityReportFile } from "../types";

export function buildQualityReport(
  rows: QualityReportFile[],
  exitCode: number,
): QualityReport {
  return new QualityReport(
    exitCode,
    [...rows].sort((a, b) => comparePath(a.path, b.path)),
  );
}

export function printQualityReport(report: QualityReport): void {
  console.log(JSON.stringify(report));
}
