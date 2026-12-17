import { describe, expect, it } from "vitest";
import { recommendNextAction } from "./recommendations";
import {
  MAX_IMPORT,
  collectProblems,
  extraCandidates,
  importedListName,
  parseListSource,
  titleToSlug,
  toImportedProblem,
} from "./leetcode-list-import";

describe("parseListSource", () => {
  it("reads a study plan link", () => {
    expect(parseListSource("https://leetcode.com/studyplan/top-interview-150/")).toEqual({
      kind: "studyplan",
      slug: "top-interview-150",
    });
    expect(parseListSource("leetcode.com/studyplan/leetcode-75")).toEqual({ kind: "studyplan", slug: "leetcode-75" });
  });

  it("reads a problem-list link, query string and all", () => {
    expect(parseListSource("https://leetcode.com/problem-list/abc123xy/?envType=x")).toEqual({
      kind: "favorite",
      slug: "abc123xy",
    });
  });

  it("ignores links to other sites", () => {
    expect(parseListSource("https://evil.example/studyplan/top-interview-150/")).toBeNull();
    expect(parseListSource("https://leetcode.com.evil.example/problems/two-sum/")).toBeNull();
  });

  it("collects pasted problem links in order, without repeats", () => {
    const paste = [
      "https://leetcode.com/problems/two-sum/description/",
      "https://leetcode.com/problems/valid-anagram/",
      "https://leetcode.com/problems/two-sum/",
    ].join("\n");
    expect(parseListSource(paste)).toEqual({ kind: "problems", slugs: ["two-sum", "valid-anagram"] });
  });

  it("reads numbered titles copied from a list page", () => {
    const paste = "1. Two Sum\n52.1%\nEasy\n50. Pow(x, n)   Medium\n3. Longest Substring Without Repeating Characters";
    expect(parseListSource(paste)).toEqual({
      kind: "problems",
      slugs: ["two-sum", "powx-n", "longest-substring-without-repeating-characters"],
    });
  });

  it("returns null when nothing points at a problem", () => {
    expect(parseListSource("")).toBeNull();
    expect(parseListSource("just some words")).toBeNull();
    expect(parseListSource("https://leetcode.com/studyplan/")).toBeNull();
  });

  it("caps a paste at the study list limit", () => {
    const paste = Array.from({ length: MAX_IMPORT + 20 }, (_, i) => `https://leetcode.com/problems/p-${i}/`).join("\n");
    const source = parseListSource(paste);
    expect(source?.kind === "problems" && source.slugs.length).toBe(MAX_IMPORT);
  });
});

describe("titleToSlug", () => {
  it("matches LeetCode's slugs", () => {
    expect(titleToSlug("Best Time to Buy and Sell Stock")).toBe("best-time-to-buy-and-sell-stock");
    expect(titleToSlug("Pow(x, n)")).toBe("powx-n");
  });
});

describe("toImportedProblem", () => {
  const q = {
    questionFrontendId: "88",
    title: "Merge Sorted Array",
    titleSlug: "merge-sorted-array",
    difficulty: "EASY",
    topicTags: [{ name: "Array" }, { name: "Two Pointers" }],
  };

  it("normalises a LeetCode question", () => {
    expect(toImportedProblem(q)).toEqual({
      leetcodeId: 88,
      title: "Merge Sorted Array",
      slug: "merge-sorted-array",
      difficulty: "easy",
      topics: ["Array", "Two Pointers"],
    });
  });

  it("rejects malformed questions", () => {
    expect(toImportedProblem(null)).toBeNull();
    expect(toImportedProblem({ ...q, questionFrontendId: "LCP 01" })).toBeNull();
    expect(toImportedProblem({ ...q, titleSlug: "../admin" })).toBeNull();
    expect(toImportedProblem({ ...q, difficulty: "Impossible" })).toBeNull();
    expect(toImportedProblem({ ...q, title: "" })).toBeNull();
  });
});

describe("collectProblems", () => {
  it("keeps list order and drops repeats and bad rows", () => {
    const qs = [
      { questionFrontendId: "2", title: "Add Two Numbers", titleSlug: "add-two-numbers", difficulty: "Medium" },
      null,
      { questionFrontendId: "1", title: "Two Sum", titleSlug: "two-sum", difficulty: "Easy" },
      { questionFrontendId: "2", title: "Add Two Numbers", titleSlug: "add-two-numbers", difficulty: "Medium" },
    ];
    expect(collectProblems(qs).map((p) => p.leetcodeId)).toEqual([2, 1]);
  });
});

describe("importedListName", () => {
  it("prefers LeetCode's name, else titles the slug", () => {
    expect(importedListName({ kind: "studyplan", slug: "top-interview-150" }, "Top Interview 150")).toBe("Top Interview 150");
    expect(importedListName({ kind: "studyplan", slug: "top-interview-150" })).toBe("Top Interview 150");
    expect(importedListName({ kind: "problems", slugs: ["two-sum"] })).toBe("Imported from LeetCode");
  });
});

describe("extraCandidates", () => {
  const row = (leetcodeId: number, title: string, topics: string[]) => ({
    id: `p-${leetcodeId}`,
    leetcodeId,
    title,
    difficulty: "easy" as const,
    url: `https://leetcode.com/problems/${titleToSlug(title)}/`,
    platform: "leetcode",
    topics,
    lists: [],
  });

  it("adds only list problems the catalog lacks, under a roadmap topic", () => {
    const rows = [row(88, "Merge Sorted Array", ["Array", "Two Pointers"]), row(1, "Two Sum", ["Array"]), row(999, "Not In List", [])];
    const out = extraCandidates([88, 1], rows);
    expect(out.map((c) => c.leetcodeId)).toEqual([88]);
    expect(out[0].topics[0]).toBe("Arrays & Hashing");
  });

  it("lets the trainer start on an imported problem", () => {
    const candidates = extraCandidates([88], [row(88, "Merge Sorted Array", ["Array"])]);
    const rec = recommendNextAction({ userProblems: [], attempts: [], candidates, now: new Date("2026-12-16") });
    expect(rec.newProblems[0]?.problem.title).toBe("Merge Sorted Array");
  });
});
