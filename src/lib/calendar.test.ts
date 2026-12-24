import { describe, expect, it } from "vitest";
import {
  SUGGESTION_DAYS,
  buildCalendar,
  dayKey,
  heaviestDay,
  rollingWeeks,
  type CalendarReview,
  type CalendarSuggestion,
} from "@/lib/calendar";

// Tuesday, local time.
const now = new Date(2026, 11, 22, 12);
const base = { url: "https://leetcode.com/", platform: "leetcode", difficulty: "easy" as const, topic: "Trees" };
const review = (id: string, dueAt: Date): CalendarReview => ({ ...base, id, slug: id, title: id, dueAt, recall: 0.8 });
const suggestion = (id: string): CalendarSuggestion => ({ ...base, id, title: id, reason: "Next on the roadmap" });
const suggestions = Array.from({ length: SUGGESTION_DAYS }, (_, i) => suggestion(`s${i}`));
const build = (over: Partial<Parameters<typeof buildCalendar>[0]> = {}) =>
  buildCalendar({ reviews: [], suggestions: [], now, holdToday: false, maxReviews: 4, ...over });

describe("rollingWeeks", () => {
  it("starts today and runs on without gaps", () => {
    const weeks = rollingWeeks(now, 5);
    expect(weeks.map((w) => w.length)).toEqual([7, 7, 7, 7, 7]);
    expect(dayKey(weeks[0][0])).toBe("2026-12-22");
    expect(dayKey(weeks[1][0])).toBe("2026-12-29");
    expect(dayKey(weeks[4][6])).toBe("2027-01-25");
  });
});

describe("heaviestDay", () => {
  const week = rollingWeeks(now, 1)[0];
  const on = (day: number, n: number) =>
    Array.from({ length: n }, (_, i) => review(`${day}-${i}`, new Date(2026, 11, day, 20)));

  it("names the day with the most reviews", () => {
    const top = heaviestDay(build({ reviews: [...on(23, 2), ...on(24, 4)] }), week);
    expect(top && dayKey(top)).toBe("2026-12-24");
  });

  it("names none on a tie or when every day is light", () => {
    expect(heaviestDay(build({ reviews: [...on(23, 3), ...on(24, 3)] }), week)).toBeNull();
    expect(heaviestDay(build({ reviews: on(23, 2) }), week)).toBeNull();
    expect(heaviestDay(build(), week)).toBeNull();
  });
});

describe("buildCalendar reviews", () => {
  it("puts a review on the day it comes due", () => {
    const day = build({ reviews: [review("a", new Date(2026, 11, 25, 20))] }).get("2026-12-25")!;
    expect(day.reviews[0]).toMatchObject({ id: "a", due: false, overdueDays: 0 });
  });

  it("moves overdue reviews to today, longest overdue first", () => {
    const days = build({ reviews: [review("b", new Date(2026, 11, 21)), review("a", new Date(2026, 11, 18))] });
    expect(days.get("2026-12-22")!.reviews.map((r) => [r.id, r.due, r.overdueDays])).toEqual([
      ["a", true, 4],
      ["b", true, 1],
    ]);
    expect(days.has("2026-12-18")).toBe(false);
  });

  it("does not call a review later today due yet", () => {
    const day = build({ reviews: [review("a", new Date(2026, 11, 22, 20))] }).get("2026-12-22")!;
    expect(day.reviews[0].due).toBe(false);
  });
});

describe("buildCalendar suggestions", () => {
  it("gives one a day, in order, and stops at the horizon", () => {
    const days = build({ suggestions: [...suggestions, suggestion("extra")] });
    expect(days.get("2026-12-22")!.suggestions[0].id).toBe("s0");
    expect(days.get("2026-12-23")!.suggestions[0].id).toBe("s1");
    expect(days.size).toBe(SUGGESTION_DAYS);
  });

  it("holds today when the backlog comes first, without losing the pick", () => {
    const days = build({ suggestions, holdToday: true });
    expect(days.has("2026-12-22")).toBe(false);
    expect(days.get("2026-12-23")!.suggestions[0].id).toBe("s0");
  });

  it("skips a day with more reviews than the limit", () => {
    const reviews = Array.from({ length: 5 }, (_, i) => review(`r${i}`, new Date(2026, 11, 23, 9)));
    expect(build({ reviews, suggestions }).get("2026-12-23")!.suggestions).toEqual([]);
    expect(build({ reviews: reviews.slice(1), suggestions }).get("2026-12-23")!.suggestions[0].id).toBe("s1");
  });

  it("deals an interview plan's own count to each day, however many reviews it holds", () => {
    const reviews = Array.from({ length: 6 }, (_, i) => review(`r${i}`, new Date(2026, 11, 23, 9)));
    const days = build({ reviews, suggestions, holdToday: true, newPerDay: [2, 3, 0, 1] });
    const ids = (key: string) => days.get(key)?.suggestions.map((s) => s.id);
    expect(ids("2026-12-22")).toEqual(["s0", "s1"]);
    expect(ids("2026-12-23")).toEqual(["s2", "s3", "s4"]);
    expect(ids("2026-12-24")).toBeUndefined();
    expect(ids("2026-12-25")).toEqual(["s5"]);
  });
});
