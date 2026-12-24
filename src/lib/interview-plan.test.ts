import { describe, expect, it } from "vitest";
import {
  MAX_PER_DAY,
  buildInterviewPlan,
  buildReadiness,
  dayIn,
  newPerDay,
  planInterviewDay,
  plannedReviewDate,
  reachable,
  recallTarget,
  type PlannedProblem,
} from "@/lib/interview-plan";
import type { CandidateProblem } from "@/lib/recommendations";

const DAY = 86_400_000;
const now = new Date("2027-01-04T18:00:00Z");
const ago = (d: number) => new Date(now.getTime() - d * DAY);
const ahead = (d: number) => ago(-d);
const dateIn = (d: number) => new Date(ahead(d).toISOString().slice(0, 10));

// Numbers past LeetCode's own, so the curated catalog doesn't lend them a topic.
const problem = (n: number, topic = "Trees"): CandidateProblem => ({
  id: `p${n}`,
  title: `Problem ${n}`,
  difficulty: "easy",
  url: `https://leetcode.com/problems/p${n}/`,
  leetcodeId: 90_000 + n,
  platform: "leetcode",
  topics: [topic],
  lists: [],
});
const problems = (count: number, topic?: string, from = 0) =>
  Array.from({ length: count }, (_, i) => problem(from + i, topic));

const plan = (daysLeft: number, list = problems(10)) =>
  buildInterviewPlan({ interviewDate: dateIn(daysLeft), timeZone: "UTC", candidates: list, now })!;

/** Last tried `tried` days ago and stored to come back after `interval` days. */
const row = (p: CandidateProblem, tried: number, interval: number): PlannedProblem => ({
  id: `up-${p.id}`,
  problemId: p.id,
  status: interval <= 1 ? "learning" : "review",
  totalAttempts: 1,
  lastAttemptDate: ago(tried),
  bestConfidence: interval >= 7 ? 4 : 2,
  nextReviewDate: ahead(interval - tried),
  reviewInterval: interval,
  problem: p,
});
const attempt = (p: CandidateProblem, daysAgo = 0) => ({
  problemId: p.id,
  date: ago(daysAgo),
  confidence: 4,
  timeMinutes: 20,
  result: "solved_independently" as const,
  helpUsed: "none" as const,
  problem: p,
});
const wait = (up: PlannedProblem, daysLeft: number) =>
  (plannedReviewDate(up, plan(daysLeft), now)!.getTime() - up.lastAttemptDate!.getTime()) / DAY;

describe("buildInterviewPlan", () => {
  it("counts days on the user's calendar, not UTC's", () => {
    // 11pm on January 4 in New York is already January 5 in UTC.
    const late = new Date("2027-01-05T04:00:00Z");
    expect(dayIn("America/New_York", late)).toBe("2027-01-04");
    const inNewYork = buildInterviewPlan({
      interviewDate: new Date("2027-01-08"),
      timeZone: "America/New_York",
      candidates: problems(1),
      now: late,
    });
    expect(inNewYork?.daysLeft).toBe(4);
  });

  it("runs through interview day and ends the day after", () => {
    expect(plan(0).daysLeft).toBe(0);
    expect(plan(-1)).toBeNull();
  });

  it("needs a date and a list", () => {
    const base = { interviewDate: dateIn(5), timeZone: "UTC", candidates: problems(1), now };
    expect(buildInterviewPlan({ ...base, interviewDate: null })).toBeNull();
    expect(buildInterviewPlan({ ...base, candidates: undefined })).toBeNull();
  });
});

describe("recallTarget", () => {
  it("climbs evenly from 70% at 28 days to 90% on the day", () => {
    expect(recallTarget(60)).toBeCloseTo(0.7);
    expect(recallTarget(28)).toBeCloseTo(0.7);
    expect(recallTarget(14)).toBeCloseTo(0.8);
    expect(recallTarget(0)).toBeCloseTo(0.9);
  });
});

describe("plannedReviewDate", () => {
  it("leaves reviews alone while the interview is far off", () => {
    expect(wait(row(problem(1), 0, 14), 60)).toBe(14);
  });

  it("brings reviews forward as the interview gets close", () => {
    const far = wait(row(problem(1), 0, 14), 20);
    const near = wait(row(problem(1), 0, 14), 10);
    expect(far).toBeLessThan(14);
    expect(near).toBeLessThan(far);
  });

  it("never asks for a problem again on the day it was solved", () => {
    expect(wait(row(problem(1), 0, 3), 2)).toBeGreaterThanOrEqual(1);
  });

  it("calls a review the plan moved into the past due now, not overdue", () => {
    expect(plannedReviewDate(row(problem(1), 12, 14), plan(5), now)).toEqual(now);
  });

  it("keeps the real date of a review that is already overdue", () => {
    const up = row(problem(1), 10, 7);
    expect(plannedReviewDate(up, plan(5), now)).toEqual(up.nextReviewDate);
  });

  it("ignores problems off the list", () => {
    const up = row(problem(99), 0, 14);
    expect(plannedReviewDate(up, plan(5), now)).toEqual(up.nextReviewDate);
  });

  it("brings back anything shaky every day in the final stretch", () => {
    expect(plannedReviewDate(row(problem(1), 1, 3), plan(2), now)).toEqual(now);
  });
});

