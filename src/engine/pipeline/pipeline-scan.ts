import path from "path";
import { Glob } from "bun";
import type { Config } from "../config/config";
import { CrapError, type FileCoverage, type FunctionInfo } from "../types";
import { analyzeComplexity } from "../../score/complexity/analyze";
import { parseCoverage } from "../../coverage/resolve";
import type { FileSystem } from "../../detect/types";
import { isGitignored } from "../gitignore";

export async function resolveGlobFiles(
  include: string,
  exclude: string,
  gitignoreGlobs: Glob[],
): Promise<string[]> {
  const includeGlob = new Glob(include);
  const excludeGlob = new Glob(exclude);
  const results: string[] = [];
  for await (const file of includeGlob.scan({ cwd: "." })) {
    if (!excludeGlob.match(file) && !isGitignored(gitignoreGlobs, file)) {
      results.push(path.resolve(file));
    }
  }
  return results;
}

export async function analyzeAllFiles(
  files: string[],
  fs: FileSystem,
): Promise<FunctionInfo[]> {
  const results: FunctionInfo[] = [];
  for (const filePath of files) {
    const content = await fs.readText(filePath);
    if (content === null)
      throw new CrapError(`Source file not found: ${filePath}`);
    results.push(...analyzeComplexity(content, filePath));
  }
  return results;
}

export async function readAndParseCoverage(
  config: Config,
  fs: FileSystem,
): Promise<FileCoverage[]> {
  const covPath = path.resolve(config.coveragePath);
  if (!(await fs.exists(covPath)))
    throw new CrapError(`Coverage file not found: ${covPath}`);
  const content = await fs.readText(covPath);
  if (content === null)
    throw new CrapError(`Coverage file not found: ${covPath}`);
  return await parseCoverage(content, covPath, config.format, { fs });
}
