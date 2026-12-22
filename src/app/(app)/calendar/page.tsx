import { getRequiredSession } from "@/lib/auth-server";
import { SUGGESTION_DAYS, type CalendarReview, type CalendarSuggestion } from "@/lib/calendar";
import { topicOf } from "@/lib/dashboard-insights";
import { prisma } from "@/lib/db";
import { preferredCandidates } from "@/lib/preferred-candidates";
import { displayProblemTitle } from "@/lib/problem-identity";
import { estimateRecall } from "@/lib/recall";
import { BACKLOG_LIMIT, queueNewProblems, recommendNextAction } from "@/lib/recommendations";
import { subDays } from "date-fns";
import { Suspense } from "react";
import Loading from "../loading";
import { ReviewCalendar } from "./review-calendar";

export default function CalendarPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CalendarContent />
    </Suspense>
  );
}

async function CalendarContent() {
  const session = await getRequiredSession();
  const userId = session.user.id;
  const now = new Date();

  // Same inputs as Today, so both pages suggest the same next problem.
  const [userProblems, attempts, user] = await Promise.all([
    prisma.userProblem.findMany({ where: { userId }, include: { problem: true } }),
    prisma.attempt.findMany({
      where: { userId, date: { gte: subDays(now, 90) } },
      include: { problem: true },
      orderBy: { date: "asc" },
    }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { preferredListId: true } }),
  ]);
  const candidates = await preferredCandidates(user.preferredListId);

  const reviews = userProblems.flatMap((up): CalendarReview[] =>
    up.nextReviewDate
      ? [
          {
            id: up.id,
            slug: up.problem.slug,
            title: displayProblemTitle(up.problem),
            url: up.problem.url,
            platform: up.problem.platform,
            difficulty: up.problem.difficulty,
            topic: topicOf(up.problem),
            dueAt: up.nextReviewDate,
            recall: estimateRecall(up.lastAttemptDate, up.reviewInterval, now),
          },
        ]
      : [],
  );
  const suggestions = queueNewProblems({ userProblems, attempts, candidates, count: SUGGESTION_DAYS }).map(
    ({ problem, topic, reason }): CalendarSuggestion => ({
      id: problem.id,
      title: displayProblemTitle(problem),
      url: problem.url,
      platform: problem.platform,
      difficulty: problem.difficulty,
      topic,
      reason,
    }),
  );
  const { mode } = recommendNextAction({ userProblems, attempts, candidates, now });

  return (
    <ReviewCalendar
      reviews={reviews}
      suggestions={suggestions}
      now={now}
      holdToday={mode === "review"}
      maxReviews={BACKLOG_LIMIT}
    />
  );
}
