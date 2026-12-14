# crap4ts Agent Instructions

Standalone repository for `@graffhyrum/crap4ts`. The package publishes to the public npm registry. `bun run vet` is the only quality gate CI and release run.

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

`bun scripts/gate/pre-commit.ts` reads staged paths from `@graffhyrum/file-selector` and passes them to the file-scoped gates with `--files-from`. The git hook is `.githooks/pre-commit` (Bun). `postinstall` points `core.hooksPath` at `.githooks`.

## Error Propagation

CLI tools throw typed errors in library code and catch them only at the entry point. Library functions throw `CrapError` (or subclasses). `process.exit` stays in the CLI entry points: `src/index.ts`, `src/cli/cli.ts` for `--help` and `--version`, and the `scripts/gate` runners.

## Dependency Injection

`src/detect/types.ts` exports `FileSystem` with `exists()`, `readText()`, and `realPath()`. Any new module that reads files must accept `fs: FileSystem = bunFileSystem` as a parameter. Unit tests use the `makeFs()` factory from `src/detect/runners/bun.test.ts` and do not touch the real disk.

## Config fixtures

Test files that construct a `Config` literal must be updated when a required field is added to `src/engine/config/config.ts`.

Packages are deep modules: see [src/engine/packages/README.md](./src/engine/packages/README.md) before adding or importing one.
