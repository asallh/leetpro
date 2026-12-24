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
  newPerDay,
  reachable,
} from "@/lib/interview-plan";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { CalendarDays } from "lucide-react";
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
        ? "Add some problems to see the daily pace."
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

/** Sets, changes or removes the interview date for one list. */
export function InterviewDateDialog({
  open,
  onOpenChange,
  ...form
}: { open: boolean; onOpenChange: (open: boolean) => void } & Omit<FormProps, "onDone">) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <InterviewDateForm {...form} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

type FormProps = {
  listId: string;
  listName: string;
  isPreferred: boolean;
  /** The preferred list right now, if any. */
  preferredName: string | null;
  /** The interview date still ahead (yyyy-MM-dd), or null. */
  date: string | null;
  /** Problems on the list not tried yet; null when the list is empty. */
  untried: number | null;
  onDone: () => void;
};

/** Mounted each time the dialog opens, so it always starts from the saved date. */
function InterviewDateForm({ listId, listName, isPreferred, preferredName, date, untried, onDone }: FormProps) {
  const router = useRouter();
  const [value, setValue] = useState(date ?? "");
  const [today] = useState(() => dayIn(browserTimeZone(), new Date()));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const left = daysTo(today, value);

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
        onDone();
        router.refresh();
      } catch {
        setError("Couldn't reach LeetPro. Check your connection and try again.");
      }
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Interview date</DialogTitle>
        <DialogDescription>
          Reviews of {listName} come sooner as the day gets close, and new problems are paced to fit.
          {!isPreferred &&
            ` Saving makes it your preferred list${preferredName ? ` instead of ${preferredName}` : ""}.`}
        </DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (left == null || left < 0) return;
          send({
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date: value, timeZone: browserTimeZone(), listId }),
          });
        }}
      >
        <InterviewDateField label="Date" value={value} onChange={setValue} today={today} untried={untried} required />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          {isPreferred && date && (
            <Button type="button" variant="ghost" disabled={pending} onClick={() => send({ method: "DELETE" })}>
              Remove date
            </Button>
          )}
          <Button type="submit" disabled={pending || left == null || left < 0}>
            {pending ? "Saving..." : "Save date"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

/**
 * The interview pill beside a list's name, in the same place on every list. The
 * preferred list's pill states the date; the rest offer to set one. Either opens the dialog.
 */
export function InterviewPill({
  date,
  daysLeft,
  ...list
}: Omit<FormProps, "onDone"> & {
  /** Negative once the interview has passed; null without a date. */
  daysLeft: number | null;
}) {
  const [open, setOpen] = useState(false);
  const upcoming = daysLeft != null && daysLeft >= 0 ? date : null;
  const booked = list.isPreferred ? upcoming : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={booked ? "Click to change the interview date" : undefined}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs whitespace-nowrap transition-colors",
          booked
            ? "border-transparent bg-surface-raised font-semibold text-foreground hover:border-foreground/30"
            : "border-border text-muted-foreground hover:border-primary hover:text-primary"
        )}
      >
        <CalendarDays className="size-3 shrink-0" aria-hidden />
        {booked && daysLeft != null
          ? `Interview ${format(parseISO(booked), "MMM d")}, ${inDays(daysLeft)}`
          : list.isPreferred && date
            ? "Set next interview"
            : "Set interview date"}
      </button>
      <InterviewDateDialog {...list} date={upcoming} open={open} onOpenChange={setOpen} />
    </>
  );
}
