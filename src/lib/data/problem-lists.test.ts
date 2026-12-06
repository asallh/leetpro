import { describe, expect, it } from "vitest";
import { BLIND_75, NEETCODE_150, NEETCODE_150_IDS, listProblemUrl } from "./problem-lists";
import { CATALOG } from "./catalog";
import { TOPICS } from "./topics";

describe("NEETCODE_150", () => {
  it("has 150 unique problems", () => {
    expect(NEETCODE_150).toHaveLength(150);
    expect(new Set(NEETCODE_150_IDS).size).toBe(150);
  });

  it("files every problem under a roadmap topic", () => {
    const topics = new Set<string>(TOPICS);
    for (const p of NEETCODE_150) expect(topics.has(p.category)).toBe(true);
  });

  it("puts every problem in the catalog, tagged neetcode150", () => {
    const byId = new Map(CATALOG.map((p) => [p.leetcodeId, p]));
    for (const id of NEETCODE_150_IDS) {
      expect(byId.get(id)?.lists).toContain("neetcode150");
    }
  });
});

describe("NeetCode slugs", () => {
  it("gives every NeetCode 150 problem its own NeetCode slug", () => {
    const slugs = NEETCODE_150.map((p) => p.neetcodeSlug);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(slugs).size).toBe(150);
  });

  it("uses NeetCode's slug, not LeetCode's, where they differ", () => {
    const twoSum = NEETCODE_150.find((p) => p.leetcodeId === 1)!;
    expect(twoSum.neetcodeSlug).toBe("two-integer-sum");
  });
});

describe("listProblemUrl", () => {
  const twoSum = NEETCODE_150.find((p) => p.leetcodeId === 1)!;

  it("links to neetcode.io when NeetCode links are wanted", () => {
    expect(listProblemUrl(twoSum, true)).toBe("https://neetcode.io/problems/two-integer-sum");
  });

  it("links to leetcode.com otherwise", () => {
    expect(listProblemUrl(twoSum, false)).toBe("https://leetcode.com/problems/two-sum/");
  });

  it("falls back to leetcode.com when the problem has no NeetCode slug", () => {
    const p = BLIND_75.find((p) => p.leetcodeId === 1)!;
    expect(listProblemUrl(p, true)).toBe("https://leetcode.com/problems/two-sum/");
  });
});
