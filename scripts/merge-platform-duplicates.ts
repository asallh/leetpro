/**
 * Folds NeetCode problem rows into the LeetCode row for the same problem
 * (matched by problem number, the NeetCode slug's number, or title), so each
 * problem has one entry. NeetCode rows with no LeetCode twin get the problem
 * number their NeetCode slug maps to, so they count on the problem lists.
 * Attempts move over and keep the platform they were solved on; each user's
 * schedule for the LeetCode problem is replayed from the combined attempts.
 *
 * It also folds together any other rows that are the same problem under
 * different names (issue #54: a seed stand-in "LeetCode 684" next to
 * "Redundant Connection"), then gives stand-in rows their real title,
 * difficulty, topic and link from the curated lists.
 *
 * Run after the attempt_platform migration:
 *   npx tsx scripts/merge-platform-duplicates.ts           # dry run
 *   npx tsx scripts/merge-platform-duplicates.ts --apply   # write
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { replayAttempts } from "../src/lib/attempt-replay";
import { neetcodeRowLeetcodeId, planDuplicateMerges } from "../src/lib/platform";
import { identityRepair, isPlaceholderTitle, planIdentityMerges, withoutUniqueFields } from "../src/lib/problem-identity";

const apply = process.argv.includes("--apply");
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  const problems = await prisma.problem.findMany({
    select: {
      id: true,
      title: true,
      slug: true,
      url: true,
      platform: true,
      leetcodeId: true,
      difficulty: true,
      topics: true,
    },
  });
  const platformMerges = planDuplicateMerges(problems);
  const mergedAway = new Set(platformMerges.map((m) => m.fromId));
  // Rows the first pass deletes can't be merge targets in the second.
  const merges = [...platformMerges, ...planIdentityMerges(problems.filter((p) => !mergedAway.has(p.id)))];
  const byId = new Map(problems.map((p) => [p.id, p]));

  if (merges.length === 0) console.log("No duplicate problems to merge.");

  for (const { fromId, intoId } of merges) {
    const from = byId.get(fromId)!;
    const into = byId.get(intoId)!;
    const attempts = await prisma.attempt.count({ where: { problemId: fromId } });
    console.log(`${from.slug} (${from.platform}) -> ${into.slug} (#${into.leetcodeId}): ${attempts} attempt(s)`);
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

      // Attempts keep the site they were solved on: the row's own.
      await tx.attempt.updateMany({
        where: { problemId: fromId, platform: null },
        data: { platform: fromRow.platform },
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
      // Delete first: the kept row may take over its unique problem number.
      await tx.problem.delete({ where: { id: fromId } });
      await tx.problem.update({
        where: { id: intoId },
        data: {
          neetcodeId: intoRow.neetcodeId ?? fromRow.neetcodeId ?? (fromRow.platform === "neetcode" ? fromRow.slug : null),
          leetcodeId: intoRow.leetcodeId ?? fromRow.leetcodeId,
          title:
            isPlaceholderTitle(intoRow.title, intoRow.slug) && !isPlaceholderTitle(fromRow.title, fromRow.slug)
              ? fromRow.title
              : intoRow.title,
          lists: [...new Set([...intoRow.lists, ...fromRow.lists])],
        },
      });
    });
  }

  // NeetCode rows left without a LeetCode twin still need their problem
  // number, or they never count on the NeetCode 150 / Blind 75 lists.
  const merged = new Set(merges.map((m) => m.fromId));
  const takenIds = new Set(problems.map((p) => p.leetcodeId).filter((id) => id != null));
  let numbered = 0;
  for (const p of problems) {
    if (p.platform !== "neetcode" || p.leetcodeId != null || merged.has(p.id)) continue;
    const id = neetcodeRowLeetcodeId(p);
    if (id == null || takenIds.has(id)) continue;
    takenIds.add(id);
    numbered++;
    console.log(`${p.slug} (NeetCode): set problem number #${id}`);
    if (apply) await prisma.problem.update({ where: { id: p.id }, data: { leetcodeId: id } });
  }

  // Stand-in rows ("LeetCode 684", slug leetcode-684, topic Unknown) get
  // their real title, difficulty, topic and link.
  const remaining = apply
    ? await prisma.problem.findMany({
        select: { id: true, title: true, slug: true, url: true, platform: true, leetcodeId: true, difficulty: true, topics: true },
      })
    : problems.filter((p) => !merges.some((m) => m.fromId === p.id));
  let repaired = 0;
  for (const p of remaining) {
    const patch = identityRepair(p);
    if (!patch) continue;
    repaired++;
    console.log(`${p.slug}: ${JSON.stringify(patch)}`);
    if (!apply) continue;
    try {
      await prisma.problem.update({ where: { id: p.id }, data: patch });
    } catch (err) {
      // Another row holds that slug or number: fix the rest.
      console.warn(`  ${p.slug}: ${(err as Error).message.split("\n").pop()}; retrying without slug and number`);
      const safe = withoutUniqueFields(patch);
      if (safe) await prisma.problem.update({ where: { id: p.id }, data: safe });
    }
  }

  console.log(
    apply
      ? `Merged ${merges.length} problem(s), numbered ${numbered}, repaired ${repaired}.`
      : "Dry run. Re-run with --apply to write.",
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
