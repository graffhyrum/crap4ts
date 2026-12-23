import { describe, expect, it } from "bun:test";
import packageJson from "../../../package.json";

async function gitTracked(path: string) {
  const probe = Bun.spawnSync(["git", "rev-parse", "--is-inside-work-tree"], {
    stdout: "ignore",
    stderr: "ignore",
  });
  if (probe.exitCode !== 0) return true;

  const result = Bun.spawnSync(["git", "ls-files", "--error-unmatch", path], {
    stdout: "pipe",
    stderr: "pipe",
  });
  return result.exitCode === 0;
}

describe("package.json bin", () => {
  it("every bin target is tracked in git", async () => {
    const bin = packageJson.bin;
    expect(bin).toBeDefined();

    for (const [name, target] of Object.entries(bin)) {
      const path = target.replace(/^\.\//, "");
      expect(
        await gitTracked(path),
        `bin "${name}" target "${path}" is not in git`,
      ).toBe(true);
    }
  });
});
