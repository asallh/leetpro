import { addDays, differenceInMilliseconds } from "date-fns";

type ProblemStatus = "new_problem" | "learning" | "review" | "mastered";

interface ReviewInput {
  confidence: number;
  currentInterval: number;
  currentStatus: ProblemStatus;
  /** Date the interval counts from. Defaults to now. */
  from?: Date;
  /** The attempt before this one. Without it, the review counts as on time. */
  lastAttemptDate?: Date | null;
}

interface ReviewResult {
  nextReviewDate: Date;
  newInterval: number;
  newStatus: ProblemStatus;
}

const BASE_INTERVALS: Record<number, number> = {
  1: 1,
  2: 1,
  3: 3,
  4: 7,
  5: 14,
};

const MAX_INTERVAL = 180;
const DAY_MS = 86_400_000;

export function calculateNextReview(input: ReviewInput): ReviewResult {
  const { confidence, currentInterval, currentStatus } = input;
  const now = input.from ?? new Date();

  // Whole days, so a review a few hours ahead of its date still counts as on time.
  const waited = input.lastAttemptDate
    ? Math.max(0, Math.round(differenceInMilliseconds(now, input.lastAttemptDate) / DAY_MS))
    : currentInterval;
  const early = waited < currentInterval;

  let newInterval = BASE_INTERVALS[confidence] ?? 1;

  // Grow from the current interval, but never below the base for this
  // confidence: a 5 after a shaky attempt (interval 1) should still wait 14 days.
  if (confidence >= 4 && currentInterval > 0) {
    // Remembering something early proves less, so it keeps the interval instead of
    // doubling it, or doubles the days actually waited when that is longer.
    const grown = early ? Math.max(currentInterval, waited * 2) : currentInterval * 2;
    newInterval = Math.min(Math.max(newInterval, grown), MAX_INTERVAL);
  }

  if (confidence <= 2) {
    newInterval = 1;
  }

  let newStatus: ProblemStatus;
  if (confidence <= 2) {
    newStatus = "learning";
  } else if (confidence === 3) {
    newStatus = "review";
  } else if (currentStatus === "mastered") {
    // A confident check-in keeps it mastered; a 3 or below demotes it above.
    newStatus = "mastered";
  } else if (currentStatus === "review" && confidence >= 4 && currentInterval >= 14 && !early) {
    newStatus = "mastered";
  } else {
    newStatus = "review";
  }

  return {
    nextReviewDate: addDays(now, newInterval),
    newInterval,
    newStatus,
  };
}
