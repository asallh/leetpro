import { describe, expect, it } from "vitest";
import { neetcodeUrl, problemLink, type LinkableProblem } from "./problem-link";

const d = (s: string) => new Date(s);
const attempt = (date: string, platform: string | null) => ({ date: d(date), createdAt: d(date), platform });

const twoSum: LinkableProblem = {
  url: "https://leetcode.com/problems/two-sum/",
  platform: "leetcode",
  leetcodeId: 1,
  neetcodeId: null,
};

describe("neetcodeUrl", () => {
  it("uses a NeetCode row's own link", () => {
    const row = { url: "https://neetcode.io/problems/foo", platform: "neetcode", leetcodeId: null, neetcodeId: null };
    expect(neetcodeUrl(row)).toBe("https://neetcode.io/problems/foo");
  });

  it("prefers the NeetCode slug stored on a LeetCode row", () => {
    expect(neetcodeUrl({ ...twoSum, neetcodeId: "stored-slug" })).toBe("https://neetcode.io/problems/stored-slug");
  });

  it("falls back to the NeetCode 150 slug for the problem number", () => {
    expect(neetcodeUrl(twoSum)).toBe("https://neetcode.io/problems/two-integer-sum");
  });

  it("is null when no NeetCode page is known", () => {
    expect(neetcodeUrl({ ...twoSum, leetcodeId: 99999 })).toBeNull();
    expect(neetcodeUrl({ ...twoSum, leetcodeId: null })).toBeNull();
  });
});

describe("problemLink", () => {
  it("links to NeetCode when the last attempt was solved there", () => {
    expect(problemLink(twoSum, [attempt("2026-12-01", "leetcode"), attempt("2026-12-05", "neetcode")])).toEqual({
      platform: "neetcode",
      url: "https://neetcode.io/problems/two-integer-sum",
    });
  });

  it("links to LeetCode when the last attempt was solved there", () => {
    expect(problemLink(twoSum, [attempt("2026-12-05", "leetcode"), attempt("2026-12-01", "neetcode")])).toEqual({
      platform: "leetcode",
      url: "https://leetcode.com/problems/two-sum/",
    });
  });

  it("skips attempts with no recorded site", () => {
    expect(problemLink(twoSum, [attempt("2026-12-01", "neetcode"), attempt("2026-12-05", null)]).platform).toBe(
      "neetcode",
    );
  });

  it("uses the row's own link when no site was recorded", () => {
    expect(problemLink(twoSum, [attempt("2026-12-05", null)])).toEqual({ platform: "leetcode", url: twoSum.url });
    expect(problemLink(twoSum, [])).toEqual({ platform: "leetcode", url: twoSum.url });
  });

  it("uses the row's own link when no NeetCode page is known", () => {
    const p = { ...twoSum, leetcodeId: 99999, url: "https://leetcode.com/problems/x/" };
    expect(problemLink(p, [attempt("2026-12-05", "neetcode")])).toEqual({ platform: "leetcode", url: p.url });
  });

  it("keeps a NeetCode-only row on NeetCode", () => {
    const row = { url: "https://neetcode.io/problems/foo", platform: "neetcode", leetcodeId: null, neetcodeId: null };
    expect(problemLink(row, [])).toEqual({ platform: "neetcode", url: row.url });
  });
});
