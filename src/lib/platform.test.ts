import { describe, expect, it } from "vitest";
import { lastAttemptPlatform, planDuplicateMerges, platformLabel, titleKey } from "./platform";

describe("titleKey", () => {
  it("ignores case and punctuation", () => {
    expect(titleKey("Two Sum")).toBe(titleKey("two-sum"));
    expect(titleKey("Implement Trie (Prefix Tree)")).toBe("implementtrieprefixtree");
  });
});

describe("platformLabel", () => {
  it("names known platforms and nothing else", () => {
    expect(platformLabel("neetcode")).toBe("NeetCode");
    expect(platformLabel("leetcode")).toBe("LeetCode");
    expect(platformLabel(null)).toBeNull();
    expect(platformLabel("other")).toBeNull();
  });
});

describe("lastAttemptPlatform", () => {
  const d = (s: string) => new Date(s);

  it("returns the platform of the latest attempt", () => {
    expect(
      lastAttemptPlatform([
        { date: d("2026-11-19"), createdAt: d("2026-11-19"), platform: "leetcode" },
        { date: d("2026-12-02"), createdAt: d("2026-12-02"), platform: "neetcode" },
      ]),
    ).toBe("neetcode");
  });

  it("breaks a date tie by creation time", () => {
    expect(
      lastAttemptPlatform([
        { date: d("2026-12-02"), createdAt: d("2026-12-02T10:00Z"), platform: "neetcode" },
        { date: d("2026-12-02"), createdAt: d("2026-12-02T09:00Z"), platform: "leetcode" },
      ]),
    ).toBe("neetcode");
  });

  it("is null when unknown or empty", () => {
    expect(lastAttemptPlatform([])).toBeNull();
    expect(lastAttemptPlatform([{ date: d("2026-12-02"), createdAt: d("2026-12-02"), platform: null }])).toBeNull();
  });
});

describe("planDuplicateMerges", () => {
  it("folds a NeetCode row into the LeetCode row with the same title", () => {
    expect(
      planDuplicateMerges([
        { id: "lc", title: "Two Sum", platform: "leetcode", leetcodeId: 1 },
        { id: "nc", title: "Two Sum", platform: "neetcode", leetcodeId: null },
      ]),
    ).toEqual([{ fromId: "nc", intoId: "lc" }]);
  });

  it("leaves NeetCode-only problems alone", () => {
    expect(
      planDuplicateMerges([
        { id: "lc", title: "Two Sum", platform: "leetcode", leetcodeId: 1 },
        { id: "nc", title: "Some NeetCode Original", platform: "neetcode", leetcodeId: null },
      ]),
    ).toEqual([]);
  });

  it("prefers the lowest problem number when titles collide", () => {
    expect(
      planDuplicateMerges([
        { id: "lc9", title: "Two Sum", platform: "leetcode", leetcodeId: 9 },
        { id: "lc1", title: "two sum", platform: "leetcode", leetcodeId: 1 },
        { id: "nc", title: "Two Sum", platform: "neetcode", leetcodeId: null },
      ]),
    ).toEqual([{ fromId: "nc", intoId: "lc1" }]);
  });
});
