import { describe, expect, test } from "bun:test";
import { buildQualityReport } from "../report/quality";
import { QualityReportFile } from "../types";

describe("quality-report", () => {
  test("builds sorted report rows", () => {
    const report = buildQualityReport(
      [
        new QualityReportFile("src/b.ts", 1, 0, "fail"),
        new QualityReportFile("src/a.ts", 0, 0, "ok"),
      ],
      1,
    );
    expect(report.tool).toBe("crap4ts");
    expect(report.exitCode).toBe(1);
    expect(report.files.map((f) => f.path)).toEqual(["src/a.ts", "src/b.ts"]);
    expect(report.totals.files).toBe(2);
    expect(report.totals.violations).toBe(1);
    expect(report.totals.failed).toBe(1);
    expect(report.ok).toBe(false);
    expect(JSON.parse(JSON.stringify(report.totals))).toEqual({
      files: 2,
      violations: 1,
      failed: 1,
    });
  });
});
