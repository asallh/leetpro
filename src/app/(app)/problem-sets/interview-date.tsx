"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MAX_NEW_PER_DAY,
  TAPER_DAYS,
  dayIn,
  daysBetween,
  interviewDayLabel,
  newPerDay,
  reachable,
} from "@/lib/interview-plan";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

function inDays(n: number) {
  return n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
}

/** What saving this date would mean, in one or two sentences. */
function preview(untried: number, daysLeft: number): string {
  if (daysLeft < 0) return "That date has already passed.";
  if (daysLeft === 0) return "That's today, so nothing will be assigned. Good luck.";
  if (daysLeft <= TAPER_DAYS) return "Reviews only until then, unless everything you've tried is ready.";
  if (untried === 0) return "You've tried the whole list, so this is all reviews, closer together as the day nears.";
  const reach = reachable(untried, daysLeft);
  const tail = `The last ${TAPER_DAYS} days are reviews only.`;
  return reach < untried
    ? `${MAX_NEW_PER_DAY} new problems a day plus reviews. You'll reach about ${reach} of the ${untried} left, spread across topics. ${tail}`
    : `About ${newPerDay(untried, daysLeft)} new a day plus reviews, which covers the ${untried} left. ${tail}`;
}

export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Days from `today` to a picked date, or null while nothing is picked. */
export function daysTo(today: string, value: string): number | null {
  return today && value ? daysBetween(today, value) : null;
}

/** The date input with a live line on what that date means for the pace. */
export function InterviewDateField({
  label,
  value,
  onChange,
  today,
  untried,
  required,
  hint,
}: {
  label: string;
  /** yyyy-MM-dd, or empty. */
  value: string;
  onChange: (value: string) => void;
  /** Today on the user's calendar, yyyy-MM-dd. */
  today: string;
  /** Problems on the list not tried yet; null when the list is still empty. */
  untried: number | null;
  required?: boolean;
  /** Shown until a date is picked. */
  hint?: string;
}) {
  const id = useId();
  const left = daysTo(today, value);
  const text =
    left == null
      ? hint
      : untried == null && left >= 0
        ? "Pick some problems to see the daily pace."
        : preview(untried ?? 0, left);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        required={required}
        min={today}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={left != null && left < 0 ? true : undefined}
        aria-describedby={`${id}-pace`}
        className="h-10 [color-scheme:dark]"
      />
      <p id={`${id}-pace`} className="text-sm text-muted-foreground" aria-live="polite">
        {text}
      </p>
    </div>
  );
}

/** The interview date on the preferred list: shows it, sets it, changes it, removes it. */
export function InterviewDate({
  date,
  daysLeft,
  untried,
}: {
  /** yyyy-MM-dd, or null when none is set. */
  date: string | null;
  /** Negative once the interview has passed; null without a date. */
  daysLeft: number | null;
  /** Problems on the list not tried yet. */
  untried: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [today, setToday] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const upcoming = date != null && daysLeft != null && daysLeft >= 0;

  function openDialog() {
    setToday(dayIn(browserTimeZone(), new Date()));
    setValue(upcoming ? date : "");
    setError(null);
    setOpen(true);
  }

  function send(init: RequestInit) {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/interview-plan", init);
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          setError(typeof body?.error === "string" ? body.error : "Couldn't save. Try again.");
          return;
        }
        setOpen(false);
        router.refresh();
      } catch {
        setError("Couldn't reach LeetPro. Check your connection and try again.");
      }
    });
  }

  const save = () =>
    send({
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: value, timeZone: browserTimeZone() }),
    });

  const left = daysTo(today, value);

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-4">
      <p className="text-[0.9375rem] text-muted-foreground">
        {upcoming ? (
          <>
            <span className="font-semibold text-foreground">Interview {inDays(daysLeft)}</span>, on{" "}
            {interviewDayLabel(date)}. Today and Calendar are training you for it.
          </>
        ) : date ? (
          `Your interview was on ${interviewDayLabel(date)}. Reviews are back to their normal schedule.`
        ) : (
          "Interviewing soon? Add the date and LeetPro plans every day until then."
        )}
      </p>
      <Button variant="outline" size="lg" className="px-4" onClick={openDialog}>
        {upcoming ? "Change date" : date ? "Add next interview" : "Add interview date"}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Interview date</DialogTitle>
            <DialogDescription>
              Reviews of this list come sooner as the day gets close, and new problems are paced to fit.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (left != null && left >= 0) save();
            }}
          >
            <InterviewDateField label="Date" value={value} onChange={setValue} today={today} untried={untried} required />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              {date && (
                <Button type="button" variant="ghost" disabled={pending} onClick={() => send({ method: "DELETE" })}>
                  Remove date
                </Button>
              )}
              <Button type="submit" disabled={pending || left == null || left < 0}>
                {pending ? "Saving..." : "Save date"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
