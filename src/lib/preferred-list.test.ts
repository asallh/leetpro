import { describe, expect, it } from "vitest";
import { BLIND_75, GRIND_75, NEETCODE_150 } from "@/lib/data/problem-lists";
import {
  builtInListProblemIds,
  builtInPreferredId,
  isBuiltInListKey,
  parsePreferredListId,
} from "./preferred-list";

describe("preferred list ids", () => {
  it("round-trips every built-in list", () => {
    for (const key of ["blind75", "grind75", "neetcode150"] as const) {
      expect(parsePreferredListId(builtInPreferredId(key))).toEqual({ kind: "builtin", key });
    }
  });

  it("treats any other id as a custom list", () => {
    expect(parsePreferredListId("clx1abc23000008l4")).toEqual({ kind: "custom", id: "clx1abc23000008l4" });
  });

  it("returns null for nothing or an unknown built-in", () => {
    expect(parsePreferredListId(null)).toBeNull();
    expect(parsePreferredListId(undefined)).toBeNull();
    expect(parsePreferredListId("")).toBeNull();
    expect(parsePreferredListId("builtin:")).toBeNull();
    expect(parsePreferredListId("builtin:blind76")).toBeNull();
    expect(parsePreferredListId("builtin:toString")).toBeNull();
  });

  it("only accepts real built-in keys", () => {
    expect(isBuiltInListKey("neetcode150")).toBe(true);
    expect(isBuiltInListKey("constructor")).toBe(false);
  });

  it("gives each built-in list's problem ids in order", () => {
    expect(builtInListProblemIds("blind75")).toEqual(BLIND_75.map((p) => p.leetcodeId));
    expect(builtInListProblemIds("grind75")).toEqual(GRIND_75.map((p) => p.leetcodeId));
    expect(builtInListProblemIds("neetcode150")).toEqual(NEETCODE_150.map((p) => p.leetcodeId));
  });
});
