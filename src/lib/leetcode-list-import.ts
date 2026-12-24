import { CATALOG } from "@/lib/data/catalog";
import { topicOf } from "@/lib/dashboard-insights";
import type { CandidateProblem } from "@/lib/recommendations";

/**
 * Turning a LeetCode list into a LeetPro study list (issue #51).
 *
 * A user gives a study plan link, a problem-list link, or a paste of problem
 * links / "123. Two Sum" lines. The server fetches the problems from LeetCode
 * (src/lib/leetcode-client.ts), and the result is saved as an ordinary study
 * list and set as the preferred list, so the existing scheduler trains on it:
 * new problems come from the list and reviews follow calculateNextReview.
 */

/** Same cap as a study list (createStudyListSchema). */
export const MAX_IMPORT = 500;

export type ListSource =
  | { kind: "studyplan"; slug: string }
  | { kind: "favorite"; slug: string }
  | { kind: "problems"; slugs: string[] };

export type ImportedProblem = {
  leetcodeId: number;
  title: string;
  slug: string;
  difficulty: "easy" | "medium" | "hard";
  /** LeetCode topic tags, e.g. "Array". */
  topics: string[];
};

/** The shape LeetCode's GraphQL API gives a question. */
export type LeetCodeQuestion = {
  questionFrontendId?: string | null;
  title?: string | null;
  titleSlug?: string | null;
  difficulty?: string | null;
  topicTags?: { name?: string | null }[] | null;
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEETCODE_HOST = /^(?:www\.)?leetcode\.com$/i;

/** The slug LeetCode gives a title; same rule as prisma/seed.ts. */
export function titleToSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function leetcodePath(raw: string): string[] | null {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!LEETCODE_HOST.test(url.hostname)) return null;
  return url.pathname.split("/").filter(Boolean);
}

/**
 * What the user pasted: one study plan or problem-list link, or any number of
 * problem links and "123. Two Sum" lines (what copying a LeetCode list page
 * gives). Null when nothing in it points at LeetCode problems.
 */
export function parseListSource(input: string): ListSource | null {
  const text = input.trim();
  if (!text) return null;

  // A single list link.
  if (!/\s/.test(text)) {
    const path = leetcodePath(text);
    if (path && path.length >= 2 && SLUG.test(path[1].toLowerCase())) {
      const slug = path[1].toLowerCase();
      if (path[0] === "studyplan" || path[0] === "study-plan") return { kind: "studyplan", slug };
      if (path[0] === "problem-list" || path[0] === "list") return { kind: "favorite", slug };
    }
  }

  const slugs: string[] = [];
  const seen = new Set<string>();
  const add = (slug: string) => {
    if (!slug || !SLUG.test(slug) || seen.has(slug)) return;
    seen.add(slug);
    slugs.push(slug);
  };

  for (const line of text.split(/\r?\n/)) {
    const links = [...line.matchAll(/leetcode\.com\/problems\/([a-z0-9-]+)/gi)];
    if (links.length > 0) {
      for (const m of links) add(m[1].toLowerCase());
      continue;
    }
    // "1. Two Sum" or "1. Two Sum   Easy" from a copied list page.
    const numbered = line.match(/^\s*\d+\.\s+(.*\S)\s*$/);
    if (numbered) {
      const title = numbered[1].replace(/\s+(Easy|Medium|Hard)$/i, "").replace(/\s+\d+(\.\d+)?%$/, "");
      add(titleToSlug(title));
    }
  }

  return slugs.length > 0 ? { kind: "problems", slugs: slugs.slice(0, MAX_IMPORT) } : null;
}

/** A LeetCode question as a problem LeetPro can store, or null if it's malformed. */
export function toImportedProblem(q: LeetCodeQuestion | null | undefined): ImportedProblem | null {
  if (!q) return null;
  const id = Number(q.questionFrontendId);
  const slug = q.titleSlug?.trim().toLowerCase() ?? "";
  const title = q.title?.trim() ?? "";
  const difficulty = q.difficulty?.toLowerCase();
  if (!Number.isInteger(id) || id <= 0) return null;
  if (!SLUG.test(slug) || slug.length > 200) return null;
  if (!title || title.length > 200) return null;
  if (difficulty !== "easy" && difficulty !== "medium" && difficulty !== "hard") return null;
  const topics = (q.topicTags ?? [])
    .map((t) => t?.name?.trim() ?? "")
    .filter((name) => name.length > 0 && name.length <= 100)
    .slice(0, 20);
  return { leetcodeId: id, title, slug, difficulty, topics };
}

/** Problems in list order, malformed ones and repeats dropped, capped at MAX_IMPORT. */
export function collectProblems(questions: (LeetCodeQuestion | null | undefined)[]): ImportedProblem[] {
  const out: ImportedProblem[] = [];
  const seen = new Set<number>();
  for (const q of questions) {
    const p = toImportedProblem(q);
    if (!p || seen.has(p.leetcodeId)) continue;
    seen.add(p.leetcodeId);
    out.push(p);
    if (out.length >= MAX_IMPORT) break;
  }
  return out;
}

/** A study list name: LeetCode's own name, or one made from the source. */
export function importedListName(source: ListSource, leetcodeName?: string | null): string {
  const name = leetcodeName?.trim();
  if (name) return name.slice(0, 200);
  if (source.kind === "problems") return "Imported from LeetCode";
  return source.slug
    .split("-")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ")
    .slice(0, 200);
}

export const CATALOG_IDS = new Set(CATALOG.map((p) => p.leetcodeId));

/**
 * Problems a preferred list holds that the curated catalog doesn't, as
 * candidates for the recommender. Each is filed under a roadmap topic where
 * its LeetCode tags map to one, so it competes in the same topic order.
 */
export function extraCandidates(
  listIds: number[],
  rows: { id: string; leetcodeId: number | null; title: string; difficulty: "easy" | "medium" | "hard"; url: string; platform: string; topics: string[]; lists: string[] }[]
): CandidateProblem[] {
  const wanted = new Set(listIds.filter((id) => !CATALOG_IDS.has(id)));
  const out: CandidateProblem[] = [];
  const seen = new Set<number>();
  for (const r of rows) {
    if (r.leetcodeId == null || !wanted.has(r.leetcodeId) || seen.has(r.leetcodeId)) continue;
    seen.add(r.leetcodeId);
    out.push({ ...r, topics: [topicOf(r), ...r.topics] });
  }
  return out;
}
