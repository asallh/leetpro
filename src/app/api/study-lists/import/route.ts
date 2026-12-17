import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LeetCodeError, fetchLeetCodeList } from "@/lib/leetcode-client";
import { parseListSource } from "@/lib/leetcode-list-import";
import { limitUser } from "@/lib/rate-limit";
import { readJson } from "@/lib/request";
import { importStudyListSchema } from "@/lib/validations";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

/**
 * Imports a LeetCode study plan, problem list or pasted problems as a study
 * list and, unless told not to, makes it the preferred list so the trainer
 * (dashboard recommendations and spaced-repetition reviews) works from it.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  const parsed = importStudyListSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const source = parseListSource(parsed.data.source);
  if (!source) {
    return NextResponse.json(
      { error: "Paste a LeetCode study plan or list link, or links to LeetCode problems." },
      { status: 400 }
    );
  }

  const count = await prisma.studyList.count({ where: { userId: session.user.id } });
  if (count >= 20) {
    return NextResponse.json({ error: "Maximum of 20 custom lists reached" }, { status: 400 });
  }

  let fetched;
  try {
    fetched = await fetchLeetCodeList(source);
  } catch (error) {
    if (error instanceof LeetCodeError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    throw error;
  }
  if (fetched.problems.length === 0) {
    return NextResponse.json({ error: "None of those problems were found on LeetCode." }, { status: 422 });
  }

  // Problem rows are shared, so only add the missing ones and never rewrite
  // one that exists (same rule as /api/problems/detect). The data comes from
  // LeetCode, fetched here, and the link is built from the slug.
  await prisma.problem.createMany({
    data: fetched.problems.map((p) => ({
      title: p.title,
      slug: p.slug,
      difficulty: p.difficulty,
      url: `https://leetcode.com/problems/${p.slug}/`,
      platform: "leetcode",
      topics: p.topics,
      lists: [],
      leetcodeId: p.leetcodeId,
    })),
    skipDuplicates: true,
  });

  const userId = session.user.id;
  const list = await prisma.$transaction(async (tx) => {
    const created = await tx.studyList.create({
      data: {
        userId,
        name: fetched.name,
        description: "Imported from LeetCode",
        problemIds: fetched.problems.map((p) => p.leetcodeId),
      },
    });
    if (parsed.data.train) {
      await tx.user.update({ where: { id: userId }, data: { preferredListId: created.id } });
    }
    return created;
  });

  const requested = source.kind === "problems" ? source.slugs.length : fetched.problems.length;
  return NextResponse.json(
    { list, imported: fetched.problems.length, notFound: requested - fetched.problems.length, training: parsed.data.train },
    { status: 201 }
  );
}
