import { getRequiredSession } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { BLIND_75, GRIND_75, NEETCODE_150, listProblemUrl, type ListProblem } from "@/lib/data/problem-lists";
import { CATALOG } from "@/lib/data/catalog";
import { listLeetcodeId } from "@/lib/list-match";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { PageHeader } from "@/components/page-header";
import { SOLVED_CONFIDENCE, topicOf } from "@/lib/dashboard-insights";
import { builtInPreferredId, type BuiltInListKey } from "@/lib/preferred-list";
import { dayIn, daysBetween } from "@/lib/interview-plan";
import { estimateRecall, isFading } from "@/lib/recall";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import Loading from "../loading";
import { InterviewPill } from "./interview-date";
import {
  AddProblemsButton,
  CreateListButton,
  ImportListButton,
  SetPreferredButton,
  ListOptions,
} from "./study-list-actions";

type State = "solved" | "fading" | "tried" | "todo";

export default function ProblemSetsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ListsContent />
    </Suspense>
  );
}

function slug(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function ListsContent() {
  const session = await getRequiredSession();
  const now = new Date();

  const [userProblems, studyLists, user] = await Promise.all([
    prisma.userProblem.findMany({
      where: { userId: session.user.id },
      include: { problem: true },
    }),
    prisma.studyList.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { preferredListId: true, interviewDate: true, interviewTimeZone: true },
    }),
  ]);

  // A NeetCode row logged without its number still counts, by slug or title
  // (issue #44). If two rows land on one number, the stronger state wins.
  const rank: Record<State, number> = { todo: 0, tried: 1, fading: 2, solved: 3 };
  const stateById = new Map<number, State>();
  for (const up of userProblems) {
    const id = listLeetcodeId(up.problem);
    if (id == null) continue;
    const fading = isFading(estimateRecall(up.lastAttemptDate, up.reviewInterval, now));
    const state: State = fading ? "fading" : (up.bestConfidence ?? 0) >= SOLVED_CONFIDENCE ? "solved" : "tried";
    if (rank[state] > rank[stateById.get(id) ?? "todo"]) stateById.set(id, state);
  }
  const stateOf = (id: number): State => stateById.get(id) ?? "todo";

  const interviewDate = user.interviewDate?.toISOString().slice(0, 10) ?? null;
  const interviewDaysLeft = interviewDate
    ? daysBetween(dayIn(user.interviewTimeZone ?? "UTC", now), interviewDate)
    : null;
  const upcomingInterview = interviewDaysLeft != null && interviewDaysLeft >= 0 ? interviewDate : null;
  const untriedIn = (ids: number[]) =>
    ids.length === 0 ? null : ids.filter((id) => stateOf(id) === "todo").length;

  const catalogById = new Map(CATALOG.map((p) => [p.leetcodeId, p]));

  // Imported LeetCode lists can hold problems outside the catalog.
  const outsideCatalog = [...new Set(studyLists.flatMap((l) => l.problemIds))].filter(
    (id) => !catalogById.has(id)
  );
  const storedById = new Map(
    outsideCatalog.length === 0
      ? []
      : (
          await prisma.problem.findMany({
            where: { leetcodeId: { in: outsideCatalog }, platform: "leetcode" },
            select: { leetcodeId: true, title: true, difficulty: true, topics: true, url: true },
          })
        ).map((p) => [p.leetcodeId as number, p])
  );

  const builtInLists: {
    key: BuiltInListKey;
    name: string;
    about: string;
    ids: number[];
    problems: ListProblem[];
    /** Link problems to neetcode.io rather than leetcode.com. */
    neetcodeLinks?: boolean;
  }[] = [
    {
      key: "blind75",
      name: "Blind 75",
      about: "The classic short list. Good if your interview is a few weeks away.",
      ids: BLIND_75.map((p) => p.leetcodeId),
      problems: BLIND_75,
    },
    {
      key: "grind75",
      name: "Grind 75",
      about: "A modern take on Blind 75 with a suggested order.",
      ids: GRIND_75.map((p) => p.leetcodeId),
      problems: GRIND_75,
    },
    {
      key: "neetcode150",
      name: "NeetCode 150",
      about: "Blind 75 plus 75 more, grouped by the NeetCode roadmap.",
      ids: NEETCODE_150.map((p) => p.leetcodeId),
      problems: NEETCODE_150,
      neetcodeLinks: true,
    },
  ];

  const preferredName =
    studyLists.find((l) => l.id === user.preferredListId)?.name ??
    builtInLists.find((l) => builtInPreferredId(l.key) === user.preferredListId)?.name ??
    null;

  return (
    <div className="space-y-10">
      <PageHeader
        title="Problem sets"
        description="Your custom study lists and the built-in lists most people prepare with."
        action={
          <div className="flex flex-wrap gap-2">
            <ImportListButton />
            <CreateListButton
              triedIds={[...stateById.keys()]}
              preferredName={preferredName}
              interviewDate={upcomingInterview}
            />
          </div>
        }
      />

      {/* Custom study lists */}
      {studyLists.map((list) => {
        const isPreferred = user.preferredListId === list.id;
        const solved = list.problemIds.filter((id) =>
          ["solved", "fading"].includes(stateOf(id))
        ).length;
        const tried = list.problemIds.filter((id) => stateOf(id) === "tried").length;
        const fading = list.problemIds.filter((id) => stateOf(id) === "fading").length;

        const topicGroups = new Map<string, { leetcodeId: number; title: string; difficulty: "easy" | "medium" | "hard"; url: string }[]>();
        for (const id of list.problemIds) {
          const cat = catalogById.get(id) ?? storedById.get(id);
          const topic = cat ? topicOf({ leetcodeId: id, topics: cat.topics, title: cat.title }) : "Other";
          const title = cat?.title ?? `LeetCode #${id}`;
          const difficulty = cat?.difficulty ?? "medium";
          const url = cat?.url ?? `https://leetcode.com/problems/${slug(title)}/`;
          const group = topicGroups.get(topic) ?? [];
          group.push({ leetcodeId: id, title, difficulty, url });
          topicGroups.set(topic, group);
        }

        return (
          <section
            key={list.id}
            aria-labelledby={slug(list.name)}
            className={cn(
              "rounded-2xl border bg-card p-5 sm:p-7",
              isPreferred && "ring-1 ring-primary/30"
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 id={slug(list.name)} className="marker text-2xl font-bold">
                    {list.name}
                  </h2>
                  <SetPreferredButton listId={list.id} isPreferred={isPreferred} />
                  <InterviewPill
                    listId={list.id}
                    listName={list.name}
                    isPreferred={isPreferred}
                    preferredName={preferredName}
                    date={interviewDate}
                    daysLeft={interviewDaysLeft}
                    untried={untriedIn(list.problemIds)}
                  />
                </div>
                {list.description && (
                  <p className="mt-1 text-muted-foreground">{list.description}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <p className="num text-lg">
                  <span className="font-bold">{solved}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    of {list.problemIds.length} solved
                  </span>
                </p>
                <ListOptions
                  listId={list.id}
                  listName={list.name}
                  problemIds={list.problemIds}
                  isPreferred={isPreferred}
                  preferredName={preferredName}
                  interviewDate={upcomingInterview}
                  untried={untriedIn(list.problemIds)}
                />
              </div>
            </div>

            <div
              className="mt-4 flex h-3 overflow-hidden rounded-full bg-secondary"
              role="img"
              aria-label={`${solved} of ${list.problemIds.length} solved, ${tried} more tried`}
            >
              <span
                className="bg-remembered"
                style={{
                  width: `${(solved / (list.problemIds.length || 1)) * 100}%`,
                }}
              />
              <span
                className="bg-remembered/30"
                style={{
                  width: `${(tried / (list.problemIds.length || 1)) * 100}%`,
                }}
              />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {tried > 0 && `${tried} tried but not solved yet. `}
              {fading > 0 && (
                <>
                  <span className="highlight font-medium text-foreground">
                    {fading} solved {fading === 1 ? "problem is" : "problems are"}{" "}
                    fading
                  </span>
                  .
                </>
              )}
            </p>

            <details className="group mt-6">
              <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg text-sm font-semibold text-primary hover:underline [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">View {list.problemIds.length} {list.problemIds.length === 1 ? "problem" : "problems"}</span>
                <span className="hidden group-open:inline">Hide problems</span>
              </summary>
              {list.problemIds.length === 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <AddProblemsButton listId={list.id} listName={list.name} />
                  <p className="text-sm text-muted-foreground">No problems on this list yet.</p>
                </div>
              )}
              <div className="mt-5 grid gap-x-10 gap-y-8 md:grid-cols-2">
                {[...topicGroups.entries()].map(([topic, problems]) => {
                  const done = problems.filter((p) =>
                    ["solved", "fading"].includes(stateOf(p.leetcodeId))
                  ).length;
                  return (
                    <div key={topic}>
                      <h3 className="flex items-baseline justify-between gap-3 border-b pb-2">
                        <span className="font-semibold">{topic}</span>
                        <span className="num text-sm text-muted-foreground">
                          {done} of {problems.length}
                        </span>
                      </h3>
                      <ul className="mt-2 space-y-1">
                        {problems.map((p) => {
                          const st = stateOf(p.leetcodeId);
                          return (
                            <li
                              key={p.leetcodeId}
                              className="flex items-center gap-3 py-1 text-[0.9375rem]"
                            >
                              <StateDot state={st} />
                              <a
                                href={p.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={cn(
                                  "min-w-0 flex-1 truncate hover:underline",
                                  st === "todo" && "text-muted-foreground"
                                )}
                              >
                                <span className={st === "fading" ? "highlight" : undefined}>
                                  {p.title}
                                </span>
                              </a>
                              <DifficultyBadge
                                difficulty={p.difficulty}
                                className="shrink-0 text-xs"
                              />
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </details>

          </section>
        );
      })}

      {/* Built-in lists */}
      {studyLists.length > 0 && (
        <div className="border-t pt-2">
          <h2 className="mb-6 text-lg font-semibold text-muted-foreground">Built-in lists</h2>
        </div>
      )}

      {builtInLists.map((list) => {
        const preferredId = builtInPreferredId(list.key);
        const isPreferred = user.preferredListId === preferredId;
        const solved = list.ids.filter((id) => ["solved", "fading"].includes(stateOf(id))).length;
        const tried = list.ids.filter((id) => stateOf(id) === "tried").length;
        const fading = list.ids.filter((id) => stateOf(id) === "fading").length;
        const groups = new Map<string, ListProblem[]>();
        for (const p of list.problems) {
          const topic = topicOf({ leetcodeId: p.leetcodeId, topics: [p.category] });
          groups.set(topic, [...(groups.get(topic) ?? []), p]);
        }

        return (
          <section
            key={list.key}
            aria-labelledby={slug(list.name)}
            className={cn("rounded-2xl border bg-card p-5 sm:p-7", isPreferred && "ring-1 ring-primary/30")}
          >
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 id={slug(list.name)} className="marker text-2xl font-bold">
                    {list.name}
                  </h2>
                  <SetPreferredButton listId={preferredId} isPreferred={isPreferred} />
                  <InterviewPill
                    listId={preferredId}
                    listName={list.name}
                    isPreferred={isPreferred}
                    preferredName={preferredName}
                    date={interviewDate}
                    daysLeft={interviewDaysLeft}
                    untried={untriedIn(list.ids)}
                  />
                </div>
                <p className="mt-1 text-muted-foreground">{list.about}</p>
              </div>
              <p className="num text-lg">
                <span className="font-bold">{solved}</span>
                <span className="text-muted-foreground"> of {list.ids.length} solved</span>
              </p>
            </div>
            <div
              className="mt-4 flex h-3 overflow-hidden rounded-full bg-secondary"
              role="img"
              aria-label={`${solved} of ${list.ids.length} solved, ${tried} more tried`}
            >
              <span className="bg-remembered" style={{ width: `${(solved / list.ids.length) * 100}%` }} />
              <span className="bg-remembered/30" style={{ width: `${(tried / list.ids.length) * 100}%` }} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {tried > 0 && `${tried} tried but not solved yet. `}
              {fading > 0 && (
                <>
                  <span className="highlight font-medium text-foreground">
                    {fading} solved {fading === 1 ? "problem is" : "problems are"} fading
                  </span>
                  .
                </>
              )}
            </p>

            {groups.size > 0 && (
              <details className="group mt-6">
                <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg text-sm font-semibold text-primary hover:underline [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">View {list.ids.length} problems</span>
                  <span className="hidden group-open:inline">Hide problems</span>
                </summary>
                <div className="mt-5 grid gap-x-10 gap-y-8 md:grid-cols-2">
                  {[...groups.entries()].map(([topic, problems]) => {
                    const done = problems.filter((p) => ["solved", "fading"].includes(stateOf(p.leetcodeId))).length;
                    return (
                      <div key={topic}>
                        <h3 className="flex items-baseline justify-between gap-3 border-b pb-2">
                          <span className="font-semibold">{topic}</span>
                          <span className="num text-sm text-muted-foreground">
                            {done} of {problems.length}
                          </span>
                        </h3>
                        <ul className="mt-2 space-y-1">
                          {problems.map((p) => {
                            const st = stateOf(p.leetcodeId);
                            return (
                              <li key={p.leetcodeId} className="flex items-center gap-3 py-1 text-[0.9375rem]">
                                <StateDot state={st} />
                                <a
                                  href={listProblemUrl(p, list.neetcodeLinks ?? false)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={cn("min-w-0 flex-1 truncate hover:underline", st === "todo" && "text-muted-foreground")}
                                >
                                  <span className={st === "fading" ? "highlight" : undefined}>{p.title}</span>
                                </a>
                                <DifficultyBadge difficulty={p.difficulty} className="shrink-0 text-xs" />
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}

const DOT: Record<State, { cls: string; label: string }> = {
  solved: { cls: "bg-remembered", label: "Solved" },
  fading: { cls: "bg-highlight-strong", label: "Solved, fading" },
  tried: { cls: "border-2 border-remembered", label: "Tried" },
  todo: { cls: "border border-input", label: "Not started" },
};

function StateDot({ state }: { state: State }) {
  return (
    <span
      className={cn("size-3 shrink-0 rounded-full", DOT[state].cls)}
      role="img"
      aria-label={DOT[state].label}
      title={DOT[state].label}
    />
  );
}
