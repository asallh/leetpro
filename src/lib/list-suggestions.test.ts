import { describe, expect, it } from "vitest";
import { suggestForList } from "./list-suggestions";

describe("suggestForList", () => {
  it("returns empty when no seeds are given", () => {
    expect(suggestForList([], new Set())).toEqual([]);
  });

  it("suggests problems in the same topic as seeds", () => {
    // LeetCode IDs 1 (Two Sum) and 49 (Group Anagrams) are in "Arrays & Hashing"
    const suggestions = suggestForList([1, 49], new Set());
    expect(suggestions.length).toBeGreaterThan(0);
    for (const s of suggestions) {
      expect(s.reason).toContain("Matches your list");
    }
  });

  it("excludes already-tracked problems", () => {
    const tracked = new Set([128]); // 128 = Longest Consecutive Sequence
    const suggestions = suggestForList([1, 49], tracked);
    expect(suggestions.every((s) => s.leetcodeId !== 128)).toBe(true);
  });

  it("excludes seed problems from suggestions", () => {
    const seeds = [1, 49];
    const suggestions = suggestForList(seeds, new Set());
    for (const id of seeds) {
      expect(suggestions.every((s) => s.leetcodeId !== id)).toBe(true);
    }
  });

  it("respects the limit parameter", () => {
    const suggestions = suggestForList([1, 49], new Set(), 3);
    expect(suggestions.length).toBeLessThanOrEqual(3);
  });
});
