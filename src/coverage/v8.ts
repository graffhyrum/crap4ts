import { fileURLToPath } from "node:url";
import { type } from "arktype";
import path from "path";
import { bunFileSystem } from "../detect/fs";
import type { FileSystem } from "../detect/types";
import { FileCoverage, StatementCoverage } from "../engine/types";
import { CrapError } from "../engine/types";
import {
  V8CoverageSchema,
  V8FunctionSchema,
  V8RangeSchema,
  V8ScriptSchema,
} from "../engine/schemas";

type V8Range = typeof V8RangeSchema.infer;
type V8Function = typeof V8FunctionSchema.infer;
type V8Script = typeof V8ScriptSchema.infer;

type V8Options = {
  sourceRoot?: string;
  fs?: FileSystem;
  warn?: (msg: string) => void;
};

type OpenedSource = {
  filePath: string;
  text: string;
};

export async function parseV8(
  content: string,
  filePath: string,
  options: V8Options = {},
): Promise<FileCoverage[]> {
  const parsed = V8CoverageSchema(content);
  if (parsed instanceof type.errors)
    throw new CrapError(
      `Invalid coverage file: ${filePath}\n${parsed.summary}`,
    );
  const sourceRoot = options.sourceRoot ?? process.cwd();
  const fs = options.fs ?? bunFileSystem;
  const warn = options.warn ?? console.warn;
  return convertScripts(parsed.result, sourceRoot, fs, warn);
}

async function convertScripts(
  scripts: V8Script[],
  sourceRoot: string,
  fs: FileSystem,
  warn: (msg: string) => void,
): Promise<FileCoverage[]> {
  const results: FileCoverage[] = [];
  const root = await fs.realPath(path.resolve(sourceRoot));
  for (const script of scripts) {
    const opened = await openInsideRoot(script.url, root, fs, warn);
    if (opened === false) continue;
    if (offsetPastEnd(script.functions, opened.text.length) !== false) {
      throw new CrapError(
        `Invalid coverage file: offset past end of ${opened.filePath}`,
      );
    }
    const lineOffsets = buildLineOffsets(opened.text);
    const statements = extractStatements(script.functions, lineOffsets);
    results.push(new FileCoverage(opened.filePath, statements));
  }
  return results;
}

async function openInsideRoot(
  url: string,
  root: string,
  fs: FileSystem,
  warn: (msg: string) => void,
): Promise<OpenedSource | false> {
  const logical = pathFromCoverageUrl(url, root);
  if (logical === false) return false;
  const filePath = await fs.realPath(logical);
  if (isInsideRoot(filePath, root) === false) return false;
  const text = await readSource(filePath, fs, warn);
  if (text === false) return false;
  return { filePath, text };
}

async function readSource(
  filePath: string,
  fs: FileSystem,
  warn: (msg: string) => void,
): Promise<string | false> {
  try {
    const text = await fs.readText(filePath);
    if (text === null) {
      warn(`Warning: cannot read source file ${filePath}, skipping`);
      return false;
    }
    return text;
  } catch {
    warn(`Warning: cannot read source file ${filePath}, skipping`);
    return false;
  }
}

function pathFromCoverageUrl(url: string, sourceRoot: string): string | false {
  if (url.startsWith("file://")) return fileUrlPath(url);
  if (path.isAbsolute(url)) return url;
  if (url !== "" && !url.includes("://")) return path.resolve(sourceRoot, url);
  return false;
}

function fileUrlPath(url: string): string | false {
  try {
    return fileURLToPath(url);
  } catch {
    return false;
  }
}

function isInsideRoot(filePath: string, sourceRoot: string): boolean {
  const rel = path.relative(sourceRoot, filePath);
  if (rel === "" || path.isAbsolute(rel)) return false;
  return !rel.split(/[/\\]/).includes("..");
}

function offsetPastEnd(functions: V8Function[], sourceLength: number): boolean {
  return functions.some((fn) =>
    fn.ranges.some((range) => range.endOffset > sourceLength),
  );
}

function buildLineOffsets(source: string): number[] {
  const offsets = ["".length];
  for (let i = "".length; i !== source.length; i++) {
    if (source[i] === "\n") offsets.push(i + 1);
  }
  return offsets;
}

function extractStatements(
  functions: V8Function[],
  lineOffsets: number[],
): StatementCoverage[] {
  const statements: StatementCoverage[] = [];
  for (const fn of functions) {
    for (const range of fn.ranges) {
      statements.push(rangeToStatement(range, lineOffsets));
    }
  }
  return statements;
}

function rangeToStatement(
  range: V8Range,
  lineOffsets: number[],
): StatementCoverage {
  return new StatementCoverage(
    offsetToLine(range.startOffset, lineOffsets),
    offsetToLine(range.endOffset, lineOffsets),
    range.count,
  );
}

function offsetToLine(offset: number, lineOffsets: number[]): number {
  const lines = lineOffsets.flatMap((start, index) =>
    start > offset ? [] : [index + 1],
  );
  const line = lines.at(-1);
  if (line === undefined) {
    throw new Error(`offset ${offset} is before the first line`);
  }
  return line;
}
