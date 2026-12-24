import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { listLeetcodeId } from "@/lib/list-match";
import { suggestForList } from "@/lib/list-suggestions";
import { limitUser } from "@/lib/rate-limit";
import { readJson } from "@/lib/request";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiRead");
  if (limited) return limited;

  const body = (await readJson(request)) as { problemIds?: unknown } | null | undefined;
  const problemIds: number[] = Array.isArray(body?.problemIds)
    ? body.problemIds
        .filter(
          (id: unknown): id is number =>
            typeof id === "number" && Number.isInteger(id) && id > 0
        )
        .slice(0, 500)
    : [];

  if (problemIds.length === 0) {
    return NextResponse.json({ suggestions: [] });
  }

  const userProblems = await prisma.userProblem.findMany({
    where: { userId: session.user.id },
    select: { problem: { select: { leetcodeId: true, slug: true, title: true } } },
  });
  const trackedIds = new Set(
    userProblems
      .map((up) => listLeetcodeId(up.problem))
      .filter((id): id is number => id != null)
  );

  const suggestions = suggestForList(problemIds, trackedIds);

  return NextResponse.json({ suggestions });
}
