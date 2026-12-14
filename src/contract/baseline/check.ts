import { UsageError } from "../paths/path-key";
import { pathExists } from "../read/inputs";
import { serializeBaseline } from "./baseline";
import { BaselineDocument } from "../types";

export async function writeBaselineIfChanged(
  baselinePath: string,
  doc: BaselineDocument,
): Promise<void> {
  const next = serializeBaseline(doc);
  if ((await baselineMatches(baselinePath, next)) !== false) return;
  await Bun.write(baselinePath, next);
}

async function baselineMatches(
  baselinePath: string,
  next: string,
): Promise<boolean> {
  try {
    return (await Bun.file(baselinePath).text()) === next;
  } catch {
    return false;
  }
}

export function pruneMissingKeys(
  baseline: BaselineDocument,
  existingKeys: Set<string>,
): BaselineDocument {
  const files: Record<string, number> = {};
  for (const [key, count] of Object.entries(baseline.files)) {
    if (existingKeys.has(key)) files[key] = count;
  }
  return new BaselineDocument(files);
}

export async function assertBaselineAbsent(
  baselinePath: string,
): Promise<void> {
  if (await pathExists(baselinePath)) {
    throw new UsageError("baseline file already exists");
  }
}

export function assertBaselinePresent(
  baseline: BaselineDocument | null,
): asserts baseline is BaselineDocument {
  if (!baseline) {
    throw new UsageError(
      "baseline file missing; run a full scan with --seed first",
    );
  }
}
