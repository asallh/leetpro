import { describe, expect, it } from "vitest";
import { CATALOG } from "@/lib/data/catalog";
import { BLIND_75, GRIND_75, NEETCODE_150_IDS } from "@/lib/data/problem-lists";
import { TOPICS } from "@/lib/data/topics";
import {
  type AttemptLite,
  type TrackedLike,
  buildMemory,
  buildProgress,
  buildTopicMap,
  dueLabel,
  topicOf,
} from "./dashboard-insights";

const DAY = 86_400_000;
const now = new Date("2026-12-08T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * DAY);

let seq = 0;
function tracked(
  problem: Partial<TrackedLike["problem"]> & { leetcodeId: number | null; title: string },
  over: Partial<Omit<TrackedLike, "problem">> = {},
): TrackedLike {
  const id = `t${++seq}`;
  return {
    id,
    problemId: `p-${problem.leetcodeId ?? problem.title}`,
    bestConfidence: 4,
    lastAttemptDate: daysAgo(1),
    nextReviewDate: daysAgo(-6),
    reviewInterval: 7,
    ...over,
    problem: { topics: [], difficulty: "easy", url: "https://leetcode.com/x", ...problem },
  };
}

const twoSum = { leetcodeId: 1, title: "Two Sum" };
const validParens = { leetcodeId: 20, title: "Valid Parentheses" };
const climbing = { leetcodeId: 70, title: "Climbing Stairs" };

describe("topicOf", () => {
  it("uses the curated category for a known LeetCode id, ignoring LeetCode's own tags", () => {
    expect(topicOf({ leetcodeId: 1, topics: ["Array", "Hash Table"] })).toBe("Arrays & Hashing");
  });

  it("folds Grind 75 category names into roadmap topics", () => {
    expect(topicOf({ leetcodeId: null, topics: ["Binary Tree"] })).toBe("Trees");
    expect(topicOf({ leetcodeId: null, topics: ["Dynamic Programming"] })).toBe("1-D Dynamic Programming");
  });

  it("looks past a list name to the title, then to the next real tag", () => {
    expect(topicOf({ leetcodeId: null, topics: ["NeetCode 150"], title: "valid parentheses" })).toBe("Stack");
    expect(topicOf({ leetcodeId: null, topics: ["Blind 75", "Graph"], title: "Not In Catalog" })).toBe("Graphs");
    expect(topicOf({ leetcodeId: null, topics: ["Grind 75"] })).toBe("Uncategorized");
  });

  it("is Uncategorized with no id and no tags", () => {
    expect(topicOf({ leetcodeId: null, topics: [] })).toBe("Uncategorized");
  });

  it("puts every curated problem on a roadmap topic", () => {
    const topics = new Set<string>(TOPICS);
    expect(CATALOG.filter((p) => !topics.has(topicOf(p))).map((p) => p.title)).toEqual([]);
  });
});

describe("buildProgress", () => {
  it("counts solved at best confidence 3+ and splits them by difficulty", () => {
    const rows = [
      tracked({ ...twoSum, difficulty: "easy" }, { bestConfidence: 3 }),
      tracked({ ...validParens, difficulty: "easy" }, { bestConfidence: 2 }),
      tracked({ leetcodeId: 4, title: "Median of Two Sorted Arrays", difficulty: "hard" }, { bestConfidence: 5 }),
      tracked({ leetcodeId: null, title: "Custom" }, { bestConfidence: null }),
    ];
    const p = buildProgress(rows, [], now);
    expect(p.solved).toBe(2);
    expect(p.attempted).toBe(4);
    expect(p.byDifficulty).toEqual({ easy: 1, medium: 0, hard: 1 });
  });

  it("reports list progress against each list's own problems", () => {
    const p = buildProgress([tracked(twoSum), tracked(validParens, { bestConfidence: 1 })], [], now);
    const blind = p.lists.find((l) => l.name === "Blind 75")!;
    expect(blind.total).toBe(BLIND_75.length);
    expect(blind.solved).toBe(1);
    expect(blind.attempted).toBe(2);
    expect(p.lists.find((l) => l.name === "Grind 75")!.total).toBe(GRIND_75.length);
    expect(p.lists.find((l) => l.name === "NeetCode 150")!.total).toBe(NEETCODE_150_IDS.length);
  });

  it("has no pace or finish date without attempts", () => {
    const p = buildProgress([], [], now);
    expect(p.perWeek).toBe(0);
    expect(p.lists.every((l) => l.finishDate === null)).toBe(true);
  });

  it("paces new problems per week over the last 28 days, counting each problem once", () => {
    const attempts: AttemptLite[] = [];
    // 8 new problems in the last 28 days; one of them attempted twice.
    for (let i = 0; i < 8; i++) attempts.push({ problemId: `p${i}`, date: daysAgo(i * 3), confidence: 3 });
    attempts.push({ problemId: "p0", date: daysAgo(1), confidence: 4 });
    // An old problem, first seen 60 days ago, doesn't count towards pace.
    attempts.push({ problemId: "old", date: daysAgo(60), confidence: 4 });
    const p = buildProgress([], attempts, now);
    expect(p.perWeek).toBeCloseTo((8 / 28) * 7, 10);
  });

  it("uses at least a week of history so day one doesn't inflate the pace", () => {
    const attempts: AttemptLite[] = [
      { problemId: "a", date: now, confidence: 3 },
      { problemId: "b", date: now, confidence: 3 },
    ];
    expect(buildProgress([], attempts, now).perWeek).toBeCloseTo(2, 10);
  });

  it("projects a finish date from the pace, and none once a list is done", () => {
    const attempts: AttemptLite[] = Array.from({ length: 7 }, (_, i) => ({
      problemId: `p${i}`,
      date: daysAgo(i),
      confidence: 3,
    }));
    const p = buildProgress([tracked(twoSum)], attempts, now);
    const blind = p.lists.find((l) => l.name === "Blind 75")!;
    // 7 a week → one a day, so the 74 left take 74 days.
    expect(blind.finishDate).toEqual(new Date(new Date(now).setHours(0, 0, 0, 0) + 74 * DAY));

    const all = BLIND_75.map((b) => tracked({ leetcodeId: b.leetcodeId, title: b.title }));
    const done = buildProgress(all, attempts, now).lists.find((l) => l.name === "Blind 75")!;
    expect(done.solved).toBe(BLIND_75.length);
    expect(done.finishDate).toBeNull();
  });
});

describe("buildTopicMap", () => {
  it("has a row per roadmap topic and a cell per curated problem when nothing is tracked", () => {
    const rows = buildTopicMap([], [], now);
    expect(rows.map((r) => r.topic)).toEqual([...TOPICS]);
    expect(rows.reduce((n, r) => n + r.cells.length, 0)).toBe(CATALOG.length);
    expect(rows.every((r) => r.verdict === "Not started" && r.avgConfidence === null)).toBe(true);
  });

  it("colours a cell fading once recall drops below the review threshold", () => {
    const rows = buildTopicMap([tracked(validParens, { lastAttemptDate: daysAgo(10), reviewInterval: 7 })], [], now);
    const stack = rows.find((r) => r.topic === "Stack")!;
    expect(stack.cells.find((c) => c.title === "Valid Parentheses")!.state).toBe("fading");
    expect(stack.fading).toBe(1);
    expect(stack.verdict).toBe("Review");
  });

  it("marks solved and attempted cells by best confidence", () => {
    const rows = buildTopicMap(
      [tracked(twoSum, { bestConfidence: 3 }), tracked({ leetcodeId: 217, title: "Contains Duplicate" }, { bestConfidence: 2 })],
      [],
      now,
    );
    const arrays = rows.find((r) => r.topic === "Arrays & Hashing")!;
    expect(arrays.cells.find((c) => c.title === "Two Sum")!.state).toBe("solved");
    expect(arrays.cells.find((c) => c.title === "Contains Duplicate")!.state).toBe("attempted");
    expect(arrays.attempted).toBe(2);
    expect(arrays.solved).toBe(1);
  });

  it("adds tracked problems outside the catalog as extra cells", () => {
    const custom = tracked({ leetcodeId: 99999, title: "Some Stack Problem", topics: ["Stack"] });
    const stack = buildTopicMap([custom], [], now).find((r) => r.topic === "Stack")!;
    expect(stack.extra).toBe(1);
    expect(stack.cells.at(-1)).toEqual({ title: "Some Stack Problem", state: "solved" });
  });

  it("averages confidence over every attempt in the topic and picks a verdict", () => {
    const a = tracked(twoSum);
    const b = tracked({ leetcodeId: 217, title: "Contains Duplicate" });
    const verdictFor = (confidences: number[]) => {
      const attempts = confidences.map((c, i) => ({ problemId: i % 2 ? b.problemId : a.problemId, date: daysAgo(1), confidence: c }));
      return buildTopicMap([a, b], attempts, now).find((r) => r.topic === "Arrays & Hashing")!;
    };
    expect(verdictFor([4, 5, 4]).avgConfidence).toBeCloseTo(13 / 3, 10);
    expect(verdictFor([4, 5, 4]).verdict).toBe("Solid");
    expect(verdictFor([2, 2]).verdict).toBe("Shaky");
    expect(verdictFor([3, 3]).verdict).toBe("Building");
  });

  it("needs two solved problems before calling a topic Solid", () => {
    const a = tracked(twoSum);
    const row = buildTopicMap([a], [{ problemId: a.problemId, date: daysAgo(1), confidence: 5 }], now).find(
      (r) => r.topic === "Arrays & Hashing",
    )!;
    expect(row.verdict).toBe("Building");
  });

  it("ignores attempts for problems that aren't tracked", () => {
    const rows = buildTopicMap([], [{ problemId: "gone", date: daysAgo(1), confidence: 1 }], now);
    expect(rows.every((r) => r.avgConfidence === null)).toBe(true);
  });
});

describe("buildMemory", () => {
  it("skips problems with no schedule and sorts by due date, then lowest recall", () => {
    const later = tracked(climbing, { nextReviewDate: daysAgo(-5) });
    const soonStrong = tracked(twoSum, { nextReviewDate: daysAgo(-2), lastAttemptDate: daysAgo(0), reviewInterval: 7 });
    const soonWeak = tracked(validParens, { nextReviewDate: daysAgo(-2), lastAttemptDate: daysAgo(5), reviewInterval: 7 });
    const unscheduled = tracked({ leetcodeId: 217, title: "Contains Duplicate" }, { nextReviewDate: null });
    const m = buildMemory([later, soonStrong, soonWeak, unscheduled], now);
    expect(m.items.map((i) => i.title)).toEqual(["Valid Parentheses", "Two Sum", "Climbing Stairs"]);
    expect(m.items[0].daysUntilDue).toBe(2);
  });

  it("counts fading problems apart from the ones due this week", () => {
    const fading = tracked(twoSum, { lastAttemptDate: daysAgo(20), nextReviewDate: daysAgo(13), reviewInterval: 7 });
    const dueSoon = tracked(validParens, { nextReviewDate: daysAgo(-3) });
    const dueLater = tracked(climbing, { nextReviewDate: daysAgo(-20), reviewInterval: 30 });
    const m = buildMemory([fading, dueSoon, dueLater], now);
    expect(m.fading).toBe(1);
    expect(m.dueThisWeek).toBe(1);
    expect(m.items.find((i) => i.title === "Two Sum")!.fading).toBe(true);
  });

  it("averages recall, and is null with nothing scheduled", () => {
    expect(buildMemory([], now).averageRecall).toBeNull();
    const m = buildMemory([tracked(twoSum, { lastAttemptDate: now })], now);
    expect(m.averageRecall).toBe(1);
  });
});

describe("dueLabel", () => {
  it("reads naturally for each case", () => {
    expect(dueLabel({ daysUntilDue: 3, fading: true })).toBe("Review now");
    expect(dueLabel({ daysUntilDue: -1, fading: false })).toBe("Review now");
    expect(dueLabel({ daysUntilDue: 0, fading: false })).toBe("Due today");
    expect(dueLabel({ daysUntilDue: 1, fading: false })).toBe("Due tomorrow");
    expect(dueLabel({ daysUntilDue: 9, fading: false })).toBe("Due in 9 days");
  });
});
