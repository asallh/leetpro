import { leetcodeIdForNeetcodeSlug } from "./data/problem-lists";

export type Platform = "leetcode" | "neetcode";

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
  slug?: string;
}

/**
 * Pairs each NeetCode-only problem row with the LeetCode row for the same
 * problem, so their attempts can live on one entry. Rows match by problem
 * number (the row's own, or the one its NeetCode slug maps to) or else by
 * title. A NeetCode row with no LeetCode twin (a NeetCode-only problem) is
 * left alone. When several LeetCode rows share a title, the lowest problem
 * number wins.
 */
export function planDuplicateMerges(problems: MergeCandidate[]): { fromId: string; intoId: string }[] {
  const leetcodeByTitle = new Map<string, MergeCandidate>();
  const leetcodeById = new Map<number, MergeCandidate>();
  for (const p of problems) {
    if (p.platform !== "leetcode") continue;
    if (p.leetcodeId != null) leetcodeById.set(p.leetcodeId, p);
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
    const id = neetcodeRowLeetcodeId(p);
    const into = (id != null ? leetcodeById.get(id) : undefined) ?? leetcodeByTitle.get(titleKey(p.title));
    if (into && into.id !== p.id) merges.push({ fromId: p.id, intoId: into.id });
  }
  return merges;
}

/** The LeetCode number a NeetCode row stands for: its own, or its slug's. */
export function neetcodeRowLeetcodeId(p: Pick<MergeCandidate, "leetcodeId" | "slug">): number | null {
  return p.leetcodeId ?? (p.slug ? leetcodeIdForNeetcodeSlug(p.slug) : undefined) ?? null;
}

/**
 * Of the rows that match a page by slug or by problem number, the one to log
 * against: the row with the page's own slug, or else the row that already
 * holds the number (a NeetCode page logged before its LeetCode page).
 */
export function pickExistingProblem<T extends { slug: string }>(rows: T[], slug: string): T | null {
  return rows.find((r) => r.slug === slug) ?? rows[0] ?? null;
}
