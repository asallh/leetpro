import { describe, expect, it } from "vitest";
import {
  type AttemptLike,
  type UserProblemLike,
  buildActivitySeries,
  buildDifficultyCounts,
  buildHelpBreakdown,
  buildRecallBands,
  buildResultBreakdown,
  buildReviewForecast,
  buildStatusCounts,
  buildTopicPerformance,
  buildWeeklyPerformance,
  compareWindows,
  computeStreak,
  formatDelta,
  formatMinutes,
  formatPct,
  summarizeAttempts,
} from "./dashboard-metrics";

const DAY = 86_400_000;
// A Tuesday at noon, local time.
const now = new Date(2026, 11, 8, 12, 0, 0);
const daysAgo = (d: number) => new Date(now.getTime() - d * DAY);

function attempt(over: Partial<AttemptLike> = {}): AttemptLike {
  return {
    date: now,
    confidence: 3,
    timeMinutes: 20,
    result: "solved_independently",
    helpUsed: "none",
    ...over,
    problem: { title: "Two Sum", difficulty: "easy", topics: ["Arrays & Hashing"], leetcodeId: 1, url: "", ...over.problem },
  };
}

function up(over: Partial<UserProblemLike> = {}): UserProblemLike {
  return {
    id: "u",
    status: "learning",
    totalAttempts: 1,
    lastAttemptDate: daysAgo(1),
    bestConfidence: 3,
    nextReviewDate: daysAgo(-3),
    reviewInterval: 7,
    ...over,
    problem: { title: "Two Sum", difficulty: "easy", topics: [], leetcodeId: 1, url: "", platform: "leetcode", ...over.problem },
  };
}

describe("computeStreak", () => {
  it("counts consecutive days ending today", () => {
    expect(computeStreak([now, daysAgo(1), daysAgo(2), daysAgo(4)], now)).toBe(3);
  });

  it("still counts a streak that ended yesterday, since today isn't over", () => {
    expect(computeStreak([daysAgo(1), daysAgo(2)], now)).toBe(2);
  });

  it("is zero once a full day is missed, or with no attempts", () => {
    expect(computeStreak([daysAgo(2), daysAgo(3)], now)).toBe(0);
    expect(computeStreak([], now)).toBe(0);
  });

  it("counts several attempts on one day once", () => {
    expect(computeStreak([now, now, daysAgo(1)], now)).toBe(2);
  });
});

describe("buildActivitySeries", () => {
  it("has one bucket per day ending today, and ignores attempts outside it", () => {
    const s = buildActivitySeries([attempt(), attempt({ confidence: 5 }), attempt({ date: daysAgo(40) })], now, 7);
    expect(s.series).toHaveLength(7);
    expect(s.series.at(-1)!.count).toBe(2);
    expect(s.series.at(-1)!.avgConfidence).toBe(4);
    expect(s.total).toBe(2);
    expect(s.activeDays).toBe(1);
    expect(s.max).toBe(2);
  });

  it("keeps max at least 1 so empty charts don't divide by zero", () => {
    expect(buildActivitySeries([], now, 7).max).toBe(1);
  });
});

describe("buildWeeklyPerformance", () => {
  it("buckets by Monday-start week, oldest first", () => {
    const monday = new Date(2026, 11, 7, 9);
    const lastSunday = new Date(2026, 11, 6, 23);
    const w = buildWeeklyPerformance(
      [
        attempt({ date: monday, result: "solved_independently", timeMinutes: 10 }),
        attempt({ date: now, result: "needed_solution", timeMinutes: null, confidence: 1 }),
        attempt({ date: lastSunday }),
      ],
      now,
      2,
    );
    expect(w.map((b) => b.label)).toEqual(["Nov 30", "Dec 7"]);
    expect(w[1]).toMatchObject({ attempts: 2, avgConfidence: 2, independenceRate: 0.5, avgTimeMinutes: 10 });
    expect(w[0].attempts).toBe(1);
  });

  it("reports nulls, not zeros, for an empty week", () => {
    expect(buildWeeklyPerformance([], now, 1)[0]).toMatchObject({
      attempts: 0,
      avgConfidence: null,
      independenceRate: null,
      avgTimeMinutes: null,
    });
  });
});

describe("result and help breakdowns", () => {
  it("counts each kind and its share, in a fixed order", () => {
    const r = buildResultBreakdown([attempt(), attempt(), attempt({ result: "could_not_solve" }), attempt({ result: "solved_with_hint" })]);
    expect(r.map((x) => [x.key, x.count, x.share])).toEqual([
      ["solved_independently", 2, 0.5],
      ["solved_with_hint", 1, 0.25],
      ["needed_solution", 0, 0],
      ["could_not_solve", 1, 0.25],
    ]);
    const h = buildHelpBreakdown([attempt({ helpUsed: "hint" }), attempt()]);
    expect(h.find((x) => x.key === "hint")!.share).toBe(0.5);
  });

  it("has null shares with no attempts", () => {
    expect(buildResultBreakdown([]).every((x) => x.share === null)).toBe(true);
  });
});

