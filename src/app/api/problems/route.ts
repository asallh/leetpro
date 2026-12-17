import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { limitUser } from "@/lib/rate-limit";
import { problemFiltersSchema } from "@/lib/validations";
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
  // Unknown enum values would make Prisma throw, so reject them up front.
  const filters = problemFiltersSchema.safeParse({
    difficulty: searchParams.get("difficulty") || undefined,
    status: searchParams.get("status") || undefined,
  });
  if (!filters.success) {
    return NextResponse.json({ error: filters.error.flatten() }, { status: 400 });
  }
  const { difficulty, status } = filters.data;
  const topic = searchParams.get("topic");
  const list = searchParams.get("list");

  const userProblems = await prisma.userProblem.findMany({
    where: {
      userId: session.user.id,
      ...(status && { status }),
      problem: {
        ...(difficulty && { difficulty }),
        ...(topic && { topics: { has: topic } }),
        ...(list && { lists: { has: list } }),
      },
    },
    include: { problem: true },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json(userProblems);
}
