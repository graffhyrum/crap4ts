import { type } from "arktype";
import { FileCoverage, StatementCoverage } from "../engine/types";
import { CrapError } from "../engine/types";
import {
  IstanbulFileSchema,
  IstanbulJsonSchema,
  StatementLocationSchema,
} from "../engine/schemas";

export function parseIstanbul(
  content: string,
  filePath: string,
): FileCoverage[] {
  const parsed = IstanbulJsonSchema(content);
  if (parsed instanceof type.errors)
    throw new CrapError(
      `Invalid coverage file: ${filePath}\n${parsed.summary}`,
    );
  return convertEntries(parsed);
}

function convertEntries(data: Record<string, unknown>): FileCoverage[] {
  const results: FileCoverage[] = [];
  for (const [file, entry] of Object.entries(data)) {
    const validated = IstanbulFileSchema(entry);
    if (validated instanceof type.errors)
      throw new CrapError(
        `Invalid Istanbul entry for "${file}": ${validated.summary}`,
      );
    results.push(convertFile(file, validated));
  }
  return results;
}

function convertFile(
  file: string,
  entry: typeof IstanbulFileSchema.infer,
): FileCoverage {
  const statements = buildStatements(entry.statementMap, entry.s);
  return new FileCoverage(entry.path ?? file, statements);
}

function buildStatements(
  statementMap: Record<string, unknown>,
  hits: Record<string, number>,
): StatementCoverage[] {
  return Object.entries(statementMap).map(([id, raw]) => {
    const loc = validateLocation(id, raw);
    return new StatementCoverage(loc.start.line, loc.end.line, hits[id] ?? 0);
  });
}

function validateLocation(id: string, raw: unknown) {
  const result = StatementLocationSchema(raw);
  if (result instanceof type.errors)
    throw new CrapError(
      `Invalid statement location "${id}": ${result.summary}`,
    );
  return result;
}
