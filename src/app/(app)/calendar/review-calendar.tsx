"use client";

import { DifficultyBadge } from "@/components/difficulty-badge";
import { asUtcWallTime, useIsClient } from "@/components/local-date";
import { PageHeader } from "@/components/page-header";
import { RecallMeter } from "@/components/recall-meter";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  SUGGESTION_DAYS,
  buildCalendar,
  calendarDays,
  dayKey,
  type CalendarDay,
  type CalendarReview,
  type CalendarSuggestion,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";
import { addDays, format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

/** Titles listed in a day cell before the rest become a count. */
const CELL_TITLES = 2;
const EMPTY_DAY: CalendarDay = { reviews: [], suggestion: null };

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function siteName(platform: string) {
  return platform === "neetcode" ? "NeetCode" : "LeetCode";
}

export function ReviewCalendar({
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
  /** A day with more reviews than this gets no new problem. */
  maxReviews: number;
}) {
  const isClient = useIsClient();
  const [page, setPage] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  // Null means today, which can change once the viewer's timezone is known.
  const [picked, setPicked] = useState<string | null>(null);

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
      }),
    };
  }, [reviews, suggestions, now, holdToday, maxReviews, isClient]);

  const todayKey = dayKey(today);
  const selectedKey = picked ?? todayKey;
  const selected = days.get(selectedKey) ?? EMPTY_DAY;
  const grid = calendarDays(today, page);
  const lastKey = dayKey(grid[grid.length - 1]);
  const hasLater = [...days.keys()].some((k) => k > lastKey);

  const soonEnd = dayKey(addDays(today, SUGGESTION_DAYS));
  const soon = [...days].reduce((n, [key, d]) => (key < soonEnd ? n + d.reviews.length : n), 0);
  const dueNow = (days.get(todayKey)?.reviews ?? []).filter((r) => r.due).length;

  const turnTo = (next: number) => {
    setPage(next);
    // Open later weeks on their first review, so the panel isn't empty.
    const keys = calendarDays(today, next).map(dayKey);
    setPicked(next === 0 ? null : (keys.find((k) => days.get(k)?.reviews.length) ?? keys[0]));
  };

  const pick = (key: string) => {
    setPicked(key);
    // Below lg the panel sits under the grid, so bring it into view once it has re-rendered.
    if (window.matchMedia("(min-width: 64rem)").matches) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() =>
      panelRef.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }),
    );
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Calendar"
        description={
          reviews.length === 0
            ? "No reviews are scheduled yet. Solve a suggested problem and its first review shows up here."
            : `${plural(soon, "review")} in the next two weeks${dueNow > 0 ? `, ${dueNow} due now` : ""}. On lighter days there's a new problem to start.`
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="range">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 id="range" className="num text-xl font-semibold" aria-live="polite">
              {format(grid[0], "MMM d")} to {format(grid[grid.length - 1], "MMM d")}
            </h2>
            <div className="flex items-center gap-2">
              {(page > 0 || selectedKey !== todayKey) && (
                <Button variant="outline" size="lg" className="px-3" onClick={() => turnTo(0)}>
                  Today
                </Button>
              )}
              <Button
                variant="outline"
                size="icon-lg"
                aria-label="Earlier weeks"
                disabled={page === 0}
                onClick={() => turnTo(page - 1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon-lg"
                aria-label="Later weeks"
                disabled={!hasLater}
                onClick={() => turnTo(page + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border bg-card">
            <div className="grid grid-cols-7 border-b text-center text-sm text-muted-foreground" aria-hidden="true">
              {grid.slice(0, 7).map((d) => (
                <span key={dayKey(d)} className="py-2">
                  {format(d, "EEE")}
                </span>
              ))}
            </div>
            <ol className="grid grid-cols-7 gap-px bg-border">
              {grid.map((date, i) => {
                const key = dayKey(date);
                return (
                  <li key={key} className="min-w-0 bg-card">
                    <DayCell
                      date={date}
                      day={days.get(key) ?? EMPTY_DAY}
                      isToday={key === todayKey}
                      isPast={key < todayKey}
                      isSelected={key === selectedKey}
                      showMonth={i === 0 || date.getDate() === 1}
                      onSelect={() => pick(key)}
                    />
                  </li>
                );
              })}
            </ol>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Each problem shows its next review only; the one after is set when you log that attempt. Suggested problems
            update as you solve.
          </p>
        </section>

        <div ref={panelRef} className="min-w-0 scroll-mt-32 scroll-mb-6">
          <DayPanel
            date={parseISO(selectedKey)}
            day={selected}
            isToday={selectedKey === todayKey}
            holdToday={holdToday}
            maxReviews={maxReviews}
          />
        </div>
      </div>
    </div>
  );
}

function DayCell({
  date,
  day,
  isToday,
  isPast,
  isSelected,
  showMonth,
  onSelect,
}: {
  date: Date;
  day: CalendarDay;
  isToday: boolean;
  isPast: boolean;
  isSelected: boolean;
  showMonth: boolean;
  onSelect: () => void;
}) {
  const { reviews, suggestion } = day;
  const hidden = reviews.length - CELL_TITLES;
  const anyDue = reviews.some((r) => r.due);
  const label = [
    `${isToday ? "Today, " : ""}${format(date, "EEEE, MMMM d")}`,
    plural(reviews.length, "review"),
    ...(suggestion ? ["1 suggested problem"] : []),
  ].join(", ");

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={isPast}
      aria-pressed={isSelected}
      aria-label={label}
      className={cn(
        "flex h-20 w-full flex-col gap-1 p-1.5 text-left transition-colors focus-visible:-outline-offset-2 sm:h-28 sm:p-2",
        isPast ? "text-faint" : "hover:bg-secondary",
        isSelected && "bg-secondary ring-2 ring-foreground/70 ring-inset",
      )}
    >
      <span className={cn("num text-sm", isToday ? "font-semibold" : !isPast && "text-muted-foreground")}>
        {format(date, showMonth ? "MMM d" : "d")}
        {isToday && <span className="hidden sm:inline"> Today</span>}
      </span>

      {/* Phones: counts only, the panel has the titles. */}
      <span className="flex flex-col items-start gap-0.5 text-xs sm:hidden">
        {reviews.length > 0 && (
          <span className={cn("num text-base leading-tight font-bold", anyDue && "highlight")}>{reviews.length}</span>
        )}
        {suggestion && <span className="text-muted-foreground">New</span>}
      </span>

      <span className="hidden w-full min-w-0 flex-col gap-0.5 text-xs sm:flex">
        {reviews.slice(0, CELL_TITLES).map((r) => (
          <span key={r.id} className="truncate font-medium">
            <span className={r.due ? "highlight" : undefined}>{r.title}</span>
          </span>
        ))}
        {hidden > 0 && <span className="num text-muted-foreground">{hidden} more</span>}
        {suggestion && <span className="truncate text-muted-foreground">New: {suggestion.title}</span>}
      </span>
    </button>
  );
}

function DayPanel({
  date,
  day,
  isToday,
  holdToday,
  maxReviews,
}: {
  date: Date;
  day: CalendarDay;
  isToday: boolean;
  holdToday: boolean;
  maxReviews: number;
}) {
  const { reviews, suggestion } = day;
  // One filled button per view: the first thing to do today.
  const variant = (first: boolean) => (isToday && first ? "default" : "outline");

  return (
    <section aria-labelledby="day">
      <h2 id="day" className="text-xl font-semibold">
        {isToday ? "Today" : format(date, "EEEE, MMM d")}
      </h2>

      <h3 className="mt-5 mb-1 font-semibold">Reviews</h3>
      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {isToday ? "Nothing is due today." : "Nothing is scheduled for this day."}
        </p>
      ) : (
        <ul className="divide-y">
          {reviews.map((r, i) => (
            <li key={r.id} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                <Link href={`/problems/${r.slug}`} className="font-semibold hover:underline">
                  <span className={r.due ? "highlight" : undefined}>{r.title}</span>
                </Link>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                  <DifficultyBadge difficulty={r.difficulty} />
                  <span>{r.topic}</span>
                </p>
                {r.due ? (
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                    <RecallMeter recall={r.recall} />
                    <span className="num">
                      {r.overdueDays > 0 ? `${plural(r.overdueDays, "day")} overdue` : "Due now"}
                    </span>
                  </p>
                ) : (
                  isToday && <p className="num mt-1 text-sm text-muted-foreground">Due at {format(r.dueAt, "h:mm a")}</p>
                )}
              </div>
              {isToday && (
                <ProblemLink action="Review" problem={r} variant={variant(i === 0)} />
              )}
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 mb-1 font-semibold">Suggested problem</h3>
      {suggestion ? (
        <div className="flex items-center gap-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{suggestion.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              <DifficultyBadge difficulty={suggestion.difficulty} />
              <span>{suggestion.topic}</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{suggestion.reason}</p>
          </div>
          <ProblemLink action="Start" problem={suggestion} variant={variant(reviews.length === 0)} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {isToday && holdToday
            ? "Clear the reviews first, then start something new."
            : reviews.length > maxReviews
              ? "This day is full of reviews, so there's no new problem."
              : `New problems are suggested up to ${SUGGESTION_DAYS} days ahead.`}
        </p>
      )}
    </section>
  );
}

function ProblemLink({
  action,
  problem,
  variant,
}: {
  action: "Review" | "Start";
  problem: { title: string; url: string; platform: string };
  variant: "default" | "outline";
}) {
  return (
    <a
      href={problem.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ variant, size: "lg" }), "w-20 rounded-lg")}
    >
      {action}
      <span className="sr-only">
        {" "}
        {problem.title} on {siteName(problem.platform)}
      </span>
    </a>
  );
}
