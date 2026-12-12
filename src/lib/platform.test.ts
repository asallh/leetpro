import { describe, expect, it } from "vitest";
import {
  lastAttemptPlatform,
  neetcodeRowLeetcodeId,
  pickExistingProblem,
  planDuplicateMerges,
  platformLabel,
  titleKey,
} from "./platform";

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
  it("folds a retitled NeetCode row into its LeetCode row by NeetCode slug (issue #44)", () => {
    expect(
      planDuplicateMerges([
        { id: "lc", title: "Kth Largest Element in a Stream", platform: "leetcode", leetcodeId: 703 },
        {
          id: "nc",
          title: "Kth Largest Integer in a Stream",
          platform: "neetcode",
          leetcodeId: null,
          slug: "kth-largest-integer-in-a-stream",
        },
      ]),
    ).toEqual([{ fromId: "nc", intoId: "lc" }]);
  });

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

  it("folds titles that differ only in punctuation", () => {
    expect(
      planDuplicateMerges([
        { id: "lc", title: "Implement Trie (Prefix Tree)", platform: "leetcode", leetcodeId: 208 },
        { id: "nc", title: "Implement Trie Prefix Tree", platform: "neetcode", leetcodeId: null },
      ]),
    ).toEqual([{ fromId: "nc", intoId: "lc" }]);
  });

  it("skips titles with no ASCII letters or digits", () => {
    expect(
      planDuplicateMerges([
        { id: "lc", title: "两数之和", platform: "leetcode", leetcodeId: 1 },
        { id: "nc", title: "两数之和", platform: "neetcode", leetcodeId: null },
      ]),
    ).toEqual([]);
  });

  it("merges every NeetCode twin, and a numbered row beats an unnumbered one", () => {
    expect(
      planDuplicateMerges([
        { id: "lcx", title: "Two Sum", platform: "leetcode", leetcodeId: null },
        { id: "lc", title: "Two Sum", platform: "leetcode", leetcodeId: 1 },
        { id: "nc1", title: "Two Sum", platform: "neetcode", leetcodeId: null },
        { id: "nc2", title: "two-sum", platform: "neetcode", leetcodeId: null },
      ]),
    ).toEqual([
      { fromId: "nc1", intoId: "lc" },
      { fromId: "nc2", intoId: "lc" },
    ]);
  });
});

describe("neetcodeRowLeetcodeId", () => {
  it("keeps a row's own number", () => {
    expect(neetcodeRowLeetcodeId({ leetcodeId: 1, slug: "kth-largest-integer-in-a-stream" })).toBe(1);
  });

  it("maps a NeetCode 150 slug to its LeetCode number", () => {
    expect(neetcodeRowLeetcodeId({ leetcodeId: null, slug: "kth-largest-integer-in-a-stream" })).toBe(703);
  });

  it("is null for a NeetCode-only slug", () => {
    expect(neetcodeRowLeetcodeId({ leetcodeId: null, slug: "some-neetcode-original" })).toBeNull();
    expect(neetcodeRowLeetcodeId({ leetcodeId: null })).toBeNull();
  });
});

describe("pickExistingProblem", () => {
  it("prefers the row with the page's own slug", () => {
    const rows = [
      { id: "nc", slug: "kth-largest-integer-in-a-stream" },
      { id: "lc", slug: "kth-largest-element-in-a-stream" },
    ];
    expect(pickExistingProblem(rows, "kth-largest-element-in-a-stream")?.id).toBe("lc");
  });

  it("falls back to the NeetCode row that holds the number", () => {
    const rows = [{ id: "nc", slug: "kth-largest-integer-in-a-stream" }];
    expect(pickExistingProblem(rows, "kth-largest-element-in-a-stream")?.id).toBe("nc");
  });

  it("is null when nothing matches", () => {
    expect(pickExistingProblem([], "two-sum")).toBeNull();
  });
});
