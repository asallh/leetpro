import { CATALOG, type CatalogProblem, roadmapTopic } from "@/lib/data/catalog";

export type SuggestedProblem = CatalogProblem & {
  reason: string;
};

export function suggestForList(
  seedIds: number[],
  trackedIds: Set<number>,
  limit = 10
): SuggestedProblem[] {
  if (seedIds.length === 0) return [];

  const seedSet = new Set(seedIds);
  const topicCounts = new Map<string, number>();
  const difficultyCounts = new Map<string, number>();

  for (const p of CATALOG) {
    if (!seedSet.has(p.leetcodeId)) continue;
    const topic = roadmapTopic(p);
    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
    difficultyCounts.set(p.difficulty, (difficultyCounts.get(p.difficulty) ?? 0) + 1);
  }

  const topDifficulty = [...difficultyCounts.entries()].sort(
    (a, b) => b[1] - a[1]
  )[0]?.[0] ?? "medium";

  const candidates = CATALOG.filter(
    (p) =>
      !seedSet.has(p.leetcodeId) &&
      !trackedIds.has(p.leetcodeId) &&
      topicCounts.has(roadmapTopic(p))
  );

  const scored = candidates.map((p) => {
    const topic = roadmapTopic(p);
    const topicScore = topicCounts.get(topic) ?? 0;
    const diffMatch = p.difficulty === topDifficulty ? 2 : 0;
    const listBonus = p.lists.length;
    return { ...p, score: topicScore * 3 + diffMatch + listBonus, topic };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((p) => ({
    id: p.id,
    title: p.title,
    difficulty: p.difficulty,
    url: p.url,
    leetcodeId: p.leetcodeId,
    platform: p.platform,
    topics: p.topics,
    lists: p.lists,
    reason: `Matches your list's focus on ${p.topic}.`,
  }));
}
