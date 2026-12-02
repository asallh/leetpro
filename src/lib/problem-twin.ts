import { prisma } from "@/lib/db";

/**
 * The LeetCode problem a NeetCode page is about. NeetCode often gives a
 * LeetCode problem its own slug ("two-integer-sum" for "two-sum"), so match
 * on slug, title or problem number. Read-only: a client can't relink a
 * shared problem row by sending a title.
 */
export function findLeetcodeTwin(input: { slug: string; title?: string | null; leetcodeId?: number | null }) {
  const title = input.title?.trim();
  return prisma.problem.findFirst({
    where: {
      platform: "leetcode",
      OR: [
        { slug: input.slug },
        ...(title ? [{ title: { equals: title, mode: "insensitive" as const } }] : []),
        ...(input.leetcodeId ? [{ leetcodeId: input.leetcodeId }] : []),
      ],
    },
    orderBy: { leetcodeId: "asc" },
  });
}
