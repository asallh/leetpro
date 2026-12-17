import {
  MAX_IMPORT,
  collectProblems,
  importedListName,
  type ImportedProblem,
  type LeetCodeQuestion,
  type ListSource,
} from "@/lib/leetcode-list-import";

/**
 * Reads lists from LeetCode's public GraphQL API, server side. Study plans are
 * public. Problem lists ("favorites") answer only when the list is public;
 * otherwise LeetCode returns an empty list and the caller asks for a paste.
 */

const ENDPOINT = "https://leetcode.com/graphql/";
const TIMEOUT_MS = 10_000;
const QUESTION_FIELDS = "questionFrontendId title titleSlug difficulty topicTags { name }";
const PAGE = 100;
const SLUG_BATCH = 50;

export class LeetCodeError extends Error {}

async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://leetcode.com/",
        "User-Agent": "Mozilla/5.0 (compatible; LeetPro)",
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new LeetCodeError("LeetCode didn't answer. Try again in a minute.");
  }
  if (!res.ok) throw new LeetCodeError(`LeetCode answered ${res.status}. Try again in a minute.`);
  const body = (await res.json().catch(() => null)) as { data?: T } | null;
  if (!body?.data) throw new LeetCodeError("LeetCode sent something we couldn't read.");
  return body.data;
}

export type FetchedList = { name: string; problems: ImportedProblem[] };

export async function fetchLeetCodeList(source: ListSource): Promise<FetchedList> {
  if (source.kind === "studyplan") {
    const data = await graphql<{
      studyPlanV2Detail: { name?: string; planSubGroups?: { questions?: LeetCodeQuestion[] }[] } | null;
    }>(
      `query($slug: String!) { studyPlanV2Detail(planSlug: $slug) { name planSubGroups { questions { ${QUESTION_FIELDS} } } } }`,
      { slug: source.slug }
    );
    const plan = data.studyPlanV2Detail;
    if (!plan) throw new LeetCodeError("LeetCode has no study plan at that link.");
    const questions = (plan.planSubGroups ?? []).flatMap((g) => g.questions ?? []);
    return { name: importedListName(source, plan.name), problems: collectProblems(questions) };
  }

  if (source.kind === "favorite") {
    const questions: LeetCodeQuestion[] = [];
    for (let skip = 0; skip < MAX_IMPORT; skip += PAGE) {
      const data = await graphql<{
        favoriteQuestionList: { questions?: LeetCodeQuestion[]; hasMore?: boolean } | null;
      }>(
        `query($slug: String!, $skip: Int!, $limit: Int!) { favoriteQuestionList(favoriteSlug: $slug, skip: $skip, limit: $limit) { questions { ${QUESTION_FIELDS} } hasMore } }`,
        { slug: source.slug, skip, limit: PAGE }
      );
      const page = data.favoriteQuestionList;
      questions.push(...(page?.questions ?? []));
      if (!page?.hasMore) break;
    }
    if (questions.length === 0) {
      throw new LeetCodeError(
        "LeetCode only shares public lists. Make the list public, or open it, copy the problems and paste them here."
      );
    }
    const detail = await graphql<{ favoriteDetailV2: { name?: string } | null }>(
      `query($slug: String!) { favoriteDetailV2(favoriteSlug: $slug) { name } }`,
      { slug: source.slug }
    ).catch(() => null);
    return {
      name: importedListName(source, detail?.favoriteDetailV2?.name),
      problems: collectProblems(questions),
    };
  }

  // Pasted problems: look each slug up, a batch per request.
  const questions: (LeetCodeQuestion | null)[] = [];
  for (let i = 0; i < source.slugs.length; i += SLUG_BATCH) {
    const batch = source.slugs.slice(i, i + SLUG_BATCH);
    const vars = batch.map((_, j) => `$s${j}: String!`).join(", ");
    const fields = batch.map((_, j) => `q${j}: question(titleSlug: $s${j}) { ${QUESTION_FIELDS} }`).join(" ");
    const data = await graphql<Record<string, LeetCodeQuestion | null>>(
      `query(${vars}) { ${fields} }`,
      Object.fromEntries(batch.map((s, j) => [`s${j}`, s]))
    );
    questions.push(...batch.map((_, j) => data[`q${j}`] ?? null));
  }
  return { name: importedListName(source), problems: collectProblems(questions) };
}
