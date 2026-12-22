import { CATALOG } from "@/lib/data/catalog";
import { prisma } from "@/lib/db";
import { CATALOG_IDS, extraCandidates } from "@/lib/leetcode-list-import";
import { builtInListProblemIds, parsePreferredListId } from "@/lib/preferred-list";
import type { CandidateProblem } from "@/lib/recommendations";

/**
 * Problems that can be suggested as new for a user's preferred list. Undefined
 * when no list is set (or it is empty), so the recommender uses the catalog.
 */
export async function preferredCandidates(preferredListId: string | null): Promise<CandidateProblem[] | undefined> {
  const ref = parsePreferredListId(preferredListId);
  let ids: number[] = [];
  if (ref?.kind === "builtin") {
    ids = builtInListProblemIds(ref.key);
  } else if (ref?.kind === "custom") {
    const list = await prisma.studyList.findUnique({ where: { id: ref.id } });
    ids = list?.problemIds ?? [];
  }
  if (ids.length === 0) return undefined;

  const idSet = new Set(ids);
  const candidates: CandidateProblem[] = CATALOG.filter((p) => idSet.has(p.leetcodeId));
  // Imported LeetCode lists can hold problems outside the catalog.
  const outside = ids.filter((id) => !CATALOG_IDS.has(id));
  if (outside.length === 0) return candidates;
  const extraRows = await prisma.problem.findMany({
    where: { leetcodeId: { in: outside }, platform: "leetcode" },
  });
  return [...candidates, ...extraCandidates(outside, extraRows)];
}
