import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { leetcodeIdForNeetcodeSlug } from "@/lib/data/problem-lists";
import { findExistingProblem, findLeetcodeTwin } from "@/lib/problem-twin";
import { limitUser } from "@/lib/rate-limit";
import { readJson } from "@/lib/request";
import { detectProblemSchema } from "@/lib/validations";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import type { z } from "zod";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  const body = await readJson(request);
  const parsed = detectProblemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;

  // NeetCode pages don't carry the LeetCode number, and some retitle the
  // problem, so look the number up from the NeetCode slug. Without it the
  // problem never matches the NeetCode 150 / Blind 75 maps.
  if (data.platform === "neetcode" && data.leetcodeId == null) {
    data.leetcodeId = leetcodeIdForNeetcodeSlug(data.slug);
  }

  // Log a NeetCode page against its LeetCode problem so each problem has
  // one entry; the attempt records which site it was solved on.
  if (data.platform === "neetcode") {
    const twin = await findLeetcodeTwin(data);
    if (twin) return NextResponse.json(twin);
  }

  // Problem rows are shared by every user, so a client may only create a
  // missing problem, never rewrite an existing one. A row that already has
  // this slug or problem number is returned as is: a NeetCode page logged
  // first holds the LeetCode number, and leetcode_id is unique.
  const existing = await findExistingProblem(data);
  if (existing) return NextResponse.json(existing);

  // The link is built here from the slug so no one can point a problem at
  // another site.
  const url =
    data.platform === "neetcode"
      ? `https://neetcode.io/problems/${data.slug}`
      : `https://leetcode.com/problems/${data.slug}/`;

  try {
    const problem = await createProblem(data, url);
    return NextResponse.json(problem);
  } catch (error) {
    // Another request created the row between the lookup and the insert.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const raced = await findExistingProblem(data);
      if (raced) return NextResponse.json(raced);
    }
    throw error;
  }
}

function createProblem(data: z.infer<typeof detectProblemSchema>, url: string) {
  return prisma.problem.create({
    data: {
      title: data.title,
      slug: data.slug,
      difficulty: data.difficulty,
      url,
      platform: data.platform,
      topics: data.topics ?? [],
      lists: data.lists ?? [],
      leetcodeId: data.leetcodeId,
      neetcodeId: data.neetcodeId,
    },
  });
}
