export async function gitWorkTreeAvailable(): Promise<boolean> {
  const child = Bun.spawn(["git", "rev-parse", "--is-inside-work-tree"], {
    stdout: "ignore",
    stderr: "ignore",
  });
  return (await child.exited) === 0;
}

export function clock(times: readonly number[]): () => number {
  let index = 0;
  return () => {
    const value = times[index];
    index += 1;
    if (value === undefined) throw new Error("clock exhausted");
    return value;
  };
}

export async function captureStderr(run: () => Promise<void>): Promise<string> {
  return captureStream(process.stderr, run);
}

export async function captureStdout(run: () => Promise<void>): Promise<string> {
  return captureStream(process.stdout, run);
}

export async function captureStream(
  stream: NodeJS.WriteStream,
  run: () => Promise<void>,
): Promise<string> {
  const chunks: string[] = [];
  const write = stream.write.bind(stream);
  stream.write = ((chunk: string | Uint8Array) => {
    chunks.push(String(chunk));
    return true;
  }) as typeof stream.write;
  try {
    await run();
  } finally {
    stream.write = write;
  }
  return chunks.join("");
}
