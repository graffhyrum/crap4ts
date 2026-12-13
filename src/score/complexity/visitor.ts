import ts from "typescript";
import {
  COMPLEXITY_NODES,
  COMPLEXITY_OPERATORS,
  isFunctionLike,
} from "./nodes";

export function countComplexity(body: ts.Node): number {
  let count = 1;
  walk(body);
  return count;

  function walk(node: ts.Node): void {
    if (scoresComplexity(node)) count += 1;
    ts.forEachChild(node, (child) => {
      if (!isFunctionLike(child)) walk(child);
    });
  }
}

function scoresComplexity(node: ts.Node): boolean {
  return COMPLEXITY_NODES.has(node.kind) || isBinaryWithComplexityOp(node);
}

function isBinaryWithComplexityOp(node: ts.Node): boolean {
  return (
    ts.isBinaryExpression(node) &&
    COMPLEXITY_OPERATORS.has(node.operatorToken.kind)
  );
}
