import { describe, expect, it } from "vitest";
import {
  CALENDAR_WEEKS,
  SUGGESTION_DAYS,
  buildCalendar,
  calendarDays,
  dayKey,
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

describe("calendarDays", () => {
  it("starts on this week's Monday and pages without gaps", () => {
    const first = calendarDays(now);
    expect(first).toHaveLength(CALENDAR_WEEKS * 7);
    expect(dayKey(first[0])).toBe("2026-12-21");
    expect(dayKey(first.at(-1)!)).toBe("2027-01-24");
    expect(dayKey(calendarDays(now, 1)[0])).toBe("2027-01-25");
  });

  it("keeps Sunday in the week that started on Monday", () => {
    expect(dayKey(calendarDays(new Date(2026, 11, 27, 23))[0])).toBe("2026-12-21");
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
    expect(days.get("2026-12-22")!.suggestion!.id).toBe("s0");
    expect(days.get("2026-12-23")!.suggestion!.id).toBe("s1");
    expect(days.size).toBe(SUGGESTION_DAYS);
  });

  it("holds today when the backlog comes first, without losing the pick", () => {
    const days = build({ suggestions, holdToday: true });
    expect(days.has("2026-12-22")).toBe(false);
    expect(days.get("2026-12-23")!.suggestion!.id).toBe("s0");
  });

  it("skips a day with more reviews than the limit", () => {
    const reviews = Array.from({ length: 5 }, (_, i) => review(`r${i}`, new Date(2026, 11, 23, 9)));
    expect(build({ reviews, suggestions }).get("2026-12-23")!.suggestion).toBeNull();
    expect(build({ reviews: reviews.slice(1), suggestions }).get("2026-12-23")!.suggestion!.id).toBe("s1");
  });
});
