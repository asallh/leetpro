import { ALL_LISTS, leetcodeIdForNeetcodeSlug } from "@/lib/data/problem-lists";
import { titleKey } from "@/lib/platform";

/**
 * NeetCode 150 problems whose title on neetcode.io differs from LeetCode's
 * (checked against neetcode.io, December 2026). Older NeetCode titles live on
 * in the slugs ("two-integer-sum"), which are matched too.
 */
const NEETCODE_TITLES: Record<number, string> = {
  21: "Merge Two Sorted Linked Lists",
  23: "Merge K Sorted Linked Lists",
  98: "Valid Binary Search Tree",
  100: "Same Binary Tree",
  138: "Copy Linked List with Random Pointer",
  141: "Linked List Cycle Detection",
  143: "Reorder Linked List",
  167: "Two Integer Sum II",
  202: "Non-Cyclical Number",
  211: "Design Add and Search Word Data Structure",
  230: "Kth Smallest Integer in BST",
  235: "Lowest Common Ancestor in Binary Search Tree",
  238: "Products of Array Except Self",
  286: "Islands and Treasure",
  329: "Longest Increasing Path in Matrix",
  332: "Reconstruct Flight Path",
  703: "Kth Largest Integer in a Stream",
  994: "Rotting Fruit",
  1584: "Min Cost to Connect Points",
  1899: "Merge Triplets to Form Target",
};

/** titleKey of every name a list problem goes by → its LeetCode number. */
const LEETCODE_ID_BY_TITLE_KEY = (() => {
  const byKey = new Map<string, number>();
  const add = (name: string | undefined, id: number) => {
    const key = name ? titleKey(name) : "";
    if (key && !byKey.has(key)) byKey.set(key, id);
  };
  for (const list of Object.values(ALL_LISTS)) {
    for (const p of list.problems) {
      add(p.title, p.leetcodeId);
      add(p.neetcodeSlug, p.leetcodeId);
    }
  }
  for (const [id, title] of Object.entries(NEETCODE_TITLES)) add(title, Number(id));
  return byKey;
})();

/** Every title key the list matcher knows, with its number. Exposed for tests. */
export function listTitleKeys(): ReadonlyMap<string, number> {
  return LEETCODE_ID_BY_TITLE_KEY;
}

/**
 * The LeetCode number a logged problem counts as on the built-in lists.
 *
 * A problem's own number wins. A NeetCode problem logged before its number
 * was looked up from the slug (issue #44) was saved without one, so fall back
 * to its NeetCode slug, then to its title under any name the list problem
 * goes by on LeetCode or NeetCode ("Kth Largest Integer in a Stream" is
 * LeetCode 703).
 */
export function listLeetcodeId(problem: {
  leetcodeId: number | null;
  slug?: string | null;
  title?: string | null;
}): number | null {
  if (problem.leetcodeId != null) return problem.leetcodeId;
  const bySlug = problem.slug ? leetcodeIdForNeetcodeSlug(problem.slug) : undefined;
  if (bySlug != null) return bySlug;
  const key = problem.title ? titleKey(problem.title) : "";
  return (key && LEETCODE_ID_BY_TITLE_KEY.get(key)) || null;
}
