# crap4ts

crap4ts scores each function in a TypeScript or JavaScript project. The score combines cyclomatic complexity with test coverage.

CRAP means Change Risk Anti-Pattern. crap4ts uses the formula from [crap4clj](https://github.com/unclebob/crap4clj).

You run crap4ts on your project when a coverage file already exists. A function is crappy when its score is at or above the threshold. The default threshold is 30.

The default `--project-threshold` is 0. At that default, the process exits 1 when any function is crappy. Use exit 1 to fail a build.

[![CI](https://github.com/graffhyrum/crap4ts/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/graffhyrum/crap4ts/actions/workflows/ci.yml)

## Install

You need [Bun](https://bun.sh). This repository pins Bun 1.4.2 in the `packageManager` field of `package.json`.

Clone the repository and install dependencies:

```bash
git clone https://github.com/graffhyrum/crap4ts.git
cd crap4ts
bun install
```

In this clone, the command is `bun src/index.ts`. A global install adds the `crap4ts` command.

The package `@graffhyrum/crap4ts` is restricted on GitHub Packages. The token needs the `read:packages` scope. Append these two lines to `~/.npmrc`:

```bash
echo "//npm.pkg.github.com/:_authToken=your_github_token" >> ~/.npmrc
echo "@graffhyrum:registry=https://npm.pkg.github.com" >> ~/.npmrc
```

Install the package:

```bash
bun add -g @graffhyrum/crap4ts
```

Run `bun add -d @graffhyrum/crap4ts` when one project should depend on the package.

## Score the included fixture

The clone contains `test/fixtures/simple.ts` and `test/fixtures/coverage-istanbul.json`. From the repository root, run:

```bash
bun src/index.ts -c test/fixtures/coverage-istanbul.json test/fixtures/simple.ts --all
```

The table lists the functions in `test/fixtures/simple.ts`. The footer contains `Project: PASS`, and the process exits 0.

Run the same command without `--all`. The text is `No crappy functions found. Use --all to see all functions.` The footer contains `Project: PASS`, and the process exits 0.

Pass `--all` and `-t 5` to score that fixture against a threshold of 5:

```bash
bun src/index.ts -c test/fixtures/coverage-istanbul.json test/fixtures/simple.ts --all -t 5
```

The status is `CRAPPY` when the score is at or above 5. The footer contains `Project: FLAGGED`, and the process exits 1.

The flag `--only-crappy` is deprecated. The table already lists crappy functions. `--all` adds the rest. crap4ts warns `--only-crappy is deprecated (now the default). Use --all to show all functions.`

## Score a Bun project

Install `crap4ts` globally before you score a project outside this clone. `--init` detects a Bun project.

When `bunfig.toml` is absent, `--init` writes that file and exits 0. The written file sets `coverage` to true, `coverageReporter` to `["lcov"]`, and `coverageDir` to `coverage`. `bun test` then writes `coverage/lcov.info`.

When `bunfig.toml` is already present, `--init` leaves the file unchanged and exits 0. The warning names the path and says the file already exists.

On a directory that is not a Bun project, `--init` exits 1 and prints `No supported test runner detected.`

From the project directory, run:

```bash
crap4ts --init
bun test
crap4ts -c coverage/lcov.info -f lcov
```

The last command prints the crappy functions. When none are crappy, the text is `No crappy functions found. Use --all to see all functions.` Exit 1 means the project is flagged.

Pass `--exclude "**/*.test.ts"` to leave test files out of the score. When a scored file has no coverage data, crap4ts warns `Warning: no coverage data for` followed by its path.

## Choose a report

The default report is a terminal table of crappy functions. These fixture commands select the other reports:

```bash
bun src/index.ts -c test/fixtures/coverage-istanbul.json test/fixtures/simple.ts --all -o json
bun src/index.ts -c test/fixtures/coverage-istanbul.json test/fixtures/simple.ts --all -o html
```

`-o json` prints one JSON object. The fields are `functions`, `totalFunctions`, `crappyCount`, `crappyPercent`, and `isFlagged`. Each function includes `name`, `filePath`, `startLine`, `endLine`, `complexity`, `coverage`, `crapScore`, and `isCrappy`.

`-o html` writes `crap-report.html` and prints `Report written to crap-report.html`. The style and the script are in that file. Click a column header to sort the rows. `--output-file` writes the report to the path you pass.

`-q` prints nothing when the project passes. A flagged run prints the table, the JSON, or the report path. Run `bun src/index.ts --help` for every flag. `--help` and `--version` exit 0.

## Choose a coverage file

`-c` sets the coverage path. The default path is `./coverage/coverage-final.json`.

Omit `-f` to detect the format. crap4ts checks these rules in order:

- A path that ends in `.info`, or text that starts a line with `SF:`, is LCOV.
- JSON that contains `result` and `scriptId` is V8.
- Every remaining file is parsed as Istanbul.

Pass `-f istanbul`, `-f lcov`, or `-f v8` to select the format yourself. crap4ts exits 2 when the coverage file is invalid.

With no path arguments, the include glob is `**/*.{ts,tsx,js,jsx}` and the exclude glob is `**/node_modules/**`. crap4ts skips gitignored paths unless you pass `--no-gitignore`. crap4ts scores a path argument when that path exists. It treats glob characters in that argument as literal text.

## Read the score

`C` is cyclomatic complexity. `cov` is a coverage ratio from 0 to 1. The score is:

```text
CRAP = C^2 * (1 - cov)^3 + C
```

A function is crappy when its score is at or above `-t`. The project is flagged when the percent of crappy functions is greater than `--project-threshold`. Missing coverage data uses a `cov` of 0, and the report prints `N/A`. crap4ts warns `Warning: no coverage data for` followed by the path.

## Exit codes

A scored run uses one of these exit codes:

- `0`. The project is not flagged.
- `1`. The project is flagged.
- `2`. The run does not score the project.

crap4ts exits 2 when the coverage file is missing, the coverage file is invalid, the arguments are invalid, or no source files match. `--init` exits 0 when it writes or skips `bunfig.toml`. It exits 1 when it finds no Bun project.

## Work on this repository

Run the tests, the typecheck, or the local gate from the repository root:

```bash
bun test
bun run check
bun run vet
```

`bun run check` typechecks with `tsc`. `bun run vet` runs lint, format, the typecheck, `rule-validator`, `stepdown-rule`, format a second time, and then `bun run gate`.

`bun run gate` runs `bun test --coverage --only-failures`, then `bun run score`. The score script runs:

```bash
bun src/index.ts -c coverage/lcov.info -f lcov --exclude "**/*.test.ts" --quiet
```

The score command reads `coverage/lcov.info` from the coverage run. Continuous integration runs the checks in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

Publish a new version with [Changesets](https://github.com/changesets/changesets). Run `bun run changeset` and commit the file it writes. After that file is on `main`, the [release workflow](.github/workflows/release.yml) opens or updates a pull request titled `chore: version packages`.

The workflow publishes `@graffhyrum/crap4ts` to GitHub Packages when you merge that pull request. Read the notes in [CHANGELOG.md](CHANGELOG.md).

The Cursor plugin in [`plugin/`](plugin/) installs crap4ts and runs the gate. Start with the [bootstrap skill](plugin/skills/crap4ts-bootstrap/SKILL.md).

Report bugs in the [issue tracker](https://github.com/graffhyrum/crap4ts/issues).

## License

The license is MIT. The terms are in [LICENSE](LICENSE).
