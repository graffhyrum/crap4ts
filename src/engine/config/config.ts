import type { CoverageFormat, OutputFormat, SortField } from "../types";
import { asBoolean, asNumber, asString } from "./config-coerce";
import { FileTargeting } from "./targeting";

export type ConfigValues = {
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

export class Config {
  readonly #values: ConfigValues;

  static assemble(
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
  ): Config {
    return new Config({
      coveragePath,
      format,
      threshold,
      projectThreshold,
      output,
      outputFile,
      sort,
      showAll,
      onlyCrappyDeprecated,
      include,
      exclude,
      files,
      init,
      skipGitignore,
      quiet,
      reportJson,
      baselinePath,
      updateBaseline,
      seed,
      targeting,
    });
  }

  private constructor(values: ConfigValues) {
    this.#values = {
      ...values,
      files: [...values.files],
      targeting: values.targeting,
    };
  }

  patch(key: string, value: unknown): Config {
    const next = snapshotValues(this.#values);
    assignConfigPatch(next, key, value);
    return new Config(next);
  }

  get coveragePath(): string {
    return this.#values.coveragePath;
  }
  get format(): CoverageFormat | undefined {
    return this.#values.format;
  }
  get threshold(): number {
    return this.#values.threshold;
  }
  get projectThreshold(): number {
    return this.#values.projectThreshold;
  }
  get output(): OutputFormat {
    return this.#values.output;
  }
  get outputFile(): string | undefined {
    return this.#values.outputFile;
  }
  get sort(): SortField {
    return this.#values.sort;
  }
  get showAll(): boolean {
    return this.#values.showAll;
  }
  get onlyCrappyDeprecated(): boolean {
    return this.#values.onlyCrappyDeprecated;
  }
  get include(): string {
    return this.#values.include;
  }
  get exclude(): string {
    return this.#values.exclude;
  }
  get files(): string[] {
    return this.#values.files;
  }
  get init(): boolean {
    return this.#values.init;
  }
  get skipGitignore(): boolean {
    return this.#values.skipGitignore;
  }
  get quiet(): boolean {
    return this.#values.quiet;
  }
  get reportJson(): boolean {
    return this.#values.reportJson;
  }
  get baselinePath(): string {
    return this.#values.baselinePath;
  }
  get updateBaseline(): boolean {
    return this.#values.updateBaseline;
  }
  get seed(): boolean {
    return this.#values.seed;
  }
  get targeting(): FileTargeting {
    return this.#values.targeting;
  }
}

function snapshotValues(values: ConfigValues): ConfigValues {
  return {
    ...values,
    files: [...values.files],
    targeting: values.targeting,
  };
}

function assignConfigPatch(
  values: ConfigValues,
  key: string,
  value: unknown,
): void {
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
