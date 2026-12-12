import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { BLIND_75, GRIND_75, NEETCODE_150 } from "../src/lib/data/problem-lists";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

function toSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  console.log("Seeding problems...");

  const allProblems = new Map<
    number,
    {
      title: string;
      difficulty: "easy" | "medium" | "hard";
      category: string;
      lists: string[];
      neetcodeSlug?: string;
    }
  >();

  for (const p of BLIND_75) {
    allProblems.set(p.leetcodeId, {
      title: p.title,
      difficulty: p.difficulty,
      category: p.category,
      lists: ["blind75"],
    });
  }

  for (const p of GRIND_75) {
    const existing = allProblems.get(p.leetcodeId);
    if (existing) {
      if (!existing.lists.includes("grind75")) existing.lists.push("grind75");
    } else {
      allProblems.set(p.leetcodeId, {
        title: p.title,
        difficulty: p.difficulty,
        category: p.category,
        lists: ["grind75"],
      });
    }
  }

  for (const p of NEETCODE_150) {
    const existing = allProblems.get(p.leetcodeId);
    if (existing) {
      if (!existing.lists.includes("neetcode150")) existing.lists.push("neetcode150");
      existing.neetcodeSlug = p.neetcodeSlug;
    } else {
      allProblems.set(p.leetcodeId, {
        title: p.title,
        difficulty: p.difficulty,
        category: p.category,
        lists: ["neetcode150"],
        neetcodeSlug: p.neetcodeSlug,
      });
    }
  }

  let created = 0;
  let skipped = 0;

  for (const [leetcodeId, data] of allProblems) {
    const slug = toSlug(data.title);
    try {
      await prisma.problem.upsert({
        where: { slug },
        create: {
          leetcodeId,
          neetcodeId: data.neetcodeSlug,
          title: data.title,
          slug,
          difficulty: data.difficulty,
          url: `https://leetcode.com/problems/${slug}/`,
          platform: "leetcode",
          topics: [data.category],
          lists: data.lists,
        },
        update: {
          lists: data.lists,
          topics: [data.category],
          ...(data.neetcodeSlug ? { neetcodeId: data.neetcodeSlug } : {}),
        },
      });
      created++;
    } catch {
      skipped++;
    }
  }

  console.log(`Seeded ${created} problems (${skipped} skipped)`);
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
