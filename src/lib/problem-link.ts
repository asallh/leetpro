import { NEETCODE_150 } from "./data/problem-lists";
import { lastAttemptPlatform, type Platform } from "./platform";

export interface LinkableProblem {
  url: string;
  platform: string;
  leetcodeId: number | null;
  neetcodeId: string | null;
}

export interface ProblemLink {
  platform: Platform;
  url: string;
}

const NEETCODE_SLUG_BY_LEETCODE_ID = new Map(
  NEETCODE_150.filter((p) => p.neetcodeSlug).map((p) => [p.leetcodeId, p.neetcodeSlug!]),
);

/**
 * The problem's page on neetcode.io, if we know it: the row's own link for a
 * NeetCode row, the NeetCode slug stored on a LeetCode row, or the NeetCode
 * 150 slug for its problem number.
 */
export function neetcodeUrl(problem: LinkableProblem): string | null {
  if (problem.platform === "neetcode") return problem.url;
  const slug =
    problem.neetcodeId ?? (problem.leetcodeId != null ? NEETCODE_SLUG_BY_LEETCODE_ID.get(problem.leetcodeId) : undefined);
  return slug ? `https://neetcode.io/problems/${encodeURIComponent(slug)}` : null;
}

/**
 * Where to send someone to solve a problem again: the site they last solved
 * it on. A NeetCode page is logged against its LeetCode problem row, so the
 * row's own link isn't enough. Attempts with no recorded site (logged in
 * LeetPro) are skipped; with none recorded, or no NeetCode page known, the
 * row's own link is used.
 */
export function problemLink(
  problem: LinkableProblem,
  attempts: { date: Date; createdAt: Date; platform: string | null }[],
): ProblemLink {
  const preferred = lastAttemptPlatform(attempts.filter((a) => a.platform != null));
  if (preferred === "neetcode") {
    const url = neetcodeUrl(problem);
    if (url) return { platform: "neetcode", url };
  }
  return { platform: problem.platform === "neetcode" ? "neetcode" : "leetcode", url: problem.url };
}
