import { roadmapTopic } from "@/lib/data/catalog";
import type { UserProblemLike } from "@/lib/dashboard-metrics";
import { listLeetcodeId } from "@/lib/list-match";
import { DUE_RECALL, estimateRecall } from "@/lib/recall";
import {
  queueNewProblems,
  rankReviews,
  weakTopicMap,
  type CandidateProblem,
  type NewPick,
  type ReviewPick,
} from "@/lib/recommendations";
import type { AttemptLike } from "@/lib/dashboard-metrics";

/**
 * Training toward an interview date, for the problems on the preferred list.
 *
 * - Reviews come sooner: the recall at which one is due climbs from DUE_RECALL,
 *   RAMP_DAYS out, to PEAK_RECALL on the day.
 * - New problems are paced to finish the list before the last TAPER_DAYS, spread
 *   across topics so a list that won't fit still gets covered broadly.
 * - The last TAPER_DAYS are reviews only, unless everything tried is ready.
 *
 * Everything here is worked out on read. The stored schedule never changes, so
 * moving or removing the date takes effect at once and leaves nothing behind.
 */

/** Days out when reviews start coming sooner. */
export const RAMP_DAYS = 28;
/** Recall that makes a review due on interview day. */
export const PEAK_RECALL = 0.9;
/** Estimated recall on interview day that counts as ready. */
export const READY_RECALL = 0.8;
/** Final days kept for reviews. */
export const TAPER_DAYS = 3;
/** Most problems in a day, new and review together. */
export const MAX_PER_DAY = 8;
/** Most new problems in a day. */
export const MAX_NEW_PER_DAY = 4;
/** Ready problems that make a topic ready (or all of them, if the list has fewer). */
export const READY_PER_TOPIC = 2;
/** An interval this long means the last attempt was confidence 4 or 5 (see BASE_INTERVALS). */
const CONFIDENT_INTERVAL = 7;

const DAY_MS = 86_400_000;

export type InterviewPlan = {
  /** The interview's calendar day, yyyy-MM-dd. */
  date: string;
  timeZone: string;
  /** Calendar days from today to the interview; 0 on the day. */
  daysLeft: number;
  /** The preferred list, minus problems we know nothing about. */
  problems: CandidateProblem[];
  /** LeetCode numbers of `problems`. */
  listIds: ReadonlySet<number>;
};

/** A tracked problem row. `slug` helps match NeetCode rows to the list. */
export type PlannedProblem = UserProblemLike & {
  problemId: string;
  problem: UserProblemLike["problem"] & { slug?: string };
};

