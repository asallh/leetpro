import { describe, expect, it } from "vitest";
import {
  displayProblemTitle,
  identityRepair,
  isPlaceholderTitle,
  placeholderNumber,
  planIdentityMerges,
  problemIdentityKey,
  resolveProblemIdentity,
  withoutUniqueFields,
} from "./problem-identity";

describe("placeholderNumber / isPlaceholderTitle", () => {
  it("reads the number out of stand-in titles", () => {
    expect(placeholderNumber("LeetCode 684")).toBe(684);
    expect(placeholderNumber("leetcode #684")).toBe(684);
    expect(placeholderNumber("LC684")).toBe(684);
    expect(placeholderNumber("684")).toBe(684);
    expect(placeholderNumber("684. Redundant Connection")).toBeNull();
    expect(placeholderNumber("Redundant Connection")).toBeNull();
    expect(placeholderNumber("3Sum")).toBeNull();
  });

  it("treats empty titles and raw slugs as stand-ins, real names as not", () => {
    expect(isPlaceholderTitle("LeetCode 684")).toBe(true);
    expect(isPlaceholderTitle("")).toBe(true);
    expect(isPlaceholderTitle("redundant-connection", "redundant-connection")).toBe(true);
    expect(isPlaceholderTitle("Redundant Connection", "redundant-connection")).toBe(false);
    expect(isPlaceholderTitle("3Sum", "3sum")).toBe(false);
  });
});

describe("resolveProblemIdentity", () => {
  it("gives a stand-in title its real name and number (issue #54)", () => {
    expect(resolveProblemIdentity({ slug: "leetcode-684", title: "LeetCode 684", platform: "leetcode" })).toEqual({
      leetcodeId: 684,
      title: "Redundant Connection",
    });
  });

  it("finds the same identity from every identifier", () => {
    const want = { leetcodeId: 684, title: "Redundant Connection" };
    // LeetCode GraphQL
    expect(
      resolveProblemIdentity({ slug: "redundant-connection", title: "Redundant Connection", leetcodeId: 684, platform: "leetcode" }),
    ).toEqual(want);
    // LeetCode DOM fallback with the number in the heading
    expect(resolveProblemIdentity({ slug: "redundant-connection", title: "684. Redundant Connection", platform: "leetcode" })).toEqual(
      want,
    );
    // NeetCode page: no number, so it comes from the NeetCode slug
    expect(resolveProblemIdentity({ slug: "redundant-connection", title: "Redundant Connection", platform: "neetcode" })).toEqual(want);
    // Only the slug is known
    expect(resolveProblemIdentity({ slug: "redundant-connection", title: "redundant-connection", platform: "leetcode" })).toEqual(want);
  });

  it("keeps a real title it can't place, and the number it was given", () => {
    expect(resolveProblemIdentity({ slug: "some-new-problem", title: "Some New Problem", leetcodeId: 3999, platform: "leetcode" })).toEqual(
      { leetcodeId: 3999, title: "Some New Problem" },
    );
    expect(resolveProblemIdentity({ slug: "some-new-problem", title: "Some New Problem", platform: "leetcode" })).toEqual({
      leetcodeId: null,
      title: "Some New Problem",
    });
  });

  it("writes an unknown problem's slug as words when the title is a stand-in", () => {
    expect(resolveProblemIdentity({ slug: "some-new-problem", title: "LeetCode 3999", platform: "leetcode" })).toEqual({
      leetcodeId: 3999,
      title: "Some New Problem",
    });
  });
});

describe("displayProblemTitle", () => {
  it("shows the real name for a stored stand-in row", () => {
    expect(displayProblemTitle({ title: "LeetCode 684", slug: "leetcode-684", leetcodeId: 684 })).toBe("Redundant Connection");
    expect(displayProblemTitle({ title: "LeetCode 684", slug: "leetcode-684", leetcodeId: null })).toBe("Redundant Connection");
  });

  it("leaves real titles alone, including NeetCode's own names", () => {
    expect(displayProblemTitle({ title: "Redundant Connection", slug: "redundant-connection", leetcodeId: 684 })).toBe(
      "Redundant Connection",
    );
    expect(displayProblemTitle({ title: "Kth Largest Integer in a Stream", slug: "kth-largest-integer-in-a-stream", leetcodeId: 703 })).toBe(
      "Kth Largest Integer in a Stream",
    );
  });
});

describe("problemIdentityKey / planIdentityMerges", () => {
  const seedStandIn = { id: "seed", title: "LeetCode 684", slug: "leetcode-684", platform: "leetcode", leetcodeId: 684 };
  const neetcodeRow = { id: "nc", title: "Redundant Connection", slug: "redundant-connection", platform: "neetcode", leetcodeId: null };

  it("gives the seed stand-in and the NeetCode row the same key", () => {
    expect(problemIdentityKey(seedStandIn)).toBe("#684");
    expect(problemIdentityKey(neetcodeRow)).toBe("#684");
  });

  it("folds the reporter's two rows into the LeetCode row (issue #54)", () => {
    expect(planIdentityMerges([seedStandIn, neetcodeRow])).toEqual([{ fromId: "nc", intoId: "seed" }]);
  });

  it("prefers a numbered row, then a real title, among LeetCode rows", () => {
    const unnumbered = { id: "a", title: "Redundant Connection", slug: "redundant-connection", platform: "leetcode", leetcodeId: null };
    expect(planIdentityMerges([unnumbered, seedStandIn])).toEqual([{ fromId: "a", intoId: "seed" }]);
  });

  it("never merges different problems or rows it can't identify", () => {
    expect(
      planIdentityMerges([
        seedStandIn,
        { id: "b", title: "Redundant Connection II", slug: "redundant-connection-ii", platform: "leetcode", leetcodeId: 685 },
        { id: "c", title: "", slug: "x", platform: "leetcode", leetcodeId: null },
        { id: "d", title: "", slug: "y", platform: "leetcode", leetcodeId: null },
      ]),
    ).toEqual([]);
  });
});

describe("identityRepair", () => {
  it("restores a seed stand-in row from the curated lists", () => {
    expect(
      identityRepair({
        title: "LeetCode 684",
        slug: "leetcode-684",
        url: "https://leetcode.com/problems/leetcode-684/",
        platform: "leetcode",
        leetcodeId: 684,
        difficulty: "medium",
        topics: ["Unknown"],
      }),
    ).toEqual({
      title: "Redundant Connection",
      topics: ["Graphs"],
      slug: "redundant-connection",
      url: "https://leetcode.com/problems/redundant-connection/",
    });
  });

  it("numbers a NeetCode row and leaves its title alone", () => {
    expect(
      identityRepair({
        title: "Redundant Connection",
        slug: "redundant-connection",
        url: "https://neetcode.io/problems/redundant-connection",
        platform: "neetcode",
        leetcodeId: null,
        difficulty: "medium",
        topics: [],
      }),
    ).toEqual({ leetcodeId: 684 });
  });

  it("changes nothing on a row that is already right", () => {
    expect(
      identityRepair({
        title: "Redundant Connection",
        slug: "redundant-connection",
        url: "https://leetcode.com/problems/redundant-connection/",
        platform: "leetcode",
        leetcodeId: 684,
        difficulty: "medium",
        topics: ["Graph"],
      }),
    ).toBeNull();
  });

  it("drops the fields another row may hold when retrying", () => {
    expect(withoutUniqueFields({ title: "X", slug: "x", url: "u", leetcodeId: 1 })).toEqual({ title: "X" });
    expect(withoutUniqueFields({ slug: "x", leetcodeId: 1 })).toBeNull();
  });
});
