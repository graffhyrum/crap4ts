import type { CoverageFormat, OutputFormat, SortField } from "../types";
import { Config } from "./config";
import type { FileTargeting } from "./targeting";

export function assembleConfig(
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
  return new Config(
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
  );
}