describe("pacing", () => {
  it("finishes the list before the last three days when it fits", () => {
    expect(newPerDay(55, 21)).toBe(4);
    expect(reachable(55, 21)).toBe(55);
    expect(newPerDay(10, 60)).toBe(1);
  });

  it("caps the day and admits what won't fit", () => {
    expect(newPerDay(55, 10)).toBe(4);
    expect(reachable(55, 10)).toBe(28);
  });

  it("starts nothing new in the last three days", () => {
    expect(newPerDay(55, 3)).toBe(0);
  });
});

describe("planInterviewDay", () => {
  const day = (daysLeft: number, list: CandidateProblem[], userProblems: PlannedProblem[] = [], attempts = [] as ReturnType<typeof attempt>[]) =>
    planInterviewDay({ userProblems, attempts, plan: plan(daysLeft, list), now });

  it("spreads new problems across topics", () => {
    const list = [...problems(5, "Trees"), ...problems(5, "Graphs", 10), ...problems(5, "Stack", 20)];
    const topics = day(7, list).newProblems.map((p) => p.topic);
    expect(topics).toHaveLength(4);
    expect(new Set(topics).size).toBe(3);
  });

  it("keeps room for new problems under a review backlog, lowest recall first", () => {
    const list = problems(40);
    const backlog = list.slice(0, 12).map((p, i) => row(p, 8 + i, 7));
    const d = day(10, list, backlog);
    expect(d.newProblems).toHaveLength(4);
    expect(d.reviews).toHaveLength(MAX_PER_DAY - 4);
    expect(d.reviewsRemaining).toBe(8);
    expect(d.reviews[0].userProblemId).toBe("up-p11");
  });

  it("counts what is already logged today against the day", () => {
    const list = problems(40);
    const done = list.slice(0, 2);
    const d = day(10, list, done.map((p) => row(p, 0, 7)), done.map((p) => attempt(p)));
    expect(d.doneToday).toBe(2);
    expect(d.newProblems).toHaveLength(2);
  });

  it("is reviews only in the final stretch while something is shaky", () => {
    const list = problems(10);
    const d = day(2, list, [row(list[0], 1, 1), row(list[1], 0, 14)]);
    expect(d.reviews.map((r) => r.userProblemId)).toEqual(["up-p0"]);
    expect(d.newProblems).toEqual([]);
  });

  it("offers new problems in the final stretch once everything tried is ready", () => {
    const list = problems(10);
    const d = day(2, list, [row(list[0], 0, 14)], [attempt(list[0])]);
    expect(d.reviews).toEqual([]);
    expect(d.newProblems.length).toBeGreaterThan(0);
  });

  it("assigns nothing on interview day", () => {
    const list = problems(10);
    const d = day(0, list, [row(list[0], 9, 7)]);
    expect([d.reviews, d.newProblems, d.upcomingPerDay]).toEqual([[], [], []]);
  });

  it("plans every new problem up to the interview", () => {
    const d = day(10, problems(12));
    expect(d.upcomingPerDay).toHaveLength(10);
    expect(d.upcomingPerDay.slice(-3)).toEqual([0, 0, 0]);
    expect(d.upcoming).toHaveLength(12);
  });
});

describe("buildReadiness", () => {
  it("needs two ready problems in a topic, or all of a smaller one", () => {
    const list = [...problems(3, "Trees"), problem(10, "Stack"), ...problems(2, "Graphs", 20)];
    const rows = [row(list[0], 0, 14), row(list[1], 0, 14), row(list[3], 0, 14), row(list[4], 0, 3)];
    expect(buildReadiness(rows, plan(5, list), now)).toEqual({
      problems: { ready: 3, total: 6 },
      topics: { ready: 2, total: 3 },
    });
  });

  it("does not count a problem that will have faded by the day", () => {
    const list = problems(1);
    expect(buildReadiness([row(list[0], 0, 14)], plan(25, list), now).problems.ready).toBe(0);
  });
});
