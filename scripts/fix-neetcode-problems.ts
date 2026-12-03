/**
 * Repairs NeetCode problem rows the extension saved before it waited for the
 * page to render: those rows got the slug as their title ("two-integer-sum")
 * and "medium" as their difficulty. The title is read from the NeetCode page's
 * <title>; the difficulty comes from the app's problem lists, matched by title.
 * Rows whose title isn't in the lists keep their difficulty and are reported.
 *
 * Afterwards, run scripts/merge-platform-duplicates.ts to fold repaired rows
 * into their LeetCode twin, now that the titles match.
 *
 *   npx tsx scripts/fix-neetcode-problems.ts           # dry run
 *   npx tsx scripts/fix-neetcode-problems.ts --apply   # write
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { BLIND_75, GRIND_75, NEETCODE_150 } from "../src/lib/data/problem-lists";
import { titleKey } from "../src/lib/platform";

const apply = process.argv.includes("--apply");
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const difficultyByTitle = new Map<string, "easy" | "medium" | "hard">();
for (const p of [...BLIND_75, ...GRIND_75, ...NEETCODE_150]) {
  difficultyByTitle.set(titleKey(p.title), p.difficulty);
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

async function neetcodeTitle(slug: string): Promise<string | null> {
  // One unreachable page shouldn't stop the run; report it and move on.
  let html: string;
  try {
    const res = await fetch(`https://neetcode.io/problems/${encodeURIComponent(slug)}/question`);
    if (!res.ok) return null;
    html = await res.text();
  } catch {
    return null;
  }
  const match = html.match(/<title>([^<]*)<\/title>/)?.[1];
  const raw = match ? decodeEntities(match) : undefined;
  const title = raw?.replace(/\s*-\s*NeetCode\s*$/i, "").trim();
  // Pages without their own title (course lessons such as "dynamicArray")
  // serve the site title, "NeetCode | Coding Interview Prep, ...".
  if (!title || /neetcode/i.test(title)) return null;
  return title;
}

async function main() {
  const rows = await prisma.problem.findMany({
    where: { platform: "neetcode" },
    select: { id: true, slug: true, title: true, difficulty: true },
  });

  let changed = 0;
  for (const row of rows) {
    // Only rows the old parser got wrong: title still the slug, or a
    // difficulty that disagrees with the lists.
    const title = row.title === row.slug ? await neetcodeTitle(row.slug) : row.title;
    if (!title) {
      console.log(`${row.slug}: couldn't read a title from NeetCode, skipped`);
      continue;
    }
    const difficulty = difficultyByTitle.get(titleKey(title)) ?? row.difficulty;
    if (title === row.title && difficulty === row.difficulty) continue;

    changed++;
    console.log(
      `${row.slug}: title "${row.title}" -> "${title}", difficulty ${row.difficulty} -> ${difficulty}` +
        (difficultyByTitle.has(titleKey(title)) ? "" : " (not in lists, difficulty kept)"),
    );
    if (apply) {
      await prisma.problem.update({ where: { id: row.id }, data: { title, difficulty } });
    }
  }

  console.log(
    changed === 0
      ? "No NeetCode rows need fixing."
      : `${changed} row(s) ${apply ? "fixed" : "to fix (dry run; pass --apply to write)"}.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
