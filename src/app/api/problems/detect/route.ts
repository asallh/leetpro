import { Prisma, type Problem } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { leetcodeIdForNeetcodeSlug } from "@/lib/data/problem-lists";
import {
  identityRepair,
  isPlaceholderTitle,
  resolveProblemIdentity,
  withoutUniqueFields,
} from "@/lib/problem-identity";
import { findExistingProblem, findLeetcodeTwin, findProblemByTitle } from "@/lib/problem-twin";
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

  // Store and match every page under one identity: the problem number and
  // the real title. A stand-in such as "LeetCode 684" becomes "Redundant
  // Connection", so it can't start a second entry for the same problem.
  const identity = resolveProblemIdentity(data);
  data.leetcodeId = identity.leetcodeId ?? undefined;
  data.title = identity.title;

  // Log a NeetCode page against its LeetCode problem so each problem has
  // one entry; the attempt records which site it was solved on.
  if (data.platform === "neetcode") {
    const twin = await findLeetcodeTwin(data);
    if (twin) return NextResponse.json(await repairIdentity(twin));
  }

  // Problem rows are shared by every user, so a client may only create a
  // missing problem, never rewrite an existing one. A row that already has
  // this slug, problem number or title is returned (a NeetCode page logged
  // first holds the LeetCode number, and leetcode_id is unique), with only
  // a stand-in title or a missing number filled in from trusted data.
  const existing =
    (await findExistingProblem(data)) ??
    (isPlaceholderTitle(data.title, data.slug) ? null : await findProblemByTitle(data.title));
  if (existing) return NextResponse.json(await repairIdentity(existing));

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

/**
 * Give a row saved under a stand-in title ("LeetCode 684") its real name,
 * number and link (see identityRepair). If another row already holds the
 * slug or number, fix what doesn't clash and leave the rest to
 * scripts/merge-platform-duplicates.ts.
 */
async function repairIdentity(row: Problem): Promise<Problem> {
  const patch = identityRepair(row);
  if (!patch) return row;
  try {
    return await prisma.problem.update({ where: { id: row.id }, data: patch });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    const safe = withoutUniqueFields(patch);
    return safe ? prisma.problem.update({ where: { id: row.id }, data: safe }) : row;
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
