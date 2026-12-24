import { getRequiredSession } from "@/lib/auth-server";
import { SUGGESTION_DAYS, type CalendarReview, type CalendarSuggestion } from "@/lib/calendar";
import { topicOf } from "@/lib/dashboard-insights";
import { prisma } from "@/lib/db";
import { planInterviewDay, withPlannedDates } from "@/lib/interview-plan";
import { loadStudyPlan } from "@/lib/interview-plan-data";
import { displayProblemTitle } from "@/lib/problem-identity";
import { estimateRecall, isFading } from "@/lib/recall";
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
  const [userProblems, attempts, { candidates, plan }] = await Promise.all([
    prisma.userProblem.findMany({ where: { userId }, include: { problem: true } }),
    prisma.attempt.findMany({
      where: { userId, date: { gte: subDays(now, 90) } },
      include: { problem: true },
      orderBy: { date: "asc" },
    }),
    loadStudyPlan(userId, now),
  ]);
  const day = plan && planInterviewDay({ userProblems, attempts, plan, now });
  const storedDates = new Map(userProblems.map((up) => [up.id, up.nextReviewDate?.getTime()]));

  const reviews = withPlannedDates(userProblems, plan, now).flatMap((up): CalendarReview[] => {
    if (!up.nextReviewDate) return [];
    const recall = estimateRecall(up.lastAttemptDate, up.reviewInterval, now);
    return [
          {
            id: up.id,
            slug: up.problem.slug,
            title: displayProblemTitle(up.problem),
            url: up.problem.url,
            platform: up.problem.platform,
            difficulty: up.problem.difficulty,
            topic: topicOf(up.problem),
            dueAt: up.nextReviewDate,
            recall,
            early: up.nextReviewDate.getTime() !== storedDates.get(up.id) && !isFading(recall),
          },
        ];
  });
  const queue = day?.upcoming ?? queueNewProblems({ userProblems, attempts, candidates, count: SUGGESTION_DAYS });
  const suggestions = queue.map(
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
      holdToday={!plan && mode === "review"}
      maxReviews={plan ? Infinity : BACKLOG_LIMIT}
      newPerDay={day?.upcomingPerDay}
      interviewDay={plan?.date}
    />
  );
}
