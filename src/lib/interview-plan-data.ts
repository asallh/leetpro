import { prisma } from "@/lib/db";
import { buildInterviewPlan, plannedReviewDate, type InterviewPlan, type PlannedProblem } from "@/lib/interview-plan";
import { preferredCandidates } from "@/lib/preferred-candidates";
import type { CandidateProblem } from "@/lib/recommendations";

/** What a user is studying: their preferred list's problems, and the interview plan if one is running. */
export async function loadStudyPlan(
  userId: string,
  now: Date
): Promise<{ candidates: CandidateProblem[] | undefined; plan: InterviewPlan | null }> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { preferredListId: true, interviewDate: true, interviewTimeZone: true },
  });
  const candidates = await preferredCandidates(user.preferredListId);
  const plan = buildInterviewPlan({
    interviewDate: user.interviewDate,
    timeZone: user.interviewTimeZone,
    candidates,
    now,
  });
  return { candidates, plan };
}

/**
 * The next review to report after an attempt is logged or edited. The extension
 * prints `reviewInterval` as "in N days", so it carries the planned wait.
 */
export async function reportedReview(userId: string, problemId: string) {
  const now = new Date();
  const [{ plan }, up] = await Promise.all([
    loadStudyPlan(userId, now),
    prisma.userProblem.findUnique({
      where: { userId_problemId: { userId, problemId } },
      include: { problem: true },
    }),
  ]);
  if (!up) return null;
  const nextReviewDate = plannedReviewDate(up satisfies PlannedProblem, plan, now);
  const moved = nextReviewDate != null && nextReviewDate.getTime() !== up.nextReviewDate?.getTime();
  return {
    nextReviewDate,
    reviewInterval: moved
      ? Math.max(1, Math.round((nextReviewDate.getTime() - (up.lastAttemptDate ?? now).getTime()) / 86_400_000))
      : up.reviewInterval,
  };
}
