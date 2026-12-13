import type { Glob } from "bun";
import { isGitignored } from "../../engine/gitignore";
import type { FileSystem } from "../../detect/types";
import { bunFileSystem } from "../../detect/fs";
import { hasExplicitListExtension } from "../paths/extensions";
import {
  absolutePathForKey,
  comparePath,
  normalizeBaselineKey,
} from "../paths/path-key";

export type SelectionMode = "full" | "scoped";

export function resolveSelectionMode(
  filesFlags: readonly string[],
  filesFromPresent: boolean,
  filesFromEmpty: boolean,
  legacyPresent: boolean,
): SelectionMode {
  const hasFiles = filesFlags.length > 0;
  const hasLegacy = legacyPresent;
  const hasFilesFrom = filesFromPresent;
  if (!hasFiles && !hasFilesFrom && !hasLegacy) {
    return "full";
  }
  if (hasFilesFrom && !hasFiles && !hasLegacy && filesFromEmpty) {
    return "full";
  }
  return "scoped";
}

export async function buildScopedKeys(
  literalPaths: string[],
  legacyPaths: string[],
  gitignoreGlobs: Glob[],
  skipGitignore: boolean,
  fs: FileSystem = bunFileSystem,
): Promise<string[]> {
  const raw = new Set<string>();
  for (const path of literalPaths) {
    raw.add(normalizeBaselineKey(path));
  }
  for (const path of legacyPaths) {
    raw.add(normalizeBaselineKey(path));
  }
  const keys = [...raw].sort(comparePath);
  const out: string[] = [];
  for (const key of keys) {
    if (!hasExplicitListExtension(key)) continue;
    if (!(await fs.exists(absolutePathForKey(key)))) continue;
    if (!skipGitignore && isGitignored(gitignoreGlobs, key)) continue;
    out.push(key);
  }
  return out;
}
