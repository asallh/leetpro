import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findLeetcodeTwin } from "@/lib/problem-twin";
import { plannedReviewDate } from "@/lib/interview-plan";
import { loadStudyPlan } from "@/lib/interview-plan-data";
import { limitUser } from "@/lib/rate-limit";
import { estimateRecall } from "@/lib/recall";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiRead");
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug");
  if (!slug) {
    return NextResponse.json({ error: "slug is required" }, { status: 400 });
  }

  // On NeetCode, the attempts may live on the LeetCode problem it mirrors.
  // Older extension builds send no platform, so a slug miss still tries the
  // NeetCode slug a merge stored on the LeetCode row.
  const problem =
    searchParams.get("platform") === "neetcode"
      ? ((await findLeetcodeTwin({ slug, title: searchParams.get("title") })) ??
        (await prisma.problem.findUnique({ where: { slug } })))
      : ((await prisma.problem.findUnique({ where: { slug } })) ?? (await findLeetcodeTwin({ slug })));
  if (!problem) {
    return NextResponse.json({ found: false });
  }

  const userProblem = await prisma.userProblem.findUnique({
    where: {
      userId_problemId: {
        userId: session.user.id,
        problemId: problem.id,
      },
    },
  });

  if (!userProblem) {
    return NextResponse.json({
      found: true,
      tracked: false,
      problem: { id: problem.id, title: problem.title, difficulty: problem.difficulty },
    });
  }

  const attempts = await prisma.attempt.findMany({
    where: { userId: session.user.id, problemId: problem.id },
    orderBy: { date: "desc" },
    take: 5,
    select: {
      date: true,
      confidence: true,
      result: true,
      timeMinutes: true,
    },
  });

  const now = new Date();
  const { plan } = await loadStudyPlan(session.user.id, now);
  const recall = estimateRecall(
    userProblem.lastAttemptDate,
    userProblem.reviewInterval
  );

  return NextResponse.json({
    found: true,
    tracked: true,
    problem: { id: problem.id, title: problem.title, difficulty: problem.difficulty },
    stats: {
      totalAttempts: userProblem.totalAttempts,
      bestConfidence: userProblem.bestConfidence,
      status: userProblem.status,
      recall,
      nextReviewDate: plannedReviewDate({ ...userProblem, problem }, plan, now),
      lastAttemptDate: userProblem.lastAttemptDate,
    },
    recentAttempts: attempts,
  });
}
