import { describe, expect, test } from "bun:test";
import { Config } from "../engine/config/config";
import { FileTargeting } from "../engine/config/targeting";

function sample() {
  return Config.assemble({
    coveragePath: "cov.json",
    format: "lcov",
    threshold: 30,
    projectThreshold: 0,
    output: "table",
    outputFile: undefined,
    sort: "score",
    showAll: false,
    onlyCrappyDeprecated: false,
    include: "**/*.ts",
    exclude: "**/node_modules/**",
    files: [],
    init: false,
    skipGitignore: false,
    quiet: false,
    reportJson: false,
    baselinePath: ".quality/crap4ts-baseline.json",
    updateBaseline: false,
    seed: false,
    targeting: FileTargeting.empty(),
  });
}

describe("config assembly", () => {
  test("stores every constructor field unchanged", () => {
    const targeting = FileTargeting.flags(["src/a.ts", "src/b.ts"]);
    const config = Config.assemble({
      coveragePath: "cov.json",
      format: "istanbul",
      threshold: 25,
      projectThreshold: 3,
      output: "json",
      outputFile: "out.json",
      sort: "coverage",
      showAll: true,
      onlyCrappyDeprecated: false,
      include: "src/**",
      exclude: "dist/**",
      files: ["legacy.ts"],
      init: false,
      skipGitignore: true,
      quiet: true,
      reportJson: false,
      baselinePath: "baseline.json",
      updateBaseline: true,
      seed: false,
      targeting,
    });
    expect(config.coveragePath).toBe("cov.json");
    expect(config.format).toBe("istanbul");
    expect(config.threshold).toBe(25);
    expect(config.projectThreshold).toBe(3);
    expect(config.output).toBe("json");
    expect(config.outputFile).toBe("out.json");
    expect(config.sort).toBe("coverage");
    expect(config.showAll).toBe(true);
    expect(config.onlyCrappyDeprecated).toBe(false);
    expect(config.include).toBe("src/**");
    expect(config.exclude).toBe("dist/**");
    expect(config.files).toEqual(["legacy.ts"]);
    expect(config.init).toBe(false);
    expect(config.skipGitignore).toBe(true);
    expect(config.quiet).toBe(true);
    expect(config.reportJson).toBe(false);
    expect(config.baselinePath).toBe("baseline.json");
    expect(config.updateBaseline).toBe(true);
    expect(config.seed).toBe(false);
    expect(config.targeting).toBe(targeting);
  });
});

describe("config patches", () => {
  test("replaces each stored value", () => {
    const targeting = FileTargeting.flags(["src/a.ts"]);
    const config = sample()
      .patch("coveragePath", "other.json")
      .patch("format", "v8")
      .patch("threshold", 12)
      .patch("projectThreshold", 4)
      .patch("output", "html")
      .patch("outputFile", "out.html")
      .patch("sort", "name")
      .patch("showAll", true)
      .patch("onlyCrappyDeprecated", false)
      .patch("include", "src/**/*.ts")
      .patch("exclude", "dist/**")
      .patch("files", ["src/a.ts"])
      .patch("init", true)
      .patch("skipGitignore", true)
      .patch("quiet", true)
      .patch("reportJson", false)
      .patch("baselinePath", "base.json")
      .patch("updateBaseline", true)
      .patch("seed", false)
      .patch("targeting", targeting);
    expect(config.coveragePath).toBe("other.json");
    expect(config.format).toBe("v8");
    expect(config.threshold).toBe(12);
    expect(config.projectThreshold).toBe(4);
    expect(config.output).toBe("html");
    expect(config.outputFile).toBe("out.html");
    expect(config.sort).toBe("name");
    expect(config.showAll).toBe(true);
    expect(config.onlyCrappyDeprecated).toBe(false);
    expect(config.include).toBe("src/**/*.ts");
    expect(config.exclude).toBe("dist/**");
    expect(config.files).toEqual(["src/a.ts"]);
    expect(config.init).toBe(true);
    expect(config.skipGitignore).toBe(true);
    expect(config.quiet).toBe(true);
    expect(config.reportJson).toBe(false);
    expect(config.baselinePath).toBe("base.json");
    expect(config.updateBaseline).toBe(true);
    expect(config.seed).toBe(false);
    expect(config.targeting).toBe(targeting);
    expect(targeting.filesFlags).toEqual(["src/a.ts"]);
    expect(targeting.filesFromPaths).toEqual([]);
    expect(targeting.filesFromPresent).toBe(false);
    expect(targeting.filesFromEmpty).toBe(false);
    expect(targeting.legacyFiles).toEqual([]);
    expect(targeting.legacyPresent).toBe(false);
    expect(targeting.renamesFrom).toBeUndefined();
    expect(targeting.renamePairs).toEqual([]);
  });

  test("empty and legacy targeting leave file-from flags off", () => {
    const empty = FileTargeting.empty();
    expect(empty.filesFromPresent).toBe(false);
    expect(empty.filesFromEmpty).toBe(false);
    expect(empty.legacyPresent).toBe(false);
    const legacy = FileTargeting.legacy(["src/a.ts"]);
    expect(legacy.filesFromPresent).toBe(false);
    expect(legacy.filesFromEmpty).toBe(false);
    expect(legacy.legacyPresent).toBe(true);
    expect(FileTargeting.legacy([]).legacyPresent).toBe(false);
  });

  test("rejects a patch of the wrong type or an unknown key", () => {
    const config = sample();
    expect(() => config.patch("threshold", "12")).toThrow("number");
    expect(() => config.patch("quiet", "yes")).toThrow("boolean");
    expect(() => config.patch("coveragePath", 1)).toThrow("string");
    expect(() => config.patch("nope", true)).toThrow("unknown config patch");
  });
});
