export type ActionKind = "fix-join" | "split" | "test";
export type ActionReference = "join.md" | "split.md" | "test.md";

export class TriageAction {
  readonly #kind: ActionKind;
  readonly #filePath: string;
  readonly #startLine: number;
  readonly #endLine: number;
  readonly #name: string;
  readonly #complexity: number;
  readonly #crapScore: number;
  readonly #coverage: number | null;
  readonly #reference: ActionReference;
  constructor(
    kind: ActionKind,
    filePath: string,
    startLine: number,
    endLine: number,
    name: string,
    complexity: number,
    crapScore: number,
    coverage: number | null,
    reference: ActionReference,
  ) {
    this.#kind = kind;
    this.#filePath = filePath;
    this.#startLine = startLine;
    this.#endLine = endLine;
    this.#name = name;
    this.#complexity = complexity;
    this.#crapScore = crapScore;
    this.#coverage = coverage;
    this.#reference = reference;
  }
  toJSON() {
    return {
      kind: this.kind,
      filePath: this.filePath,
      startLine: this.startLine,
      endLine: this.endLine,
      name: this.name,
      complexity: this.complexity,
      crapScore: this.crapScore,
      coverage: this.coverage,
      reference: this.reference,
    };
  }
  get kind(): ActionKind {
    return this.#kind;
  }
  get filePath(): string {
    return this.#filePath;
  }
  get startLine(): number {
    return this.#startLine;
  }
  get endLine(): number {
    return this.#endLine;
  }
  get name(): string {
    return this.#name;
  }
  get complexity(): number {
    return this.#complexity;
  }
  get crapScore(): number {
    return this.#crapScore;
  }
  get coverage(): number | null {
    return this.#coverage;
  }
  get reference(): ActionReference {
    return this.#reference;
  }
}

export class TriageResult {
  readonly #isFlagged: boolean;
  readonly #crappyPercent: number;
  readonly #action: TriageAction | null;
  readonly #remaining: number;
  readonly #report: string;
  constructor(
    isFlagged: boolean,
    crappyPercent: number,
    action: TriageAction | null,
    remaining: number,
    report: string,
  ) {
    this.#isFlagged = isFlagged;
    this.#crappyPercent = crappyPercent;
    this.#action = action;
    this.#remaining = remaining;
    this.#report = report;
  }
  toJSON() {
    return {
      version: this.version,
      isFlagged: this.isFlagged,
      crappyPercent: this.crappyPercent,
      action: this.action,
      remaining: this.remaining,
      report: this.report,
    };
  }
  get version(): 1 {
    return 1;
  }
  get isFlagged(): boolean {
    return this.#isFlagged;
  }
  get crappyPercent(): number {
    return this.#crappyPercent;
  }
  get action(): TriageAction | null {
    return this.#action;
  }
  get remaining(): number {
    return this.#remaining;
  }
  get report(): string {
    return this.#report;
  }
}

export class FunctionSummary {
  readonly #name: string;
  readonly #filePath: string;
  readonly #startLine: number;
  readonly #endLine: number;
  readonly #complexity: number;
  readonly #coverage: number | null;
  readonly #crapScore: number;
  readonly #isCrappy: boolean;
  constructor(
    name: string,
    filePath: string,
    startLine: number,
    endLine: number,
    complexity: number,
    coverage: number | null,
    crapScore: number,
    isCrappy: boolean,
  ) {
    this.#name = name;
    this.#filePath = filePath;
    this.#startLine = startLine;
    this.#endLine = endLine;
    this.#complexity = complexity;
    this.#coverage = coverage;
    this.#crapScore = crapScore;
    this.#isCrappy = isCrappy;
  }
  toJSON() {
    return {
      name: this.name,
      filePath: this.filePath,
      startLine: this.startLine,
      endLine: this.endLine,
      complexity: this.complexity,
      coverage: this.coverage,
      crapScore: this.crapScore,
      isCrappy: this.isCrappy,
    };
  }
  get name(): string {
    return this.#name;
  }
  get filePath(): string {
    return this.#filePath;
  }
  get startLine(): number {
    return this.#startLine;
  }
  get endLine(): number {
    return this.#endLine;
  }
  get complexity(): number {
    return this.#complexity;
  }
  get coverage(): number | null {
    return this.#coverage;
  }
  get crapScore(): number {
    return this.#crapScore;
  }
  get isCrappy(): boolean {
    return this.#isCrappy;
  }
}

export class ProjectSummary {
  readonly #functions: FunctionSummary[];
  readonly #totalFunctions: number;
  readonly #crappyCount: number;
  readonly #crappyPercent: number;
  readonly #isFlagged: boolean;
  constructor(
    functions: FunctionSummary[],
    totalFunctions: number,
    crappyCount: number,
    crappyPercent: number,
    isFlagged: boolean,
  ) {
    this.#functions = functions;
    this.#totalFunctions = totalFunctions;
    this.#crappyCount = crappyCount;
    this.#crappyPercent = crappyPercent;
    this.#isFlagged = isFlagged;
  }
  toJSON() {
    return {
      functions: this.functions,
      totalFunctions: this.totalFunctions,
      crappyCount: this.crappyCount,
      crappyPercent: this.crappyPercent,
      isFlagged: this.isFlagged,
    };
  }
  get functions(): FunctionSummary[] {
    return this.#functions;
  }
  get totalFunctions(): number {
    return this.#totalFunctions;
  }
  get crappyCount(): number {
    return this.#crappyCount;
  }
  get crappyPercent(): number {
    return this.#crappyPercent;
  }
  get isFlagged(): boolean {
    return this.#isFlagged;
  }
}
