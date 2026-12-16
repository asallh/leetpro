import { CATALOG, type CatalogProblem } from "@/lib/data/catalog";
import { leetcodeIdForNeetcodeSlug, leetcodeSlug } from "@/lib/data/problem-lists";
import { titleKey } from "@/lib/platform";

/**
 * One problem can reach LeetPro under several names: its LeetCode number
 * ("684"), a numbered title ("684. Redundant Connection"), its title, its
 * LeetCode slug or its NeetCode slug. A row saved under a stand-in such as
 * "LeetCode 684" was never matched to "Redundant Connection", so the solve
 * landed on a second entry and the review for the real one stayed due
 * (issue #54). The first seed saved every NeetCode 150 problem outside
 * Blind 75 as "LeetCode <id>" (slug "leetcode-<id>", topic "Unknown"). These helpers boil every form down to one identity: the
 * problem number when it can be known, and the problem's real title.
 */

const CATALOG_BY_ID = new Map<number, CatalogProblem>(CATALOG.map((p) => [p.leetcodeId, p]));
const CATALOG_ID_BY_TITLE_KEY = new Map(CATALOG.map((p) => [titleKey(p.title), p.leetcodeId]));

// "LeetCode 684", "leetcode #684", "LC684", "Problem 684", "684", "684."
const PLACEHOLDER = /^\s*(?:leet\s*code|lc|problem|question)?\s*(?:#|no\.?)?\s*(\d{1,5})\s*\.?\s*$/i;
// "684. Redundant Connection"
const NUMBERED = /^\s*(\d{1,5})\.\s*(\S.*)$/;

/** The problem number in a stand-in title such as "LeetCode 684", else null. */
export function placeholderNumber(title: string | null | undefined): number | null {
  const m = (title ?? "").match(PLACEHOLDER);
  return m ? Number(m[1]) : null;
}

/**
 * Whether a title is a stand-in rather than the problem's name: empty, only
 * a number ("LeetCode 684"), or the raw slug the page was read from.
 */
export function isPlaceholderTitle(title: string | null | undefined, slug?: string | null): boolean {
  const t = (title ?? "").trim();
  return t === "" || placeholderNumber(t) != null || (!!slug && t === slug);
}

/** The curated title for a problem number, when it is on one of the lists. */
export function catalogTitle(leetcodeId: number | null | undefined): string | null {
  return leetcodeId == null ? null : (CATALOG_BY_ID.get(leetcodeId)?.title ?? null);
}

function catalogIdForName(name: string | null | undefined): number | null {
  const key = titleKey(name ?? "");
  return key ? (CATALOG_ID_BY_TITLE_KEY.get(key) ?? null) : null;
}

/** "redundant-connection" -> "Redundant Connection"; null when that is a stand-in too. */
function titleFromSlug(slug: string | null | undefined): string | null {
  if (!slug || !/[a-z]/i.test(slug)) return null;
  const title = slug
    .split("-")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
  return isPlaceholderTitle(title) ? null : title;
}

/** The problem number a set of identifiers points at, or null when none does. */
function resolveNumber(input: {
  slug?: string | null;
  title?: string | null;
  leetcodeId?: number | null;
  platform?: string | null;
}): number | null {
  const raw = (input.title ?? "").trim();
  const numbered = raw.match(NUMBERED);
  return (
    input.leetcodeId ??
    (numbered ? Number(numbered[1]) : null) ??
    placeholderNumber(raw) ??
    (input.platform === "neetcode" && input.slug ? (leetcodeIdForNeetcodeSlug(input.slug) ?? null) : null) ??
    (isPlaceholderTitle(raw, input.slug) ? null : catalogIdForName(raw)) ??
    catalogIdForName(input.slug)
  );
}

/**
 * The identity a detected problem should be stored and matched under: its
 * problem number (given, read from the title, or looked up from the NeetCode
 * slug or the curated lists) and its real title. A stand-in title is
 * replaced by the curated one, or else by the slug written as words.
 */
export function resolveProblemIdentity(input: {
  slug: string;
  title?: string | null;
  leetcodeId?: number | null;
  platform?: string | null;
}): { leetcodeId: number | null; title: string } {
  const raw = (input.title ?? "").trim();
  const leetcodeId = resolveNumber(input);
  const numbered = raw.match(NUMBERED);
  const title = isPlaceholderTitle(raw, input.slug)
    ? (catalogTitle(leetcodeId) ?? titleFromSlug(input.slug) ?? (raw || input.slug))
    : numbered
      ? numbered[2].trim()
      : raw;
  return { leetcodeId, title };
}

/**
 * The name to show for a stored problem. Rows saved before stand-ins were
 * resolved may still be titled "LeetCode 684"; show the real name instead.
 */
export function displayProblemTitle(problem: { title: string; slug?: string | null; leetcodeId?: number | null }): string {
  if (!isPlaceholderTitle(problem.title, problem.slug)) return problem.title;
  return (
    catalogTitle(problem.leetcodeId ?? placeholderNumber(problem.title)) ??
    titleFromSlug(problem.slug) ??
    problem.title
  );
}

export interface IdentityRow {
  id: string;
  title: string;
  slug: string;
  platform: string;
  leetcodeId: number | null;
}

/**
 * The key two rows share when they are the same problem: the problem number
 * when any identifier yields one, else the title. Null for a stand-in title
 * with no number, which can't be matched safely.
 */
export function problemIdentityKey(row: Omit<IdentityRow, "id">): string | null {
  const id = resolveNumber(row);
  if (id != null) return `#${id}`;
  if (isPlaceholderTitle(row.title, row.slug)) return null;
  const key = titleKey(row.title);
  return key ? `t:${key}` : null;
}

/**
 * Pairs each problem row with the row it duplicates, so a solve logged under
 * one identifier counts for the other. Rows with the same identity collapse
 * into one: the LeetCode row first, then the one holding the problem number,
 * then one with a real title.
 */
export function planIdentityMerges(rows: IdentityRow[]): { fromId: string; intoId: string }[] {
  const groups = new Map<string, IdentityRow[]>();
  for (const row of rows) {
    const key = problemIdentityKey(row);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }

  const rank = (r: IdentityRow) =>
    (r.platform === "leetcode" ? 4 : 0) + (r.leetcodeId != null ? 2 : 0) + (isPlaceholderTitle(r.title, r.slug) ? 0 : 1);

  const merges: { fromId: string; intoId: string }[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const into = group.reduce((best, r) => (rank(r) > rank(best) ? r : best));
    for (const r of group) if (r.id !== into.id) merges.push({ fromId: r.id, intoId: into.id });
  }
  return merges;
}

export interface RepairableProblem {
  title: string;
  slug: string;
  url: string;
  platform: string;
  leetcodeId: number | null;
  difficulty: string;
  topics: string[];
}

export type IdentityRepair = Partial<Pick<RepairableProblem, "title" | "slug" | "url" | "leetcodeId" | "topics">> & {
  difficulty?: CatalogProblem["difficulty"];
};

/** "leetcode-684": a slug made from a stand-in title. */
function isPlaceholderSlug(slug: string): boolean {
  return placeholderNumber(slug.replace(/-/g, " ")) != null;
}

/**
 * What to change on a stored row so it carries its real identity: the
 * problem number when it is missing, and for a stand-in row ("LeetCode 684")
 * the curated title, difficulty, topic and LeetCode link. Uses only the row
 * itself and the curated lists, never client input, since problem rows are
 * shared. Null when the row is already right.
 */
export function identityRepair(row: RepairableProblem): IdentityRepair | null {
  const patch: IdentityRepair = {};
  const leetcodeId = row.leetcodeId ?? resolveNumber(row);
  if (row.leetcodeId == null && leetcodeId != null) patch.leetcodeId = leetcodeId;

  if (isPlaceholderTitle(row.title, row.slug)) {
    const curated = leetcodeId == null ? undefined : CATALOG_BY_ID.get(leetcodeId);
    const title = curated?.title ?? titleFromSlug(row.slug);
    if (title && title !== row.title) patch.title = title;
    if (curated) {
      if (curated.difficulty !== row.difficulty) patch.difficulty = curated.difficulty;
      if (row.topics.length === 0 || row.topics.every((t) => t === "Unknown")) patch.topics = curated.topics;
      if (row.platform === "leetcode" && isPlaceholderSlug(row.slug)) {
        patch.slug = leetcodeSlug(curated.title);
        patch.url = `https://leetcode.com/problems/${patch.slug}/`;
      }
    }
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** A repair without the fields another row may already hold (slug, link, number). */
export function withoutUniqueFields(patch: IdentityRepair): IdentityRepair | null {
  const safe: IdentityRepair = { ...patch };
  delete safe.slug;
  delete safe.url;
  delete safe.leetcodeId;
  return Object.keys(safe).length > 0 ? safe : null;
}
