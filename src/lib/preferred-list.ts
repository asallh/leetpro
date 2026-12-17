import { ALL_LISTS } from "@/lib/data/problem-lists";

/**
 * A user's preferred list is stored in `User.preferredListId`. It is either the
 * id of one of their own study lists (a cuid) or a built-in list, stored as
 * `builtin:<key>` (for example `builtin:blind75`). A cuid never contains ":",
 * so the two cannot collide.
 */
export type BuiltInListKey = keyof typeof ALL_LISTS;

const BUILT_IN_PREFIX = "builtin:";

export type PreferredListRef =
  | { kind: "builtin"; key: BuiltInListKey }
  | { kind: "custom"; id: string };

export function isBuiltInListKey(key: string): key is BuiltInListKey {
  return Object.prototype.hasOwnProperty.call(ALL_LISTS, key);
}

/** The value stored in `preferredListId` for a built-in list. */
export function builtInPreferredId(key: BuiltInListKey): string {
  return `${BUILT_IN_PREFIX}${key}`;
}

/** Reads a stored `preferredListId`. Returns null for an empty or unknown built-in value. */
export function parsePreferredListId(id: string | null | undefined): PreferredListRef | null {
  if (!id) return null;
  if (id.startsWith(BUILT_IN_PREFIX)) {
    const key = id.slice(BUILT_IN_PREFIX.length);
    return isBuiltInListKey(key) ? { kind: "builtin", key } : null;
  }
  return { kind: "custom", id };
}

/** LeetCode ids of a built-in list, in the list's own order. */
export function builtInListProblemIds(key: BuiltInListKey): number[] {
  return ALL_LISTS[key].problems.map((p) => p.leetcodeId);
}
