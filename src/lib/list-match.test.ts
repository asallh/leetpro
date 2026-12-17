import { describe, expect, it } from "vitest";
import { NEETCODE_150, NEETCODE_150_IDS } from "@/lib/data/problem-lists";
import { buildProgress } from "@/lib/dashboard-insights";
import { listLeetcodeId, listTitleKeys } from "@/lib/list-match";

describe("listLeetcodeId", () => {
  it("keeps a problem's own number", () => {
    expect(listLeetcodeId({ leetcodeId: 703, slug: "kth-largest-element-in-a-stream", title: "x" })).toBe(703);
  });

  // Issue #44: Kth Largest Element in a Stream logged from NeetCode before the
  // number was looked up never lit up on the NeetCode 150 map.
  it("matches a NeetCode row saved without a number by its slug", () => {
    expect(
      listLeetcodeId({ leetcodeId: null, slug: "kth-largest-integer-in-a-stream", title: "Kth Largest Integer in a Stream" })
    ).toBe(703);
  });

  it("matches by any title the problem goes by on LeetCode or NeetCode", () => {
    expect(listLeetcodeId({ leetcodeId: null, slug: "custom", title: "Kth Largest Element in a Stream" })).toBe(703);
    expect(listLeetcodeId({ leetcodeId: null, slug: "custom", title: "Kth Largest Integer in a Stream" })).toBe(703);
    expect(listLeetcodeId({ leetcodeId: null, title: "Islands and Treasure" })).toBe(286);
    expect(listLeetcodeId({ leetcodeId: null, title: "Rotting Fruit" })).toBe(994);
    expect(listLeetcodeId({ leetcodeId: null, title: "Two Integer Sum" })).toBe(1);
  });

  it("matches every NeetCode 150 problem by its NeetCode slug and its title", () => {
    for (const p of NEETCODE_150) {
      expect(listLeetcodeId({ leetcodeId: null, slug: p.neetcodeSlug, title: "?" })).toBe(p.leetcodeId);
      expect(listLeetcodeId({ leetcodeId: null, title: p.title })).toBe(p.leetcodeId);
    }
  });

  it("never gives one name to two problems", () => {
    // Each key is added once (first wins); a second problem with the same
    // name would be silently unreachable. Check no list title is shadowed.
    const keys = listTitleKeys();
    for (const p of NEETCODE_150) expect(keys.get(p.title.toLowerCase().replace(/[^a-z0-9]+/g, ""))).toBe(p.leetcodeId);
  });

  it("returns null for a problem on no list", () => {
    expect(listLeetcodeId({ leetcodeId: null, slug: "some-neetcode-only-problem", title: "Something Else" })).toBeNull();
    expect(listLeetcodeId({ leetcodeId: null })).toBeNull();
  });
});

describe("NeetCode 150 progress with an unnumbered NeetCode row", () => {
  it("counts the problem as solved", () => {
    const tracked = [
      {
        id: "up1",
        problemId: "p1",
        bestConfidence: 4,
        lastAttemptDate: new Date("2026-12-10"),
        nextReviewDate: null,
        reviewInterval: 7,
        problem: {
          leetcodeId: null,
          slug: "kth-largest-integer-in-a-stream",
          title: "Kth Largest Integer in a Stream",
          topics: [],
          difficulty: "easy" as const,
          url: "https://neetcode.io/problems/kth-largest-integer-in-a-stream",
        },
      },
    ];
    const { lists } = buildProgress(tracked, [], new Date("2026-12-12"));
    const nc = lists.find((l) => l.name === "NeetCode 150")!;
    expect(nc.total).toBe(NEETCODE_150_IDS.length);
    expect(nc.solved).toBe(1);
    expect(nc.attempted).toBe(1);
  });
});