describe("buildRecallBands", () => {
  const count = (bands: ReturnType<typeof buildRecallBands>, key: string) => bands.find((b) => b.key === key)!.count;

  it("sorts problems into bands by estimated recall", () => {
    const bands = buildRecallBands(
      [
        up({ lastAttemptDate: daysAgo(10), reviewInterval: 7 }), // fading
        up({ lastAttemptDate: daysAgo(3), reviewInterval: 7 }), // ~86%: soft
        up({ lastAttemptDate: now, reviewInterval: 7 }), // holding
        up({ lastAttemptDate: null }), // unknown
      ],
      now,
    );
    expect([count(bands, "fading"), count(bands, "soft"), count(bands, "holding"), count(bands, "unknown")]).toEqual([1, 1, 1, 1]);
    expect(bands.find((b) => b.key === "fading")!.due).toBe(true);
  });

  it("counts a mastered problem as fading once its recall drops", () => {
    const bands = buildRecallBands(
      [up({ status: "mastered", lastAttemptDate: now }), up({ status: "mastered", lastAttemptDate: daysAgo(100), reviewInterval: 30 })],
      now,
    );
    expect(count(bands, "mastered")).toBe(1);
    expect(count(bands, "fading")).toBe(1);
  });
});

describe("status and difficulty counts", () => {
  it("counts each status and difficulty", () => {
    const rows = [up({ status: "mastered" }), up(), up({ problem: { difficulty: "hard" } as UserProblemLike["problem"] })];
    expect(buildStatusCounts(rows).find((s) => s.key === "learning")!.count).toBe(2);
    expect(buildDifficultyCounts(rows)).toEqual({ easy: 2, medium: 0, hard: 1 });
  });
});

describe("buildTopicPerformance", () => {
  it("ranks weakest topics first and needs two attempts to rank a topic", () => {
    const graph = { title: "g", difficulty: "medium" as const, topics: ["Graphs"], leetcodeId: 200, url: "" };
    const dp = { title: "d", difficulty: "medium" as const, topics: ["DP"], leetcodeId: 70, url: "" };
    const rows = buildTopicPerformance([
      attempt({ confidence: 5 }),
      attempt({ confidence: 4 }),
      attempt({ problem: graph, confidence: 2, helpUsed: "hint" }),
      attempt({ problem: graph, confidence: 2, result: "needed_solution" }),
      attempt({ problem: dp, confidence: 1 }),
    ]);
    expect(rows.map((r) => r.topic)).toEqual(["Graphs", "Arrays & Hashing"]);
    expect(rows[0]).toMatchObject({ attempts: 2, avgConfidence: 2, independenceRate: 0.5, helpRate: 0.5 });
  });

  it("files untagged attempts under Uncategorized", () => {
    const p = { title: "x", difficulty: "easy" as const, topics: [], leetcodeId: null, url: "" };
    expect(buildTopicPerformance([attempt({ problem: p }), attempt({ problem: p })])[0].topic).toBe("Uncategorized");
  });
});

describe("buildReviewForecast", () => {
  it("puts each review on its day and overdue ones on today", () => {
    const f = buildReviewForecast(
      [
        up({ nextReviewDate: daysAgo(3) }),
        up({ nextReviewDate: daysAgo(-2) }),
        up({ nextReviewDate: daysAgo(-30) }),
        up({ nextReviewDate: null }),
      ],
      now,
    );
    expect(f.forecast).toHaveLength(14);
    expect(f.forecast[0].count).toBe(1);
    expect(f.forecast[2].count).toBe(1);
    expect(f.dueNow).toBe(1);
    expect(f.max).toBe(1);
  });
});

describe("summaries and comparisons", () => {
  it("summarizes all attempts and the recent window", () => {
    const all = [attempt({ timeMinutes: 30 }), attempt({ timeMinutes: null }), attempt({ timeMinutes: 10, result: "could_not_solve", confidence: 1 })];
    const s = summarizeAttempts(all, all.slice(1));
    expect(s).toEqual({
      totalAttempts: 3,
      windowAttempts: 2,
      avgConfidence: 2,
      independenceRate: 0.5,
      totalTimeMinutes: 40,
      avgTimeMinutes: 10,
    });
  });

  it("compares two windows, with null deltas when one is empty", () => {
    expect(compareWindows([attempt({ confidence: 4 })], [attempt({ confidence: 2, result: "needed_solution" })])).toEqual({
      confidenceDelta: 2,
      independenceDelta: 1,
      attemptDelta: 0,
    });
    expect(compareWindows([attempt()], [])).toEqual({ confidenceDelta: null, independenceDelta: null, attemptDelta: 1 });
  });
});

describe("formatters", () => {
  it("formats deltas with a sign", () => {
    expect(formatDelta(0.5)).toBe("+0.5");
    expect(formatDelta(-1.25, 1)).toBe("-1.3");
    expect(formatDelta(null)).toBe("—");
    expect(formatDelta(Number.NaN)).toBe("—");
    expect(formatDelta(0.1, 0, "%")).toBe("0%");
  });

  it("doesn't show a negative zero for a tiny drop", () => {
    expect(formatDelta(-0.04)).toBe("0.0");
    expect(formatDelta(0)).toBe("0.0");
  });

  it("formats percentages", () => {
    expect(formatPct(0.456)).toBe("46%");
    expect(formatPct(null)).toBe("—");
  });

  it("formats minutes and hours", () => {
    expect(formatMinutes(45.4)).toBe("45m");
    expect(formatMinutes(60)).toBe("1h");
    expect(formatMinutes(95)).toBe("1h 35m");
    expect(formatMinutes(null)).toBe("—");
  });

  it("never shows 60 minutes", () => {
    expect(formatMinutes(119.6)).toBe("2h");
    expect(formatMinutes(59.7)).toBe("1h");
  });
});
