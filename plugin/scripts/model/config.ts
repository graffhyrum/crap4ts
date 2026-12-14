export type GateCode =
  "ready" | "needs-bun" | "needs-token" | "needs-runner" | "wrote-config";

export class GateConfig {
  readonly #coverageCommand: string;
  readonly #crapArgs: string[];
  readonly #threshold: number;
  readonly #projectThreshold: number;
  constructor(
    coverageCommand: string,
    crapArgs: string[],
    threshold: number,
    projectThreshold: number,
  ) {
    this.#coverageCommand = coverageCommand;
    this.#crapArgs = crapArgs;
    this.#threshold = threshold;
    this.#projectThreshold = projectThreshold;
  }
  toJSON() {
    return {
      version: this.version,
      coverageCommand: this.coverageCommand,
      crapArgs: this.crapArgs,
      threshold: this.threshold,
      projectThreshold: this.projectThreshold,
    };
  }
  get version(): 1 {
    return 1;
  }
  get coverageCommand(): string {
    return this.#coverageCommand;
  }
  get crapArgs(): string[] {
    return this.#crapArgs;
  }
  get threshold(): number {
    return this.#threshold;
  }
  get projectThreshold(): number {
    return this.#projectThreshold;
  }
}

export class BootstrapResult {
  readonly #code: GateCode;
  readonly #message: string;
  readonly #reference: "github-packages.md" | null;
  constructor(
    code: GateCode,
    message: string,
    reference: "github-packages.md" | null,
  ) {
    this.#code = code;
    this.#message = message;
    this.#reference = reference;
  }
  toJSON() {
    return {
      version: this.version,
      code: this.code,
      message: this.message,
      reference: this.reference,
    };
  }
  get version(): 1 {
    return 1;
  }
  get code(): GateCode {
    return this.#code;
  }
  get message(): string {
    return this.#message;
  }
  get reference(): "github-packages.md" | null {
    return this.#reference;
  }
}

export class GateResult {
  readonly #exit: 0 | 1 | 2;
  readonly #isFlagged: boolean;
  readonly #crappyCount: number;
  readonly #crappyPercent: number;
  readonly #report: string;
  readonly #message: string;
  constructor(
    exit: 0 | 1 | 2,
    isFlagged: boolean,
    crappyCount: number,
    crappyPercent: number,
    report: string,
    message: string,
  ) {
    this.#exit = exit;
    this.#isFlagged = isFlagged;
    this.#crappyCount = crappyCount;
    this.#crappyPercent = crappyPercent;
    this.#report = report;
    this.#message = message;
  }
  toJSON() {
    return {
      version: this.version,
      exit: this.exit,
      isFlagged: this.isFlagged,
      crappyCount: this.crappyCount,
      crappyPercent: this.crappyPercent,
      report: this.report,
      message: this.message,
    };
  }
  get version(): 1 {
    return 1;
  }
  get exit(): 0 | 1 | 2 {
    return this.#exit;
  }
  get isFlagged(): boolean {
    return this.#isFlagged;
  }
  get crappyCount(): number {
    return this.#crappyCount;
  }
  get crappyPercent(): number {
    return this.#crappyPercent;
  }
  get report(): string {
    return this.#report;
  }
  get message(): string {
    return this.#message;
  }
}
