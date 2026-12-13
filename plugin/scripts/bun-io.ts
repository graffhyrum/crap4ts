import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
export async function bunCopyFile(from: string, to: string): Promise<void> {
  if (!(await bunExists(from))) throw new Error(`copy source missing: ${from}`);
  mkdirSync(dirname(to), { recursive: true });
  await Bun.write(to, Bun.file(from));
}
export function bunExists(path: string): Promise<boolean> {
  return Bun.file(path).exists();
}
export function bunReadText(path: string): Promise<string> {
  return Bun.file(path).text();
}
export async function bunWriteText(
  path: string,
  contents: string,
): Promise<void> {
  await Bun.write(path, contents);
}
export function bunMkdirp(path: string): void {
  mkdirSync(path, { recursive: true });
}
export function whichBun(command: string): string | null {
  // Bun.which reads the startup PATH unless given one; pass the live value.
  return (
    Bun.which(command, { PATH: process.env.PATH ?? "" }) ??
    (command === "bun" ? process.execPath : null)
  );
}
export class CapturedProcess {
  readonly #exitCode: number;
  readonly #stdout: string;
  readonly #stderr: string;
  constructor(exitCode: number, stdout: string, stderr: string) {
    this.#exitCode = exitCode;
    this.#stdout = stdout;
    this.#stderr = stderr;
  }
  get exitCode(): number {
    return this.#exitCode;
  }
  get stdout(): string {
    return this.#stdout;
  }
  get stderr(): string {
    return this.#stderr;
  }
}
export async function spawnCaptured(
  command: string,
  args: string[],
  cwd: string,
  spawn: Launch = launch,
): Promise<CapturedProcess> {
  const argv =
    command === "bunx"
      ? [process.execPath, "x", ...args]
      : command === "bun"
        ? [process.execPath, ...args]
        : [command, ...args];
  const proc = spawn(argv, {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
    cwd,
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return new CapturedProcess(exitCode, stdout, stderr);
}
type LaunchOptions = {
  stdout: "pipe";
  stderr: "pipe";
  stdin: "ignore";
  cwd: string;
};
type Launch = (
  argv: string[],
  options: LaunchOptions,
) => {
  stdout: ReadableStream<Uint8Array>;
  stderr: ReadableStream<Uint8Array>;
  exited: Promise<number>;
};
function launch(argv: string[], options: LaunchOptions): ReturnType<Launch> {
  return Bun.spawn(argv, options);
}
