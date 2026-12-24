"use client";

import { DifficultyBadge } from "@/components/difficulty-badge";
import { asUtcWallTime, useIsClient } from "@/components/local-date";
import { buttonVariants, Button } from "@/components/ui/button";
import {
  buildCalendar,
  dayKey,
  heaviestDay,
  rollingWeeks,
  type CalendarDay,
  type CalendarReview,
  type CalendarSuggestion,
  type PlacedReview,
} from "@/lib/calendar";
import { interviewDayLabel } from "@/lib/interview-plan";
import { cn } from "@/lib/utils";
import { format, isSameMonth } from "date-fns";
import Link from "next/link";
import { useMemo, useState } from "react";

/** Weeks listed under the board, and how many more each "Show more" adds. */
const WEEKS_AHEAD = 4;
/** Reviews listed under today before the rest become a link. */
const TODAY_LIMIT = 6;
const EMPTY_DAY: CalendarDay = { reviews: [], suggestions: [] };

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function ReviewCalendar({
  reviews,
  suggestions,
  now,
  holdToday,
  maxReviews,
  newPerDay,
  interviewDay,
}: {
  reviews: CalendarReview[];
  suggestions: CalendarSuggestion[];
  now: Date;
  holdToday: boolean;
  /** A day with more reviews than this gets no new problem. */
  maxReviews: number;
  /** An interview plan's new problems for each day, today first. */
  newPerDay?: number[];
  /** The interview's day, yyyy-MM-dd. */
  interviewDay?: string;
}) {
  const isClient = useIsClient();
  const [weeksAhead, setWeeksAhead] = useState(WEEKS_AHEAD);
  const [openDay, setOpenDay] = useState<string | null>(null);

  // Days are the viewer's own; until hydration both sides use UTC days.
  const { today, days } = useMemo(() => {
    const local = (d: Date) => (isClient ? d : asUtcWallTime(d));
    return {
      today: local(now),
      days: buildCalendar({
        reviews: reviews.map((r) => ({ ...r, dueAt: local(r.dueAt) })),
        suggestions,
        now: local(now),
        holdToday,
        maxReviews,
        newPerDay,
      }),
    };
  }, [reviews, suggestions, now, holdToday, maxReviews, newPerDay, isClient]);

  const dayOf = (d: Date) => days.get(dayKey(d)) ?? EMPTY_DAY;
  const [week, ...later] = rollingWeeks(today, 1 + weeksAhead);
  const lastKey = dayKey(later[later.length - 1][6]);
  const hasMore = [...days.keys()].some((k) => k > lastKey);

  const weekCount = week.reduce((n, d) => n + dayOf(d).reviews.length, 0);
  const { reviews: todayReviews, suggestions: todayPicks } = dayOf(today);
  const todayPick = todayPicks[0];
  const due = todayReviews.filter((r) => r.due).length;
  const fading = todayReviews.filter((r) => r.due && !r.early).length;
  const heaviest = heaviestDay(days, week);
  const heavySentence = heaviest
    ? ` ${dayKey(heaviest) === dayKey(today) ? "Today" : format(heaviest, "EEEE")} is your heaviest day.`
    : "";
  const nextStep =
    due > 0
      ? todayPick
        ? `Clear the ${due} due now, then start ${todayPick.title}.`
        : "Clear what's due before starting anything new."
      : todayPick
        ? `Start ${todayPick.title} today.`
        : "";

  return (
    <div>
      <h1 className="marker max-w-[24ch] text-[2rem] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[2.75rem]">
        {fading > 0 ? (
          <span className="highlight">
            {plural(fading, "problem")} {fading === 1 ? "is" : "are"} fading.
          </span>
        ) : reviews.length === 0 ? (
          "No reviews scheduled yet."
        ) : (
          "Nothing is fading today."
        )}
        {heavySentence}
      </h1>
      <p className="mt-3 max-w-[60ch] text-lg text-muted-foreground">
        {reviews.length === 0
          ? "Solve a suggested problem and its first review shows up here."
          : interviewDay
            ? `${plural(weekCount, "review")} in the next 7 days. Your interview is ${interviewDayLabel(interviewDay)}.`
            : `${plural(weekCount, "review")} in the next 7 days. ${nextStep}`}
      </p>

      {/* Stacked days on phones, columns from md; the columns scroll sideways until they fit. */}
      <div className="mt-8 md:overflow-x-auto md:pb-2">
        <ol
          aria-label="The next 7 days"
          className="grid gap-2.5 md:min-w-[68rem] md:grid-cols-[minmax(0,1.6fr)_repeat(6,minmax(0,1fr))]"
        >
          {week.map((date, i) => (
            <li key={dayKey(date)} className="min-w-0">
              <DayColumn date={date} day={dayOf(date)} isToday={i === 0} holdToday={holdToday} maxReviews={maxReviews} isInterview={dayKey(date) === interviewDay} />
            </li>
          ))}
        </ol>
      </div>

      <section aria-labelledby="coming-up" className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 pb-4">
          <h2 id="coming-up" className="text-xl font-semibold">
            Coming up
          </h2>
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Square kind="review" /> Review
            </span>
            <span className="inline-flex items-center gap-2">
              <Square kind="new" /> New problem
            </span>
          </p>
        </div>
        {later.map((dates) => (
          <WeekRow
            key={dayKey(dates[0])}
            dates={dates}
            dayOf={dayOf}
            openDay={openDay}
            interviewDay={interviewDay}
            onToggle={(key) => setOpenDay(openDay === key ? null : key)}
          />
        ))}
        <div className="border-t pt-4">
          {hasMore && (
            <Button variant="outline" size="lg" className="mb-4 px-4" onClick={() => setWeeksAhead((n) => n + WEEKS_AHEAD)}>
              Show {WEEKS_AHEAD} more weeks
            </Button>
          )}
          <p className="max-w-[75ch] text-sm text-muted-foreground">
            Each problem shows its next review only; the one after is set when you log that attempt. Suggested problems
            update as you solve.
          </p>
        </div>
      </section>
    </div>
  );
}

