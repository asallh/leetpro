/**
 * Folds NeetCode problem rows into the LeetCode row for the same problem
 * (matched by title), so each problem has one entry. Attempts move over and
 * keep the platform they were solved on; each user's schedule for the
 * LeetCode problem is replayed from the combined attempts.
 *
 * Run after the attempt_platform migration:
 *   npx tsx scripts/merge-platform-duplicates.ts           # dry run
 *   npx tsx scripts/merge-platform-duplicates.ts --apply   # write
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { replayAttempts } from "../src/lib/attempt-replay";
import { planDuplicateMerges } from "../src/lib/platform";

const apply = process.argv.includes("--apply");
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  const problems = await prisma.problem.findMany({
    select: { id: true, title: true, slug: true, platform: true, leetcodeId: true },
  });
  const merges = planDuplicateMerges(problems);
  const byId = new Map(problems.map((p) => [p.id, p]));

  if (merges.length === 0) {
    console.log("No duplicate problems to merge.");
    return;
  }

  for (const { fromId, intoId } of merges) {
    const from = byId.get(fromId)!;
    const into = byId.get(intoId)!;
    const attempts = await prisma.attempt.count({ where: { problemId: fromId } });
    console.log(`${from.slug} (NeetCode) -> ${into.slug} (#${into.leetcodeId}): ${attempts} attempt(s)`);
    if (!apply) continue;

    await prisma.$transaction(async (tx) => {
      // Inserting an attempt takes a key-share lock on its problem row, so
      // this holds off new attempts on the NeetCode row until the merge
      // commits (they then get a 404 and re-detect onto the LeetCode row).
      await tx.$executeRaw`SELECT id FROM problem WHERE id = ${fromId} FOR UPDATE`;
      const fromRow = await tx.problem.findUniqueOrThrow({ where: { id: fromId } });
      const intoRow = await tx.problem.findUniqueOrThrow({ where: { id: intoId } });

      const users = await tx.attempt.findMany({
        where: { problemId: fromId },
        select: { userId: true },
        distinct: ["userId"],
      });

      // Attempts on the NeetCode row were solved on NeetCode.
      await tx.attempt.updateMany({
        where: { problemId: fromId, platform: null },
        data: { platform: "neetcode" },
      });
      await tx.attempt.updateMany({ where: { problemId: fromId }, data: { problemId: intoId } });

      for (const { userId } of users) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId} || ':' || ${intoId}))`;
        const all = await tx.attempt.findMany({
          where: { userId, problemId: intoId },
          select: { id: true, date: true, createdAt: true, confidence: true },
        });
        const replay = replayAttempts(all);
        for (const a of replay.attempts) {
          await tx.attempt.update({
            where: { id: a.id },
            data: { attemptNumber: a.attemptNumber, prevInterval: a.prevInterval, prevStatus: a.prevStatus },
          });
        }
        if (replay.problem) {
          await tx.userProblem.upsert({
            where: { userId_problemId: { userId, problemId: intoId } },
            update: replay.problem,
            create: { userId, problemId: intoId, ...replay.problem },
          });
        }
      }

      await tx.userProblem.deleteMany({ where: { problemId: fromId } });
      await tx.problem.update({
        where: { id: intoId },
        data: {
          neetcodeId: intoRow.neetcodeId ?? fromRow.neetcodeId ?? fromRow.slug,
          lists: [...new Set([...intoRow.lists, ...fromRow.lists])],
        },
      });
      await tx.problem.delete({ where: { id: fromId } });
    });
  }

  console.log(apply ? `Merged ${merges.length} problem(s).` : "Dry run. Re-run with --apply to merge.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
