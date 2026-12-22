import { addDays, differenceInCalendarDays, format, startOfDay, startOfWeek } from "date-fns";

/** Weeks shown at once, starting with the current one. */
export const CALENDAR_WEEKS = 5;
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

export type CalendarDay = { reviews: PlacedReview[]; suggestion: CalendarSuggestion | null };

export function dayKey(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

/** Every day of a page of weeks (Monday first). Page 0 starts with the current week. */
export function calendarDays(now: Date, page = 0): Date[] {
  const start = addDays(startOfWeek(now, { weekStartsOn: 1 }), page * CALENDAR_WEEKS * 7);
  return Array.from({ length: CALENDAR_WEEKS * 7 }, (_, i) => addDays(start, i));
}

/**
 * Puts each review on the day it comes due (overdue ones on today), then deals
 * the suggestions out in order, one a day, skipping days that already hold more
 * than `maxReviews` reviews. `holdToday` keeps new problems off today, for when
 * the recommender says to clear the backlog first.
 */
export function buildCalendar({
  reviews,
  suggestions,
  now,
  holdToday,
  maxReviews,
}: {
  reviews: CalendarReview[];
  suggestions: CalendarSuggestion[];
  now: Date;
  holdToday: boolean;
  maxReviews: number;
}): Map<string, CalendarDay> {
  const days = new Map<string, CalendarDay>();
  const dayAt = (d: Date) => {
    const key = dayKey(d);
    const day = days.get(key) ?? { reviews: [], suggestion: null };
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
  for (let i = 0; i < SUGGESTION_DAYS && next < suggestions.length; i++) {
    if (i === 0 && holdToday) continue;
    const date = addDays(today, i);
    if ((days.get(dayKey(date))?.reviews.length ?? 0) > maxReviews) continue;
    dayAt(date).suggestion = suggestions[next++];
  }

  return days;
}
