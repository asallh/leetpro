import { isTimeZone } from "@/lib/interview-plan";
import { z } from "zod";

const tagList = z.array(z.string().min(1).max(80)).max(30);

export const detectProblemSchema = z.object({
  leetcodeId: z.number().int().positive().optional(),
  neetcodeId: z.string().max(200).optional(),
  title: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[\w-]+$/, "slug may only contain letters, digits, _ and -"),
  difficulty: z.enum(["easy", "medium", "hard"]),
  // Ignored: the server builds the link from the slug. Kept optional so older
  // extension builds that still send it are accepted.
  url: z.string().max(500).optional(),
  platform: z.enum(["leetcode", "neetcode"]).default("leetcode"),
  topics: tagList.optional(),
  lists: tagList.optional(),
});

export const logAttemptSchema = z.object({
  problemId: z.string().min(1).max(100),
  timeMinutes: z.number().int().positive().max(10_000).optional(),
  result: z.enum([
    "solved_independently",
    "solved_with_hint",
    "needed_solution",
    "could_not_solve",
  ]),
  confidence: z.number().int().min(1).max(5),
  helpUsed: z
    .enum(["none", "hint", "solution", "discussion"])
    .default("none"),
  approach: z.string().max(10_000).optional(),
  notes: z.string().max(10_000).optional(),
  solution: z.string().max(100_000).optional(),
  language: z.string().max(40).optional(),
  // Where the attempt was solved; the extension sends it, the web form doesn't.
  platform: z.enum(["leetcode", "neetcode"]).optional(),
  patterns: tagList.optional(),
});

export const updateAttemptSchema = z.object({
  timeMinutes: z.number().int().positive().max(10_000).nullable().optional(),
  result: logAttemptSchema.shape.result.optional(),
  confidence: logAttemptSchema.shape.confidence.optional(),
  helpUsed: z.enum(["none", "hint", "solution", "discussion"]).optional(),
  notes: z.string().max(10_000).nullable().optional(),
  solution: z.string().max(100_000).nullable().optional(),
  language: z.string().max(40).nullable().optional(),
});

/** PUT /api/interview-plan. Whether the date is still ahead depends on the time zone, so the route checks that. */
export const interviewPlanSchema = z.object({
  date: z.iso.date(),
  timeZone: z.string().min(1).max(100).refine(isTimeZone, "Unknown time zone"),
});

/** PUT /api/interview-plan. With a list, that list also becomes the preferred one. */
export const setInterviewSchema = interviewPlanSchema.extend({
  listId: z.string().min(1).max(200).optional(),
});

export const createStudyListSchema = z
  .object({
    name: z.string().min(1).max(200),
    description: z.string().max(1000).optional(),
    problemIds: z.array(z.number().int().positive()).max(500).default([]),
    /** Make the new list the preferred one. */
    preferred: z.boolean().default(false),
    /** The interview it's for. Null clears a date already set; left out, the date stays as it is. */
    interview: interviewPlanSchema.nullable().optional(),
  })
  .refine((d) => d.preferred || d.interview === undefined, {
    message: "An interview date needs the list to be preferred",
    path: ["interview"],
  });

export const updateStudyListSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).nullable().optional(),
  problemIds: z.array(z.number().int().positive()).max(500).optional(),
});

/** Query filters for GET /api/problems. */
export const problemFiltersSchema = z.object({
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  status: z.enum(["new_problem", "learning", "review", "mastered"]).optional(),
});

export type DetectProblemInput = z.infer<typeof detectProblemSchema>;
export type LogAttemptInput = z.infer<typeof logAttemptSchema>;
export type UpdateAttemptInput = z.infer<typeof updateAttemptSchema>;
export type CreateStudyListInput = z.infer<typeof createStudyListSchema>;
export type UpdateStudyListInput = z.infer<typeof updateStudyListSchema>;

/** POST /api/study-lists/import: a LeetCode list link or pasted problems. */
export const importStudyListSchema = z.object({
  source: z.string().trim().min(1).max(50_000),
  /** Set the imported list as the preferred list, so the trainer uses it. */
  train: z.boolean().default(true),
});
