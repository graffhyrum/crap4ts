import type { CoverageFormat, OutputFormat, SortField } from "../types";
import { FileTargeting } from "./targeting";
import { asBoolean, asNumber, asString } from "./config-coerce";

export class Config {
  readonly #coveragePath: string;
  readonly #format: CoverageFormat | undefined;
  readonly #threshold: number;
  readonly #projectThreshold: number;
  readonly #output: OutputFormat;
  readonly #outputFile: string | undefined;
  readonly #sort: SortField;
  readonly #showAll: boolean;
  readonly #onlyCrappyDeprecated: boolean;
  readonly #include: string;
  readonly #exclude: string;
  readonly #files: string[];
  readonly #init: boolean;
  readonly #skipGitignore: boolean;
  readonly #quiet: boolean;
  readonly #reportJson: boolean;
  readonly #baselinePath: string;
  readonly #updateBaseline: boolean;
  readonly #seed: boolean;
  readonly #targeting: FileTargeting;

  constructor(
    coveragePath: string,
    format: CoverageFormat | undefined,
    threshold: number,
    projectThreshold: number,
    output: OutputFormat,
    outputFile: string | undefined,
    sort: SortField,
    showAll: boolean,
    onlyCrappyDeprecated: boolean,
    include: string,
    exclude: string,
    files: string[],
    init: boolean,
    skipGitignore: boolean,
    quiet: boolean,
    reportJson: boolean,
    baselinePath: string,
    updateBaseline: boolean,
    seed: boolean,
    targeting: FileTargeting,
  ) {
    this.#coveragePath = coveragePath;
    this.#format = format;
    this.#threshold = threshold;
    this.#projectThreshold = projectThreshold;
    this.#output = output;
    this.#outputFile = outputFile;
    this.#sort = sort;
    this.#showAll = showAll;
    this.#onlyCrappyDeprecated = onlyCrappyDeprecated;
    this.#include = include;
    this.#exclude = exclude;
    this.#files = files;
    this.#init = init;
    this.#skipGitignore = skipGitignore;
    this.#quiet = quiet;
    this.#reportJson = reportJson;
    this.#baselinePath = baselinePath;
    this.#updateBaseline = updateBaseline;
    this.#seed = seed;
    this.#targeting = targeting;
  }

  patch(key: string, value: unknown): Config {
    const next = this.values();
    assignPatch(next, key, value);
    return configFromValues(next);
  }

  get coveragePath(): string {
    return this.#coveragePath;
  }

  get format(): CoverageFormat | undefined {
    return this.#format;
  }

  get threshold(): number {
    return this.#threshold;
  }

  get projectThreshold(): number {
    return this.#projectThreshold;
  }

  get output(): OutputFormat {
    return this.#output;
  }

  get outputFile(): string | undefined {
    return this.#outputFile;
  }

  get sort(): SortField {
    return this.#sort;
  }

  get showAll(): boolean {
    return this.#showAll;
  }

  get onlyCrappyDeprecated(): boolean {
    return this.#onlyCrappyDeprecated;
  }

  get include(): string {
    return this.#include;
  }

  get exclude(): string {
    return this.#exclude;
  }

  get files(): string[] {
    return this.#files;
  }

  get init(): boolean {
    return this.#init;
  }

  get skipGitignore(): boolean {
    return this.#skipGitignore;
  }

  get quiet(): boolean {
    return this.#quiet;
  }

  get reportJson(): boolean {
    return this.#reportJson;
  }

  get baselinePath(): string {
    return this.#baselinePath;
  }

  get updateBaseline(): boolean {
    return this.#updateBaseline;
  }

  get seed(): boolean {
    return this.#seed;
  }

  get targeting(): FileTargeting {
    return this.#targeting;
  }

  private values(): ConfigValues {
    return {
      coveragePath: this.#coveragePath,
      format: this.#format,
      threshold: this.#threshold,
      projectThreshold: this.#projectThreshold,
      output: this.#output,
      outputFile: this.#outputFile,
      sort: this.#sort,
      showAll: this.#showAll,
      onlyCrappyDeprecated: this.#onlyCrappyDeprecated,
      include: this.#include,
      exclude: this.#exclude,
      files: this.#files,
      init: this.#init,
      skipGitignore: this.#skipGitignore,
      quiet: this.#quiet,
      reportJson: this.#reportJson,
      baselinePath: this.#baselinePath,
      updateBaseline: this.#updateBaseline,
      seed: this.#seed,
      targeting: this.#targeting,
    };
  }
}

type ConfigValues = {
  coveragePath: string;
  format: CoverageFormat | undefined;
  threshold: number;
  projectThreshold: number;
  output: OutputFormat;
  outputFile: string | undefined;
  sort: SortField;
  showAll: boolean;
  onlyCrappyDeprecated: boolean;
  include: string;
  exclude: string;
  files: string[];
  init: boolean;
  skipGitignore: boolean;
  quiet: boolean;
  reportJson: boolean;
  baselinePath: string;
  updateBaseline: boolean;
  seed: boolean;
  targeting: FileTargeting;
};

function configFromValues(values: ConfigValues): Config {
  return new Config(
    values.coveragePath,
    values.format,
    values.threshold,
    values.projectThreshold,
    values.output,
    values.outputFile,
    values.sort,
    values.showAll,
    values.onlyCrappyDeprecated,
    values.include,
    values.exclude,
    values.files,
    values.init,
    values.skipGitignore,
    values.quiet,
    values.reportJson,
    values.baselinePath,
    values.updateBaseline,
    values.seed,
    values.targeting,
  );
}

function assignPatch(values: ConfigValues, key: string, value: unknown): void {
  switch (key) {
    case "coveragePath":
      values.coveragePath = asString(value);
      return;
    case "format":
      values.format = value as CoverageFormat | undefined;
      return;
    case "threshold":
      values.threshold = asNumber(value);
      return;
    case "projectThreshold":
      values.projectThreshold = asNumber(value);
      return;
    case "output":
      values.output = value as OutputFormat;
      return;
    case "outputFile":
      values.outputFile = value as string | undefined;
      return;
    case "sort":
      values.sort = value as SortField;
      return;
    case "showAll":
      values.showAll = asBoolean(value);
      return;
    case "onlyCrappyDeprecated":
      values.onlyCrappyDeprecated = asBoolean(value);
      return;
    case "include":
      values.include = asString(value);
      return;
    case "exclude":
      values.exclude = asString(value);
      return;
    case "files":
      values.files = value as string[];
      values.targeting = FileTargeting.legacy(values.files);
      return;
    case "init":
      values.init = asBoolean(value);
      return;
    case "skipGitignore":
      values.skipGitignore = asBoolean(value);
      return;
    case "quiet":
      values.quiet = asBoolean(value);
      return;
    case "reportJson":
      values.reportJson = asBoolean(value);
      return;
    case "baselinePath":
      values.baselinePath = asString(value);
      return;
    case "updateBaseline":
      values.updateBaseline = asBoolean(value);
      return;
    case "seed":
      values.seed = asBoolean(value);
      return;
    case "targeting":
      values.targeting = value as FileTargeting;
      return;
    default:
      throw new Error(`unknown config patch ${key}`);
  }
}
