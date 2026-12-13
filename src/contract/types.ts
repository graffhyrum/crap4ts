export const QUALITY_REPORT_SCHEMA = "ts-quality/quality-report/v1" as const;
export const BASELINE_VERSION = 1 as const;

export class QualityReportFile {
  readonly #path: string;
  readonly #violations: number;
  readonly #baseline: number;
  readonly #status: "ok" | "fail";

  constructor(
    path: string,
    violations: number,
    baseline: number,
    status: "ok" | "fail",
  ) {
    this.#path = path;
    this.#violations = violations;
    this.#baseline = baseline;
    this.#status = status;
  }

  toJSON(): {
    path: string;
    violations: number;
    baseline: number;
    status: "ok" | "fail";
  } {
    return {
      path: this.path,
      violations: this.violations,
      baseline: this.baseline,
      status: this.status,
    };
  }

  get path(): string {
    return this.#path;
  }

  get violations(): number {
    return this.#violations;
  }

  get baseline(): number {
    return this.#baseline;
  }

  get status(): "ok" | "fail" {
    return this.#status;
  }
}

export class ReportTotals {
  readonly #files: number;
  readonly #violations: number;
  readonly #failed: number;

  constructor(files: number, violations: number, failed: number) {
    this.#files = files;
    this.#violations = violations;
    this.#failed = failed;
  }

  toJSON(): { files: number; violations: number; failed: number } {
    return {
      files: this.files,
      violations: this.violations,
      failed: this.failed,
    };
  }

  get files(): number {
    return this.#files;
  }

  get violations(): number {
    return this.#violations;
  }

  get failed(): number {
    return this.#failed;
  }
}

export class QualityReport {
  readonly #exitCode: number;
  readonly #files: QualityReportFile[];

  constructor(exitCode: number, files: QualityReportFile[]) {
    this.#exitCode = exitCode;
    this.#files = files;
  }

  toJSON(): {
    schema: typeof QUALITY_REPORT_SCHEMA;
    tool: "crap4ts";
    exitCode: number;
    ok: boolean;
    files: QualityReportFile[];
    totals: ReportTotals;
  } {
    return {
      schema: this.schema,
      tool: this.tool,
      exitCode: this.exitCode,
      ok: this.ok,
      files: this.files,
      totals: this.totals,
    };
  }

  get schema(): typeof QUALITY_REPORT_SCHEMA {
    return QUALITY_REPORT_SCHEMA;
  }

  get tool(): "crap4ts" {
    return "crap4ts";
  }

  get exitCode(): number {
    return this.#exitCode;
  }

  get ok(): boolean {
    return this.#exitCode === 0;
  }

  get files(): QualityReportFile[] {
    return this.#files;
  }

  get totals(): ReportTotals {
    return new ReportTotals(
      this.#files.length,
      this.#files.reduce((sum, row) => sum + row.violations, 0),
      this.#files.filter((row) => row.status === "fail").length,
    );
  }
}

export class BaselineDocument {
  readonly #files: Record<string, number>;

  constructor(files: Record<string, number>) {
    this.#files = files;
  }

  toJSON(): {
    version: typeof BASELINE_VERSION;
    files: Record<string, number>;
  } {
    return { version: this.version, files: this.files };
  }

  get version(): typeof BASELINE_VERSION {
    return BASELINE_VERSION;
  }

  get files(): Record<string, number> {
    return this.#files;
  }
}

export class RenamePair {
  readonly #from: string;
  readonly #to: string;

  constructor(from: string, to: string) {
    this.#from = from;
    this.#to = to;
  }

  get from(): string {
    return this.#from;
  }

  get to(): string {
    return this.#to;
  }
}