function DayColumn({
  date,
  day,
  isToday,
  holdToday,
  maxReviews,
  isInterview,
}: {
  date: Date;
  day: CalendarDay;
  isToday: boolean;
  holdToday: boolean;
  maxReviews: number;
  isInterview: boolean;
}) {
  const { reviews, suggestions } = day;
  const shown = isToday ? reviews.slice(0, TODAY_LIMIT) : reviews;
  const hidden = reviews.length - shown.length;
  const firstDue = isToday ? reviews.find((r) => r.due) : undefined;
  const start = firstDue ?? (isToday ? suggestions[0] : undefined);
  const note = isInterview
    ? "Nothing assigned. Good luck."
    : isToday && holdToday
      ? "Clear these first, then something new."
      : reviews.length > maxReviews
        ? "Full day, so no new problem."
        : reviews.length === 0 && suggestions.length === 0
          ? "Nothing scheduled."
          : null;

  return (
    <section
      aria-label={format(date, "EEEE, MMMM d")}
      className={cn(
        "flex h-full gap-4 rounded-2xl border bg-card p-3 md:flex-col md:gap-3.5 md:py-4",
        isToday && "border-foreground",
      )}
    >
      <h2 className="w-16 shrink-0 px-1 md:w-auto">
        <span className={cn("block text-sm font-normal", isToday ? "font-semibold" : "text-muted-foreground")}>
          {isToday ? "Today" : format(date, "EEE")}
          {date.getDate() === 1 && `, ${format(date, "MMM")}`}
        </span>
        <span className="marker block text-[2.125rem] leading-[1.1] font-bold">{date.getDate()}</span>
        {isInterview && <InterviewTag className="mt-1.5" />}
      </h2>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <ul className="space-y-2">
          {shown.map((r) => (
            <li key={r.id}>
              <ReviewCard review={r} />
            </li>
          ))}
          {suggestions.map((s) => (
            <li key={s.id}>
              <NewCard suggestion={s} />
            </li>
          ))}
        </ul>
        {hidden > 0 && (
          <Link href="/problems?show=review" className="px-1 text-sm font-medium text-primary hover:underline">
            {plural(hidden, "more review")}
          </Link>
        )}
        {note && <p className="px-1 text-[0.8125rem] text-muted-foreground">{note}</p>}
        {start && (
          <a
            href={start.url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ size: "lg" }), "mt-auto h-11 self-start rounded-lg px-4")}
          >
            {firstDue ? "Start reviewing" : "Start new problem"}
            <span className="sr-only">
              : {start.title} on {siteName(start.platform)}
            </span>
          </a>
        )}
      </div>
    </section>
  );
}

function InterviewTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold text-background",
        className,
      )}
    >
      Interview
    </span>
  );
}

function siteName(platform: string) {
  return platform === "neetcode" ? "NeetCode" : "LeetCode";
}

const CARD = "block rounded-[10px] px-2.5 py-2.5 transition-colors";
const CARD_TITLE = "block text-sm leading-snug font-semibold break-words";

