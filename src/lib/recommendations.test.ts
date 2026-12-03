import { describe, expect, it } from "vitest";
import { pickNewProblems, type CandidateProblem } from "@/lib/recommendations";

const candidate = (id: string, topic: string, difficulty: CandidateProblem["difficulty"] = "easy"): CandidateProblem => ({
  id,
  title: `Problem ${id}`,
  difficulty,
  url: `https://leetcode.com/problems/${id}/`,
  leetcodeId: null,
  platform: "leetcode",
  topics: [topic],
  lists: [],
});

describe("pickNewProblems reasons", () => {
  it("keeps the reason short and leaves the topic out of it", () => {
    const picks = pickNewProblems([candidate("a", "Two Pointers")], [], new Map());
    expect(picks[0].topic).toBe("Two Pointers");
    expect(picks[0].reason).toBe("Next on the roadmap");
  });

  it("calls out a weak topic without the confidence number", () => {
    const picks = pickNewProblems([candidate("a", "Two Pointers")], [], new Map([["Two Pointers", 2.4]]));
    expect(picks[0].reason).toBe("Weak topic");
  });
});
