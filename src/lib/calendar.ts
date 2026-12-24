import { addDays, differenceInCalendarDays, format, startOfDay } from "date-fns";

/** Fewer reviews than this never makes a day "heaviest". */
const HEAVY_DAY = 3;
/** Days ahead that get a suggested new problem. Further out is guesswork. */
export const SUGGESTION_DAYS = 14;

type Difficulty = "easy" | "medium" | "hard";

export type CalendarReview = {
  id: string;
  slug: string;
  title: string;
  url: string;
  platform: string;
  difficulty: Difficulty;
  topic: string;
  dueAt: Date;
  /** Estimated recall right now. */
  recall: number | null;
  /** Moved up by an interview plan and not fading yet. */
  early?: boolean;
};

export type CalendarSuggestion = {
  id: string;
  title: string;
  url: string;
  platform: string;
  difficulty: Difficulty;
  topic: string;
  reason: string;
};

export type PlacedReview = CalendarReview & {
  /** The review date has passed, so it is waiting now. */
  due: boolean;
  overdueDays: number;
};

export type CalendarDay = { reviews: PlacedReview[]; suggestions: CalendarSuggestion[] };

export function dayKey(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

/** `count` seven-day weeks, the first one starting today. */
export function rollingWeeks(now: Date, count: number): Date[][] {
  const today = startOfDay(now);
  return Array.from({ length: count }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(today, w * 7 + d)));
}

/** The one day with clearly the most reviews, or null when it is a tie or every day is light. */
export function heaviestDay(days: Map<string, CalendarDay>, dates: Date[]): Date | null {
  const count = (d: Date) => days.get(dayKey(d))?.reviews.length ?? 0;
  const max = Math.max(0, ...dates.map(count));
  const top = dates.filter((d) => count(d) === max);
  return max >= HEAVY_DAY && top.length === 1 ? top[0] : null;
}

/**
 * Puts each review on the day it comes due (overdue ones on today), then deals
 * the suggestions out in order, one a day, skipping days that already hold more
 * than `maxReviews` reviews. `holdToday` keeps new problems off today, for when
 * the recommender says to clear the backlog first. An interview plan sets
 * `newPerDay` instead, one count per day from today, and those rules don't apply.
 */
export function buildCalendar({
  reviews,
  suggestions,
  now,
  holdToday,
  maxReviews,
  newPerDay,
}: {
  reviews: CalendarReview[];
  suggestions: CalendarSuggestion[];
  now: Date;
  holdToday: boolean;
  maxReviews: number;
  newPerDay?: number[];
}): Map<string, CalendarDay> {
  const days = new Map<string, CalendarDay>();
  const dayAt = (d: Date) => {
    const key = dayKey(d);
    const day = days.get(key) ?? { reviews: [], suggestions: [] };
    days.set(key, day);
    return day;
  };

  for (const r of [...reviews].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())) {
    const due = r.dueAt <= now;
    dayAt(due ? now : r.dueAt).reviews.push({
      ...r,
      due,
      overdueDays: due ? differenceInCalendarDays(now, r.dueAt) : 0,
    });
  }

  const today = startOfDay(now);
  let next = 0;
  if (newPerDay) {
    newPerDay.forEach((count, i) => {
      if (count === 0) return;
      dayAt(addDays(today, i)).suggestions.push(...suggestions.slice(next, next + count));
      next += count;
    });
    return days;
  }
  for (let i = 0; i < SUGGESTION_DAYS && next < suggestions.length; i++) {
    if (i === 0 && holdToday) continue;
    const date = addDays(today, i);
    if ((days.get(dayKey(date))?.reviews.length ?? 0) > maxReviews) continue;
    dayAt(date).suggestions.push(suggestions[next++]);
  }

  return days;
}