function ReviewCard({ review: r }: { review: PlacedReview }) {
  const recall = r.recall == null ? "" : `${Math.round(r.recall * 100)}% recall, `;
  return (
    <Link
      href={`/problems/${r.slug}`}
      className={cn(
        CARD,
        r.due && !r.early ? "bg-highlight text-highlight-ink hover:bg-highlight/90" : "bg-secondary hover:bg-input",
      )}
    >
      <span className={CARD_TITLE}>{r.title}</span>
      {r.due ? (
        <span className="num mt-1 block text-[0.8125rem]">
          {recall}
          {r.early ? "early review" : r.overdueDays > 0 ? `${plural(r.overdueDays, "day")} overdue` : "due now"}
        </span>
      ) : (
        <DifficultyBadge difficulty={r.difficulty} className="mt-1 block text-[0.8125rem]" />
      )}
    </Link>
  );
}

function NewCard({ suggestion: s }: { suggestion: CalendarSuggestion }) {
  return (
    <a
      href={s.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`${s.topic}: ${s.reason}`}
      className={cn(CARD, "border border-input hover:bg-secondary")}
    >
      <span className={CARD_TITLE}>{s.title}</span>
      <span className="mt-1 block text-[0.8125rem] text-muted-foreground">
        New, <DifficultyBadge difficulty={s.difficulty} className="text-[0.8125rem]" />
        <span className="sr-only"> (opens {siteName(s.platform)})</span>
      </span>
    </a>
  );
}

function Square({ kind }: { kind: "review" | "new" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-3 shrink-0 rounded-[4px] sm:size-3.5",
        kind === "review" ? "bg-muted-foreground" : "border-[1.5px] border-muted-foreground",
      )}
    />
  );
}

function WeekRow({
  dates,
  dayOf,
  openDay,
  interviewDay,
  onToggle,
}: {
  dates: Date[];
  dayOf: (d: Date) => CalendarDay;
  openDay: string | null;
  interviewDay?: string;
  onToggle: (key: string) => void;
}) {
  const count = dates.reduce((n, d) => n + dayOf(d).reviews.length, 0);
  const open = dates.find((d) => dayKey(d) === openDay);
  const opened = open ? dayOf(open) : null;
  const end = dates[6];

  return (
    <div className="border-t py-3">
      <div className="grid gap-x-6 gap-y-2 md:grid-cols-[12rem_minmax(0,1fr)]">
        <div className="md:py-1.5">
          <h3 className="num font-semibold">
            {format(dates[0], "MMM d")} to {format(end, isSameMonth(dates[0], end) ? "d" : "MMM d")}
          </h3>
          <p className="num text-sm text-muted-foreground">{count === 0 ? "No reviews" : plural(count, "review")}</p>
        </div>
        <ol className="grid grid-cols-7 gap-1">
          {dates.map((date) => {
            const key = dayKey(date);
            const { reviews, suggestions } = dayOf(date);
            const empty = reviews.length === 0 && suggestions.length === 0;
            const isInterview = key === interviewDay;
            return (
              <li key={key} className="min-w-0">
                <button
                  type="button"
                  disabled={empty}
                  aria-expanded={empty ? undefined : key === openDay}
                  aria-label={`${format(date, "EEEE, MMMM d")}, ${plural(reviews.length, "review")}${suggestions.length > 0 ? `, ${plural(suggestions.length, "new problem")}` : ""}${isInterview ? ", interview day" : ""}`}
                  onClick={() => onToggle(key)}
                  className={cn(
                    "flex h-full min-h-14 w-full flex-col gap-1.5 rounded-lg p-1.5 text-left transition-colors sm:px-2",
                    !empty && "hover:bg-secondary",
                    key === openDay && "bg-secondary",
                  )}
                >
                  <span className="num text-[0.8125rem] leading-tight text-muted-foreground">
                    {format(date, "EEE")} <span className="block sm:inline">{date.getDate()}</span>
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {reviews.map((r) => (
                      <Square key={r.id} kind="review" />
                    ))}
                    {suggestions.map((s) => (
                      <Square key={s.id} kind="new" />
                    ))}
                  </span>
                  {isInterview && <InterviewTag className="self-start px-1.5 text-[0.6875rem] sm:text-xs" />}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      {open && opened && (
        <div className="mt-3 pb-2 md:pl-[13.5rem]">
          <h4 className="mb-2 text-sm font-semibold">{format(open, "EEEE, MMM d")}</h4>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {opened.reviews.map((r) => (
              <li key={r.id}>
                <ReviewCard review={r} />
              </li>
            ))}
            {opened.suggestions.map((s) => (
              <li key={s.id}>
                <NewCard suggestion={s} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
