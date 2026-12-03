import { describe, expect, it } from "vitest";
import { NEETCODE_150, NEETCODE_150_IDS } from "./problem-lists";
import { CATALOG } from "./catalog";
import { TOPICS } from "./topics";

describe("NEETCODE_150", () => {
  it("has 150 unique problems", () => {
    expect(NEETCODE_150).toHaveLength(150);
    expect(new Set(NEETCODE_150_IDS).size).toBe(150);
  });

  it("files every problem under a roadmap topic", () => {
    const topics = new Set<string>(TOPICS);
    for (const p of NEETCODE_150) expect(topics.has(p.category)).toBe(true);
  });

  it("puts every problem in the catalog, tagged neetcode150", () => {
    const byId = new Map(CATALOG.map((p) => [p.leetcodeId, p]));
    for (const id of NEETCODE_150_IDS) {
      expect(byId.get(id)?.lists).toContain("neetcode150");
    }
  });
});
