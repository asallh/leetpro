import { auth } from "@/lib/auth";
import { trackFirstProblem } from "@/lib/analytics";
import { prisma } from "@/lib/db";
import { reportedReview } from "@/lib/interview-plan-data";
import { lockUserProblem } from "@/lib/problem-lock";
import { limitUser } from "@/lib/rate-limit";
import { clampLimit, readJson } from "@/lib/request";
import { calculateNextReview } from "@/lib/spaced-repetition";
import { logAttemptSchema } from "@/lib/validations";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  const body = await readJson(request);
  const parsed = logAttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  const userId = session.user.id;

  // A client can hold the id of a problem that has since been merged away.
  // Answer 404 so it re-detects, rather than a foreign-key 500.
  const problemExists = await prisma.problem.findUnique({ where: { id: data.problemId }, select: { id: true } });
  if (!problemExists) {
    return NextResponse.json({ error: "Problem not found. Reload the problem page and try again." }, { status: 404 });
  }

  const attempt = await prisma.$transaction(async (tx) => {
    // Read the schedule under the same lock a remove takes, so the two can't
    // interleave and write a schedule built from stale numbers.
    await lockUserProblem(tx, userId, data.problemId);

    const existingStatus = await tx.userProblem.findUnique({
      where: { userId_problemId: { userId, problemId: data.problemId } },
    });

    const attemptCount = await tx.attempt.count({
      where: { userId, problemId: data.problemId },
    });

    const review = calculateNextReview({
      confidence: data.confidence,
      currentInterval: existingStatus?.reviewInterval ?? 0,
      currentStatus: existingStatus?.status ?? "new_problem",
      lastAttemptDate: existingStatus?.lastAttemptDate,
    });

    const attempt = await tx.attempt.create({
      data: {
        userId,
        problemId: data.problemId,
        timeMinutes: data.timeMinutes,
        result: data.result,
        confidence: data.confidence,
        helpUsed: data.helpUsed,
        approach: data.approach,
        notes: data.notes,
        solution: data.solution,
        language: data.language,
        platform: data.platform ?? null,
        prevInterval: existingStatus?.reviewInterval ?? 0,
        prevStatus: existingStatus?.status ?? "new_problem",
        patterns: data.patterns ?? [],
        attemptNumber: attemptCount + 1,
      },
    });
    await tx.userProblem.upsert({
      where: { userId_problemId: { userId, problemId: data.problemId } },
      update: {
        totalAttempts: attemptCount + 1,
        lastAttemptDate: new Date(),
        bestConfidence: Math.max(
          data.confidence,
          existingStatus?.bestConfidence ?? 0
        ),
        status: review.newStatus,
        nextReviewDate: review.nextReviewDate,
        reviewInterval: review.newInterval,
      },
      create: {
        userId,
        problemId: data.problemId,
        totalAttempts: 1,
        lastAttemptDate: new Date(),
        bestConfidence: data.confidence,
        status: review.newStatus,
        nextReviewDate: review.nextReviewDate,
        reviewInterval: review.newInterval,
      },
    });

    return attempt;
  });

  const totalAttempts = await prisma.attempt.count({ where: { userId } });
  if (totalAttempts === 1) {
    trackFirstProblem(userId);
  }

  return NextResponse.json({ ...attempt, ...(await reportedReview(userId, data.problemId)) });
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiRead");
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const limit = clampLimit(searchParams.get("limit"), 20, 100);

  const attempts = await prisma.attempt.findMany({
    where: { userId: session.user.id },
    include: { problem: true },
    orderBy: { date: "desc" },
    take: limit,
  });

  return NextResponse.json(attempts);
}
