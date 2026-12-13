import { TriageAction, type ProjectSummary } from "./model/summary";

export class ClassifyResult {
  readonly #isFlagged: boolean;
  readonly #crappyPercent: number;
  readonly #actions: TriageAction[];
  constructor(
    isFlagged: boolean,
    crappyPercent: number,
    actions: TriageAction[],
  ) {
    this.#isFlagged = isFlagged;
    this.#crappyPercent = crappyPercent;
    this.#actions = actions;
  }
  toJSON() {
    return {
      isFlagged: this.isFlagged,
      crappyPercent: this.crappyPercent,
      actions: this.actions,
    };
  }
  get isFlagged(): boolean {
    return this.#isFlagged;
  }
  get crappyPercent(): number {
    return this.#crappyPercent;
  }
  get actions(): TriageAction[] {
    return this.#actions;
  }
}

export function classify(
  summary: ProjectSummary,
  threshold: number,
  every = false,
): ClassifyResult {
  const isFlagged = summary.isFlagged;
  const crappyPercent = summary.crappyPercent;

  if (!every && !isFlagged) {
    return new ClassifyResult(isFlagged, crappyPercent, []);
  }

  const actions: TriageAction[] = [];
  for (const fn of summary.functions) {
    if (!fn.isCrappy) continue;
    if (fn.coverage === null) {
      actions.push(
        new TriageAction(
          "fix-join",
          fn.filePath,
          fn.startLine,
          fn.endLine,
          fn.name,
          fn.complexity,
          fn.crapScore,
          null,
          "join.md",
        ),
      );
      continue;
    }
    actions.push(
      new TriageAction(
        fn.complexity >= threshold ? "split" : "test",
        fn.filePath,
        fn.startLine,
        fn.endLine,
        fn.name,
        fn.complexity,
        fn.crapScore,
        fn.coverage,
        fn.complexity >= threshold ? "split.md" : "test.md",
      ),
    );
  }

  actions.sort((a, b) => {
    const score = b.crapScore - a.crapScore;
    if (score !== 0) return score;
    const line = a.startLine - b.startLine;
    if (line !== 0) return line;
    const path = a.filePath.localeCompare(b.filePath);
    if (path !== 0) return path;
    return a.name.localeCompare(b.name);
  });

  return new ClassifyResult(isFlagged, crappyPercent, actions);
}
