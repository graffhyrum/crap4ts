import { FileCoverage, StatementCoverage } from "../engine/types";

export function parseLcov(content: string): FileCoverage[] {
  const results: FileCoverage[] = [];
  let currentFile: string | undefined;
  let statements: StatementCoverage[] | undefined;

  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("SF:")) {
      currentFile = trimmed.slice(3);
      statements = [];
    } else if (statements !== undefined && trimmed.startsWith("DA:")) {
      statements.push(parseDA(trimmed));
    } else if (
      currentFile !== undefined &&
      statements !== undefined &&
      trimmed === "end_of_record"
    ) {
      results.push(new FileCoverage(currentFile, statements));
      statements = undefined;
    }
  }

  return results;
}

function parseDA(line: string): StatementCoverage {
  const parts = line.slice(3).split(",");
  const lineNum = parseInt(parts[0], 10);
  const hits = parseInt(parts[1], 10);
  return new StatementCoverage(lineNum, lineNum, hits);
}
