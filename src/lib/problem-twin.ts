import { prisma } from "@/lib/db";
import { pickExistingProblem, titleKey } from "@/lib/platform";

/**
 * The LeetCode problem a NeetCode page is about. NeetCode often gives a
 * LeetCode problem its own slug ("two-integer-sum" for "two-sum"), so match
 * on slug, the NeetCode slug a merge stored (neetcode_id), problem number, or
 * title by titleKey: the same rule scripts/merge-platform-duplicates.ts uses,
 * so a merged problem is never split again. Read-only: a client can't relink
 * a shared problem row by sending a title.
 */
export async function findLeetcodeTwin(input: { slug: string; title?: string | null; leetcodeId?: number | null }) {
  const key = titleKey(input.title?.slice(0, 200) ?? "");
  const leetcodeId = input.leetcodeId ?? -1;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM problem
    WHERE platform = 'leetcode'
      AND (
        slug = ${input.slug}
        OR neetcode_id = ${input.slug}
        OR leetcode_id = ${leetcodeId}
        OR (${key} <> '' AND regexp_replace(lower(title), '[^a-z0-9]+', '', 'g') = ${key})
      )
    ORDER BY leetcode_id ASC NULLS LAST
    LIMIT 1`;
  return rows[0] ? prisma.problem.findUnique({ where: { id: rows[0].id } }) : null;
}

/**
 * The problem row a page already has: the one with its slug, or the one that
 * holds its problem number. leetcode_id is unique, and a NeetCode page logged
 * first is saved with the LeetCode number, so creating a second row for that
 * number would fail. Read-only, like findLeetcodeTwin.
 */
export async function findExistingProblem(input: { slug: string; leetcodeId?: number | null }) {
  const rows = await prisma.problem.findMany({
    where: {
      OR: [{ slug: input.slug }, ...(input.leetcodeId != null ? [{ leetcodeId: input.leetcodeId }] : [])],
    },
    take: 2,
  });
  return pickExistingProblem(rows, input.slug);
}

/**
 * A row for the same problem under another slug and no problem number,
 * matched by title key on any platform (issue #54). Read-only, like the
 * lookups above.
 */
export async function findProblemByTitle(title: string) {
  const key = titleKey(title.slice(0, 200));
  if (!key) return null;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM problem
    WHERE regexp_replace(lower(title), '[^a-z0-9]+', '', 'g') = ${key}
    ORDER BY (platform = 'leetcode') DESC, leetcode_id ASC NULLS LAST
    LIMIT 1`;
  return rows[0] ? prisma.problem.findUnique({ where: { id: rows[0].id } }) : null;
}
