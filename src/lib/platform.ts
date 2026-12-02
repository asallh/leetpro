export type Platform = "leetcode" | "neetcode";

export const PLATFORMS: readonly Platform[] = ["leetcode", "neetcode"];

export function platformLabel(platform: string | null | undefined): string | null {
  if (platform === "neetcode") return "NeetCode";
  if (platform === "leetcode") return "LeetCode";
  return null;
}

/**
 * Title key used to recognise the same problem across sites: NeetCode often
 * uses its own slug ("two-integer-sum") for a LeetCode problem ("two-sum"),
 * but the title matches apart from case and punctuation.
 */
export function titleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/** Where the most recent attempt was solved, if it was recorded. */
export function lastAttemptPlatform(
  attempts: { date: Date; createdAt: Date; platform: string | null }[],
): Platform | null {
  let latest: (typeof attempts)[number] | null = null;
  for (const a of attempts) {
    if (
      !latest ||
      a.date.getTime() > latest.date.getTime() ||
      (a.date.getTime() === latest.date.getTime() && a.createdAt.getTime() > latest.createdAt.getTime())
    ) {
      latest = a;
    }
  }
  const p = latest?.platform;
  return p === "leetcode" || p === "neetcode" ? p : null;
}

export interface MergeCandidate {
  id: string;
  title: string;
  platform: string;
  leetcodeId: number | null;
}

/**
 * Pairs each NeetCode-only problem row with the LeetCode row for the same
 * problem, so their attempts can live on one entry. A NeetCode row with no
 * LeetCode twin (a NeetCode-only problem) is left alone. When several
 * LeetCode rows share a title, the lowest problem number wins.
 */
export function planDuplicateMerges(problems: MergeCandidate[]): { fromId: string; intoId: string }[] {
  const leetcodeByTitle = new Map<string, MergeCandidate>();
  for (const p of problems) {
    if (p.platform !== "leetcode") continue;
    const key = titleKey(p.title);
    if (!key) continue;
    const current = leetcodeByTitle.get(key);
    if (!current || (p.leetcodeId ?? Infinity) < (current.leetcodeId ?? Infinity)) {
      leetcodeByTitle.set(key, p);
    }
  }

  const merges: { fromId: string; intoId: string }[] = [];
  for (const p of problems) {
    if (p.platform !== "neetcode") continue;
    const into = leetcodeByTitle.get(titleKey(p.title));
    if (into && into.id !== p.id) merges.push({ fromId: p.id, intoId: into.id });
  }
  return merges;
}