export function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day of an instant in a time zone, yyyy-MM-dd. */
export function dayIn(timeZone: string, at: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Whole calendar days between two yyyy-MM-dd days. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

/** Whether a yyyy-MM-dd day is already over in a time zone. */
export function hasPassed(date: string, timeZone: string, now: Date): boolean {
  // Both are yyyy-MM-dd, so they compare as text.
  return date < dayIn(timeZone, now);
}

/** The plan in force now, or null without a date, without a list, or once the day has passed. */
export function buildInterviewPlan({
  interviewDate,
  timeZone,
  candidates,
  now,
}: {
  /** As stored: midnight UTC of the calendar day. */
  interviewDate: Date | null;
  timeZone: string | null;
  /** Problems on the preferred list; undefined when there is none. */
  candidates: CandidateProblem[] | undefined;
  now: Date;
}): InterviewPlan | null {
  if (!interviewDate || !candidates) return null;
  const problems = candidates.filter((c) => c.leetcodeId != null && c.topics[0] && c.topics[0] !== "Unknown");
  if (problems.length === 0) return null;
  const zone = timeZone && isTimeZone(timeZone) ? timeZone : "UTC";
  const date = interviewDate.toISOString().slice(0, 10);
  const daysLeft = daysBetween(dayIn(zone, now), date);
  if (daysLeft < 0) return null;
  return { date, timeZone: zone, daysLeft, problems, listIds: new Set(problems.map((p) => p.leetcodeId!)) };
}

/** Recall at which a review is due, this many days before the interview. */
export function recallTarget(daysLeft: number): number {
  const closeness = 1 - Math.min(Math.max(daysLeft, 0), RAMP_DAYS) / RAMP_DAYS;
  return DUE_RECALL + (PEAK_RECALL - DUE_RECALL) * closeness;
}

function onList(up: PlannedProblem, plan: InterviewPlan): boolean {
  const id = listLeetcodeId(up.problem);
  return id != null && plan.listIds.has(id);
}

/** Last attempt went well, and it should still be remembered on the day with no more practice. */
export function isReady(up: PlannedProblem, plan: InterviewPlan, now: Date): boolean {
  if (up.reviewInterval < CONFIDENT_INTERVAL) return false;
  const onTheDay = new Date(now.getTime() + plan.daysLeft * DAY_MS);
  return (estimateRecall(up.lastAttemptDate, up.reviewInterval, onTheDay) ?? 0) >= READY_RECALL;
}

/**
 * When a problem should be reviewed under the plan: never later than its stored
 * date, and never earlier than the day after the last attempt. A date the plan
 * would have put in the past comes back as now, since it isn't really overdue.
 */
export function plannedReviewDate(up: PlannedProblem, plan: InterviewPlan | null, now: Date): Date | null {
  const stored = up.nextReviewDate;
  if (!plan || !stored || !up.lastAttemptDate || stored <= now) return stored;
  if (plan.daysLeft === 0 || !onList(up, plan)) return stored;

  const last = up.lastAttemptDate.getTime();
  const doneToday = dayIn(plan.timeZone, up.lastAttemptDate) === dayIn(plan.timeZone, now);
  // In the final days anything shaky gets daily practice.
  if (plan.daysLeft <= TAPER_DAYS && !doneToday && !isReady(up, plan, now)) return now;

  for (let t = last + DAY_MS; t < stored.getTime(); t += DAY_MS) {
    const at = new Date(t);
    const left = daysBetween(dayIn(plan.timeZone, at), plan.date);
    if (left <= 0) break;
    if (estimateRecall(up.lastAttemptDate, up.reviewInterval, at)! <= recallTarget(left)) {
      return at < now ? now : at;
    }
  }
  return stored;
}

/** The same rows with their planned review dates. Returned as is without a plan. */
export function withPlannedDates<T extends PlannedProblem>(userProblems: T[], plan: InterviewPlan | null, now: Date): T[] {
  if (!plan) return userProblems;
  return userProblems.map((up) => ({ ...up, nextReviewDate: plannedReviewDate(up, plan, now) }));
}

/** New problems to start today, given how many are untried and the days left. */
export function newPerDay(untried: number, daysLeft: number): number {
  const days = daysLeft - TAPER_DAYS;
  if (untried <= 0 || days <= 0) return 0;
  return Math.min(MAX_NEW_PER_DAY, Math.max(1, Math.ceil(untried / days)));
}

/** How many of the untried problems there is time to start. */
export function reachable(untried: number, daysLeft: number): number {
  return Math.min(untried, Math.max(0, daysLeft - TAPER_DAYS) * MAX_NEW_PER_DAY);
}

export type Readiness = {
  problems: { ready: number; total: number };
  topics: { ready: number; total: number };
};

export function buildReadiness(userProblems: PlannedProblem[], plan: InterviewPlan, now: Date): Readiness {
  const readyIds = new Set(
    userProblems.filter((up) => isReady(up, plan, now)).map((up) => listLeetcodeId(up.problem))
  );
  const topics = new Map<string, { ready: number; total: number }>();
  for (const p of plan.problems) {
    const topic = roadmapTopic(p);
    const row = topics.get(topic) ?? { ready: 0, total: 0 };
    row.total++;
    if (readyIds.has(p.leetcodeId)) row.ready++;
    topics.set(topic, row);
  }
  const rows = [...topics.values()];
  return {
    problems: { ready: rows.reduce((n, t) => n + t.ready, 0), total: plan.problems.length },
    topics: {
      ready: rows.filter((t) => t.ready >= Math.min(READY_PER_TOPIC, t.total)).length,
      total: rows.length,
    },
  };
}

export type InterviewDay = {
  reviews: ReviewPick[];
  /** Due today but past the day's limit. */
  reviewsRemaining: number;
  newProblems: NewPick[];
  /** Different problems already logged today. */
  doneToday: number;
  /** List problems never tried. */
  untried: number;
  /** How many of `untried` there is time for. */
  reachable: number;
  readiness: Readiness;
  /** New problems for each day from today up to the interview, in order. */
  upcoming: NewPick[];
  /** How many of `upcoming` belong to each day, today first. */
  upcomingPerDay: number[];
};

/** What to do today, and the new problems planned for every day until the interview. */
export function planInterviewDay({
  userProblems,
  attempts,
  plan,
  now,
}: {
  /** Rows with their stored dates. */
  userProblems: PlannedProblem[];
  attempts: (AttemptLike & { problemId: string })[];
  plan: InterviewPlan;
  now: Date;
}): InterviewDay {
  const today = dayIn(plan.timeZone, now);
  const listed = userProblems.filter((up) => onList(up, plan));
  const tried = new Set(listed.map((up) => listLeetcodeId(up.problem)));
  const untriedProblems = plan.problems.filter((p) => !tried.has(p.leetcodeId));
  const untried = untriedProblems.length;

  const loggedToday = new Map<string, number>();
  for (const a of attempts) {
    if (dayIn(plan.timeZone, a.date) !== today) continue;
    loggedToday.set(a.problemId, (loggedToday.get(a.problemId) ?? 0) + 1);
  }
  const doneToday = loggedToday.size;
  const startedToday = listed.filter((up) => loggedToday.get(up.problemId) === up.totalAttempts).length;

  // A review due later today is part of today's set.
  const planned = withPlannedDates(userProblems, plan, now).map((up) =>
    up.nextReviewDate && up.nextReviewDate > now && dayIn(plan.timeZone, up.nextReviewDate) === today
      ? { ...up, nextReviewDate: now }
      : up
  );
  const due =
    plan.daysLeft === 0
      ? []
      : rankReviews(planned, weakTopicMap(attempts), now).sort((a, b) => a.recall - b.recall);

  // Pace from the start of the day, so finishing one doesn't shrink today's share.
  let quota = Math.max(0, newPerDay(untried + startedToday, plan.daysLeft) - startedToday);
  const tapering = plan.daysLeft > 0 && plan.daysLeft <= TAPER_DAYS;
  if (tapering && due.length === 0 && listed.every((up) => isReady(up, plan, now))) {
    quota = Math.max(0, MAX_NEW_PER_DAY - startedToday);
  }

  const room = Math.max(0, MAX_PER_DAY - doneToday);
  const newToday = Math.min(quota, room, untried);
  const reviews = due.slice(0, room - newToday);

  const upcomingPerDay = plan.daysLeft === 0 ? [] : [newToday];
  let left = untried - newToday;
  for (let d = plan.daysLeft - 1; d > 0; d--) {
    const n = Math.min(left, newPerDay(left, d));
    upcomingPerDay.push(n);
    left -= n;
  }
  const upcoming = queueNewProblems({
    userProblems,
    attempts,
    candidates: untriedProblems,
    count: upcomingPerDay.reduce((a, b) => a + b, 0),
    rotateTopics: true,
  });

  return {
    reviews,
    reviewsRemaining: due.length - reviews.length,
    newProblems: upcoming.slice(0, newToday),
    doneToday,
    untried,
    reachable: Math.min(untried, Math.max(newToday, reachable(untried, plan.daysLeft))),
    readiness: buildReadiness(userProblems, plan, now),
    upcoming,
    upcomingPerDay,
  };
}

/** The interview's day in words, e.g. "Friday, January 8". */
export function interviewDayLabel(date: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));
}
