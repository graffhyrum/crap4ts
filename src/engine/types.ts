export class StatementCoverage {
  readonly #startLine: number;
  readonly #endLine: number;
  readonly #hits: number;

  constructor(startLine: number, endLine: number, hits: number) {
    this.#startLine = startLine;
    this.#endLine = endLine;
    this.#hits = hits;
  }

  toJSON(): { startLine: number; endLine: number; hits: number } {
    return {
      startLine: this.startLine,
      endLine: this.endLine,
      hits: this.hits,
    };
  }

  get startLine(): number {
    return this.#startLine;
  }

  get endLine(): number {
    return this.#endLine;
  }

  get hits(): number {
    return this.#hits;
  }
}

export class FileCoverage {
  readonly #filePath: string;
  readonly #statements: StatementCoverage[];

  constructor(filePath: string, statements: StatementCoverage[]) {
    this.#filePath = filePath;
    this.#statements = statements;
  }

  toJSON(): { filePath: string; statements: StatementCoverage[] } {
    return { filePath: this.filePath, statements: this.statements };
  }

  get filePath(): string {
    return this.#filePath;
  }

  get statements(): StatementCoverage[] {
    return this.#statements;
  }
}

export class FunctionInfo {
  readonly #name: string;
  readonly #filePath: string;
  readonly #startLine: number;
  readonly #endLine: number;
  readonly #complexity: number;

  constructor(
    name: string,
    filePath: string,
    startLine: number,
    endLine: number,
    complexity: number,
  ) {
    this.#name = name;
    this.#filePath = filePath;
    this.#startLine = startLine;
    this.#endLine = endLine;
    this.#complexity = complexity;
  }

  scored(
    coverage: number | null,
    crapScore: number,
    isCrappy: boolean,
  ): FunctionCrap {
    return new FunctionCrap(
      this.#name,
      this.#filePath,
      this.#startLine,
      this.#endLine,
      this.#complexity,
      coverage,
      crapScore,
      isCrappy,
    );
  }

  toJSON(): {
    name: string;
    filePath: string;
    startLine: number;
    endLine: number;
    complexity: number;
  } {
    return {
      name: this.name,
      filePath: this.filePath,
      startLine: this.startLine,
      endLine: this.endLine,
      complexity: this.complexity,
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
}

export class FunctionCrap extends FunctionInfo {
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
    super(name, filePath, startLine, endLine, complexity);
    this.#coverage = coverage;
    this.#crapScore = crapScore;
    this.#isCrappy = isCrappy;
  }

  toJSON(): {
    name: string;
    filePath: string;
    startLine: number;
    endLine: number;
    complexity: number;
    coverage: number | null;
    crapScore: number;
    isCrappy: boolean;
  } {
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
  readonly #functions: FunctionCrap[];
  readonly #totalFunctions: number;
  readonly #crappyCount: number;
  readonly #crappyPercent: number;
  readonly #isFlagged: boolean;

  constructor(
    functions: FunctionCrap[],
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

  forReport(functions: FunctionCrap[], isFlagged: boolean): ProjectSummary {
    return new ProjectSummary(
      functions,
      this.#totalFunctions,
      this.#crappyCount,
      this.#crappyPercent,
      isFlagged,
    );
  }

  toJSON(): {
    functions: FunctionCrap[];
    totalFunctions: number;
    crappyCount: number;
    crappyPercent: number;
    isFlagged: boolean;
  } {
    return {
      functions: this.functions,
      totalFunctions: this.totalFunctions,
      crappyCount: this.crappyCount,
      crappyPercent: this.crappyPercent,
      isFlagged: this.isFlagged,
    };
  }

  get functions(): FunctionCrap[] {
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

export type CoverageFormat = "istanbul" | "lcov" | "v8";

export type OutputFormat = "table" | "json" | "html";

export type SortField = "score" | "name" | "complexity" | "coverage";

export class CrapError extends Error {
  constructor(
    message: string,
    public readonly exitCode: number = 2,
  ) {
    super(message);
    this.name = "CrapError";
  }
}
