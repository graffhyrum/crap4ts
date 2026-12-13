import { describe, expect, test } from "bun:test";
import {
  gateStopCode,
  parseGateStop,
  parseStopInput,
  stopStatus,
} from "./stop";

describe("stop parsers", () => {
  test("padded completed status still runs", () => {
    expect(
      stopStatus(parseStopInput({ status: "completed ", loop_count: 0 })),
    ).toBe("completed");
  });

  test("parseGateStop accepts a report that matches the process exit", () => {
    const passed = JSON.stringify({
      version: 1,
      exit: 0,
      isFlagged: false,
      message: "gate passed",
    });
    expect(parseGateStop(passed, 0)).toEqual({
      exit: 0,
      message: "gate passed",
    });

    const flagged = JSON.stringify({
      version: 1,
      exit: 1,
      isFlagged: true,
      message: "gate flagged",
    });
    expect(parseGateStop(flagged, 1)).toEqual({
      exit: 1,
      message: "gate flagged",
    });

    const setup = JSON.stringify({
      version: 1,
      exit: 2,
      isFlagged: false,
      message: "coverage command is not allowed",
    });
    expect(gateStopCode(parseGateStop(setup, 2))).toBe(2);
  });

  test("parseGateStop rejects a report that is not a gate result", () => {
    const invalid = { exit: 2 as const, message: "gate did not return JSON" };
    expect(parseGateStop("not json", 1)).toEqual(invalid);
    expect(parseGateStop("null", 1)).toEqual(invalid);
    expect(parseGateStop("[]", 1)).toEqual(invalid);
    expect(
      parseGateStop(
        JSON.stringify({ version: 2, exit: 0, isFlagged: false, message: "x" }),
        0,
      ),
    ).toEqual(invalid);
    expect(
      parseGateStop(
        JSON.stringify({ version: 1, exit: 3, isFlagged: false, message: "x" }),
        3,
      ),
    ).toEqual(invalid);
    expect(
      parseGateStop(
        JSON.stringify({ version: 1, exit: 0, isFlagged: false, message: 1 }),
        0,
      ),
    ).toEqual(invalid);
    expect(
      parseGateStop(
        JSON.stringify({ version: 1, exit: 0, isFlagged: "no", message: "x" }),
        0,
      ),
    ).toEqual(invalid);
  });

  test("parseGateStop rejects a report that disagrees with the process", () => {
    const base = {
      version: 1,
      exit: 0,
      isFlagged: false,
      message: "gate passed",
    };
    expect(parseGateStop(JSON.stringify(base), 1)).toEqual({
      exit: 2,
      message: "gate process exit disagrees with the report",
    });
    expect(
      parseGateStop(JSON.stringify({ ...base, isFlagged: true }), 0),
    ).toEqual({
      exit: 2,
      message: "gate report disagrees with its exit code",
    });
    expect(
      parseGateStop(
        JSON.stringify({
          ...base,
          exit: 1,
          isFlagged: false,
          message: "gate flagged",
        }),
        1,
      ),
    ).toEqual({
      exit: 2,
      message: "gate report disagrees with its exit code",
    });
    expect(
      parseGateStop(JSON.stringify({ ...base, message: "bad; rm -rf /" }), 0),
    ).toEqual({
      exit: 0,
      message: "Fix the setup.",
    });
  });
  test("parseStopInput rejects a bad hook payload", () => {
    expect(() => parseStopInput([])).toThrow("bad stop input");
    expect(() => parseStopInput(null)).toThrow("bad stop input");
    expect(() => parseStopInput({ status: 1, loop_count: 0 })).toThrow(
      "bad stop input",
    );
    expect(() => parseStopInput({ status: "ok\n", loop_count: 0 })).toThrow(
      "bad stop input",
    );
    expect(() =>
      parseStopInput({ status: "completed", loop_count: -1 }),
    ).toThrow("bad stop input");
    expect(() =>
      parseStopInput({ status: "completed", loop_count: 1.5 }),
    ).toThrow("bad stop input");
  });
  test("a status longer than 32 characters is rejected", () => {
    expect(() =>
      parseStopInput({ status: "c".repeat(33), loop_count: 0 }),
    ).toThrow("bad stop input");
  });
  test("a status of 32 characters is accepted", () => {
    const status = "c".repeat(32);
    expect(stopStatus(parseStopInput({ status, loop_count: 0 }))).toBe(status);
  });
});
