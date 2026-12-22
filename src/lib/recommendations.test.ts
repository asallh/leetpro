import { describe, expect, it } from "vitest";
import { pickNewProblems, queueNewProblems, recommendNextAction, type CandidateProblem } from "@/lib/recommendations";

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

describe("queueNewProblems", () => {
  const candidates = [
    candidate("a", "Two Pointers"),
    candidate("b", "Two Pointers"),
    candidate("c", "Two Pointers", "medium"),
    candidate("d", "Two Pointers"),
  ];

  it("starts with the problem Today suggests and never repeats one", () => {
    const queue = queueNewProblems({ userProblems: [], attempts: [], candidates, count: 10 });
    const today = recommendNextAction({ userProblems: [], attempts: [], candidates });
    expect(queue[0].problem.id).toBe(today.newProblems[0].problem.id);
    expect(new Set(queue.map((p) => p.problem.id)).size).toBe(4);
  });

  it("steps up in difficulty as earlier picks count as solved", () => {
    const queue = queueNewProblems({ userProblems: [], attempts: [], candidates, count: 3 });
    expect(queue.map((p) => p.problem.difficulty)).toEqual(["easy", "easy", "medium"]);
  });
});
