import { join } from "node:path";
import {
  bunCopyFile,
  bunExists,
  bunMkdirp,
  bunReadText,
  bunWriteText,
  spawnCaptured,
  whichBun,
} from "./bun-io";
import { BootstrapResult, GateConfig, type GateCode } from "./model/config";
import { scrubText } from "./model/parse";
export type WhichFn = (command: string) => string | null;
export type FileReader = {
  exists: (path: string) => boolean | Promise<boolean>;
  readText: (path: string) => string | Promise<string>;
};
export type CommandRunner = (
  command: string,
  args: string[],
  cwd: string,
) => Promise<{
  exitCode: number;
  stdout: string;
  stderr: string;
}>;
export type FileWriter = {
  writeText: (path: string, contents: string) => void | Promise<void>;
  mkdirp: (path: string) => void;
  copyFile: (from: string, to: string) => void | Promise<void>;
};
const INSTALL_MESSAGE = "bun add -d @graffhyrum/crap4ts";
const DEFAULT_GATE = new GateConfig(
  "bun test --coverage",
  ["-c", "coverage/lcov.info", "-f", "lcov"],
  30,
  0,
);
if (import.meta.main)
  process.exit(await main(process.argv.slice(2), cliDeps()));
export async function main(
  argv: string[],
  deps: Parameters<typeof runBootstrap>[1],
): Promise<number> {
  try {
    const { result, exit } = await runBootstrap(argv, deps);
    console.log(JSON.stringify(result));
    return exit;
  } catch (err) {
    const result = bootstrapResult(
      "needs-runner",
      err instanceof Error
        ? safeDetail(err.message, "bootstrap failed")
        : "bootstrap failed",
    );
    console.log(JSON.stringify(result));
    return 2;
  }
}
export async function runBootstrap(
  argv: string[],
  deps: {
    which: WhichFn;
    reader: FileReader;
    runner: CommandRunner;
    writer: FileWriter;
    cwd: string;
    templatePath: string;
  },
): Promise<{
  result: BootstrapResult;
  exit: 0 | 2;
}> {
  const apply = argv.includes("--apply");
  const ci = argv.includes("--ci");
  const bunPath = deps.which("bun");
  const planned = planBootstrap({ bunPath, apply });
  if (planned.code === "needs-bun" || planned.code === "needs-token") {
    return { result: planned, exit: 2 };
  }
  if (planned.code === "wrote-config") {
    try {
      const install = await deps.runner(
        "bun",
        ["add", "-d", "@graffhyrum/crap4ts"],
        deps.cwd,
      );
      if (install.exitCode !== 0) {
        return {
          result: bootstrapResult(
            "needs-runner",
            safeDetail(install.stderr, "bun add failed"),
          ),
          exit: 2,
        };
      }
      const init = await deps.runner(
        "bunx",
        ["@graffhyrum/crap4ts", "--init"],
        deps.cwd,
      );
      if (init.exitCode !== 0) {
        return {
          result: bootstrapResult(
            "needs-runner",
            safeDetail(init.stderr, "crap4ts --init failed"),
          ),
          exit: 2,
        };
      }
    } catch (err) {
      return {
        result: bootstrapResult(
          "needs-runner",
          err instanceof Error
            ? safeDetail(err.message, "runner failed")
            : "runner failed",
        ),
        exit: 2,
      };
    }
    const gateDir = join(deps.cwd, ".crap4ts");
    deps.writer.mkdirp(gateDir);
    await deps.writer.writeText(
      join(gateDir, "gate.json"),
      `${JSON.stringify(DEFAULT_GATE, null, 2)}\n`,
    );
  }
  if (ci) {
    const workflowDir = join(deps.cwd, ".github", "workflows");
    deps.writer.mkdirp(workflowDir);
    await deps.writer.copyFile(
      deps.templatePath,
      join(workflowDir, "crap4ts.yml"),
    );
  }
  return { result: planned, exit: 0 };
}
export function planBootstrap(input: {
  bunPath: string | null;
  apply: boolean;
}): BootstrapResult {
  if (input.bunPath === null) {
    return bootstrapResult("needs-bun", "bun is not on PATH");
  }
  if (!input.apply) {
    return bootstrapResult("ready", INSTALL_MESSAGE);
  }
  return bootstrapResult(
    "wrote-config",
    "installed crap4ts and wrote .crap4ts/gate.json",
  );
}
function bootstrapResult(code: GateCode, message: string): BootstrapResult {
  return new BootstrapResult(code, message, null);
}
function safeDetail(text: string, fallback: string): string {
  return scrubText(text, fallback);
}
export function hasGithubPackagesToken(npmrc: string): boolean {
  for (const line of npmrc.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("#") || trimmed === "") continue;
    if (
      trimmed.includes("npm.pkg.github.com") &&
      /_authToken\s*=\s*\S+/.test(trimmed)
    ) {
      return true;
    }
  }
  return false;
}
export function depDirectory(deps: Parameters<typeof runBootstrap>[1]): string {
  return deps.cwd;
}
export async function depTemplate(
  deps: Parameters<typeof runBootstrap>[1],
): Promise<string> {
  return deps.reader.readText(deps.templatePath);
}
export function cliDeps(): Parameters<typeof runBootstrap>[1] {
  return {
    which: whichBun,
    reader: { exists: bunExists, readText: bunReadText },
    runner: spawnCaptured,
    writer: {
      writeText: bunWriteText,
      mkdirp: bunMkdirp,
      copyFile: bunCopyFile,
    },
    cwd: process.cwd(),
    templatePath: join(import.meta.dir, "..", "templates", "gate.yml"),
  };
}
