# crap4ts Agent Instructions

Standalone repository for `@graffhyrum/crap4ts`. The package publishes to the public npm registry. `bun run vet` is the quality gate a push and a publish both run.

## Quality gate

`bun run vet` runs these steps, in order, and stops at the first failure:

1. `bun fmt`
2. `bun audit`
3. `bun check`
4. `bun lint --type-aware`
5. `AGENT=1 bun test --coverage`
6. `stepdown-rule analyze` (check mode, not fix)
7. `rule-validator`
8. `bun src/index.ts` CRAP check against `coverage/lcov.info` (this repo's CLI, not the npm package)
9. `deslop-please-ts`
10. `mutate4ts`

`bun run vet --help` prints usage and exits 0. `bun run vet --quiet` runs the same steps without the per-step banner.

The gate is front-loaded:

1. `.cursor/hooks.json` runs `bun run vet --quiet` when an agent stops.
2. `prepare` runs `scripts/setup-hooks.ts`, which sets `core.hooksPath` to `.githooks` when this directory is the git root. `.githooks/pre-commit` runs `scripts/gate/pre-commit.ts`: it refuses a staged path that also has unstaged edits, selects staged paths with `@graffhyrum/file-selector --staged`, and runs file-scoped `fmt --check`, `oxlint --type-aware`, `stepdown-rule`, and `rule-validator`.
3. `.githooks/pre-push` and `.githooks/pre-merge-commit` run `bun run vet` on every branch.
4. `.github/workflows/publish.yml` vets, then publishes with provenance.

Every hook run appends one JSON line to `.vet-metrics.jsonl`.

## Error Propagation

CLI tools throw typed errors in library code and catch them only at the entry point. Library functions throw `CrapError` (or subclasses). `process.exit` stays in the CLI entry points: `src/index.ts`, `src/cli/cli.ts` for `--help` and `--version`, and the `scripts/gate` runners.

## Dependency Injection

`src/detect/types.ts` exports `FileSystem` with `exists()`, `readText()`, and `realPath()`. Any new module that reads files must accept `fs: FileSystem = bunFileSystem` as a parameter. Unit tests use the `makeFs()` factory from `src/detect/runners/bun.test.ts` and do not touch the real disk.

## Config fixtures

Test files that construct a `Config` literal must be updated when a required field is added to `src/engine/config/config.ts`.

Packages are deep modules: see [src/engine/packages/README.md](./src/engine/packages/README.md) before adding or importing one.
