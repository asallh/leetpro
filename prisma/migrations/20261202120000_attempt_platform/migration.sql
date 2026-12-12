-- Record where each attempt was solved, so one problem can carry attempts
-- from both LeetCode and NeetCode.
ALTER TABLE "attempt" ADD COLUMN "platform" TEXT;

-- Existing attempts were logged against a per-platform problem row.
UPDATE "attempt" AS a
SET "platform" = p."platform"
FROM "problem" AS p
WHERE a."problem_id" = p."id";
