import { describe, expect, it } from "vitest";
import { createStudyListSchema, setInterviewSchema, detectProblemSchema, logAttemptSchema, problemFiltersSchema, updateAttemptSchema } from "./validations";

describe("detectProblemSchema", () => {
  const base = { title: "Two Sum", slug: "two-sum", difficulty: "easy" };

  it("defaults the platform to leetcode", () => {
    expect(detectProblemSchema.parse(base).platform).toBe("leetcode");
  });

  it("accepts the url older extension builds still send", () => {
    expect(detectProblemSchema.safeParse({ ...base, url: "https://leetcode.com/problems/two-sum/" }).success).toBe(true);
  });

  it("only accepts slug characters a URL path can't be tricked with", () => {
    for (const slug of ["../admin", "two sum", "two/sum", "", "a?b"]) {
      expect(detectProblemSchema.safeParse({ ...base, slug }).success).toBe(false);
    }
    expect(detectProblemSchema.safeParse({ ...base, slug: "two_sum-2" }).success).toBe(true);
  });

  it("caps tag lists", () => {
    expect(detectProblemSchema.safeParse({ ...base, topics: Array(31).fill("x") }).success).toBe(false);
    expect(detectProblemSchema.safeParse({ ...base, topics: [""] }).success).toBe(false);
  });
});

describe("logAttemptSchema", () => {
  const base = { problemId: "p1", result: "solved_independently", confidence: 4 };

  it("defaults help used to none", () => {
    expect(logAttemptSchema.parse(base).helpUsed).toBe("none");
  });

  it("keeps confidence to whole numbers 1 to 5", () => {
    for (const confidence of [0, 6, 2.5]) {
      expect(logAttemptSchema.safeParse({ ...base, confidence }).success).toBe(false);
    }
  });

  it("rejects a non-positive time", () => {
    expect(logAttemptSchema.safeParse({ ...base, timeMinutes: 0 }).success).toBe(false);
  });

  it("rejects nulls, which the extension strips before a POST", () => {
    expect(logAttemptSchema.safeParse({ ...base, notes: null }).success).toBe(false);
  });
});

describe("updateAttemptSchema", () => {
  it("accepts nulls so a PATCH can clear a field", () => {
    const parsed = updateAttemptSchema.parse({ notes: null, solution: null, language: null, timeMinutes: null });
    expect(parsed).toEqual({ notes: null, solution: null, language: null, timeMinutes: null });
  });

  it("accepts an empty patch", () => {
    expect(updateAttemptSchema.parse({})).toEqual({});
  });

  it("doesn't let a patch move an attempt to another problem", () => {
    expect(updateAttemptSchema.parse({ problemId: "other", confidence: 3 })).toEqual({ confidence: 3 });
  });
});

describe("createStudyListSchema", () => {
  it("defaults to an empty problem list and caps its size", () => {
    expect(createStudyListSchema.parse({ name: "Mine" }).problemIds).toEqual([]);
    expect(createStudyListSchema.safeParse({ name: "Big", problemIds: Array.from({ length: 501 }, (_, i) => i + 1) }).success).toBe(false);
  });

  it("needs a name", () => {
    expect(createStudyListSchema.safeParse({ name: "" }).success).toBe(false);
  });
});

describe("problemFiltersSchema", () => {
  it("accepts known values and no filters", () => {
    expect(problemFiltersSchema.parse({})).toEqual({});
    expect(problemFiltersSchema.parse({ difficulty: "hard", status: "mastered" })).toEqual({ difficulty: "hard", status: "mastered" });
  });

  it("rejects unknown values instead of passing them to the database", () => {
    expect(problemFiltersSchema.safeParse({ status: "foo" }).success).toBe(false);
    expect(problemFiltersSchema.safeParse({ difficulty: "EASY" }).success).toBe(false);
  });
});

describe("createStudyListSchema", () => {
  const interview = { date: "2027-01-08", timeZone: "America/New_York" };

  it("creates a plain list by default and leaves the interview date alone", () => {
    const parsed = createStudyListSchema.parse({ name: "Trees" });
    expect(parsed.preferred).toBe(false);
    expect(parsed.interview).toBeUndefined();
  });

  it("takes a preferred list with a date, or null to clear one", () => {
    expect(createStudyListSchema.parse({ name: "Trees", preferred: true, interview }).interview).toEqual(interview);
    expect(createStudyListSchema.parse({ name: "Trees", preferred: true, interview: null }).interview).toBeNull();
  });

  it("rejects a date on a list that isn't preferred, and a date that doesn't exist", () => {
    expect(createStudyListSchema.safeParse({ name: "Trees", interview }).success).toBe(false);
    const bad = { ...interview, date: "2027-02-30" };
    expect(createStudyListSchema.safeParse({ name: "Trees", preferred: true, interview: bad }).success).toBe(false);
  });
});

describe("setInterviewSchema", () => {
  const interview = { date: "2027-01-08", timeZone: "America/New_York" };

  it("takes a date for the current preferred list, or names the list to train on", () => {
    expect(setInterviewSchema.parse(interview).listId).toBeUndefined();
    expect(setInterviewSchema.parse({ ...interview, listId: "builtin:blind75" }).listId).toBe("builtin:blind75");
    expect(setInterviewSchema.safeParse({ ...interview, listId: "" }).success).toBe(false);
  });
});
