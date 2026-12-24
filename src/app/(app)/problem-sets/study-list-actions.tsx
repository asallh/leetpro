"use client";

import { CATALOG } from "@/lib/data/catalog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { dayIn } from "@/lib/interview-plan";
import { cn } from "@/lib/utils";
import { CalendarDays, ListChecks, MoreHorizontal, SearchIcon, Star, StarOff, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { InterviewDateDialog, InterviewDateField, browserTimeZone, daysTo } from "./interview-date";

const ALL_TOPICS = [...new Set(CATALOG.flatMap((p) => p.topics))].sort();
const CATALOG_IDS = new Set(CATALOG.map((p) => p.leetcodeId));
const DIFFICULTIES = ["easy", "medium", "hard"] as const;
type Difficulty = (typeof DIFFICULTIES)[number];

const DIFF_LABEL: Record<Difficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};
const DIFF_COLOR: Record<Difficulty, string> = {
  easy: "text-remembered",
  medium: "text-medium",
  hard: "text-destructive",
};
const DIFF_PILL_ACTIVE: Record<Difficulty, string> = {
  easy: "border-remembered/30 bg-remembered/15 text-remembered",
  medium: "border-medium/30 bg-medium/15 text-medium",
  hard: "border-destructive/30 bg-destructive/15 text-destructive",
};

// ---------- CreateListButton ----------

export function CreateListButton({
  triedIds,
  preferredName,
  interviewDate,
}: {
  /** LeetCode numbers already tried, so the pace counts only what's left. */
  triedIds: number[];
  /** The preferred list right now, if any. */
  preferredName: string | null;
  /** The interview date already set, if it's still ahead (yyyy-MM-dd). */
  interviewDate: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const trainId = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [preferred, setPreferred] = useState(false);
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const daysLeft = preferred ? daysTo(today, date) : null;
  const canCreate = name.trim() !== "" && !(daysLeft != null && daysLeft < 0);
  const untried = useMemo(() => {
    const tried = new Set(triedIds);
    return [...selected].filter((id) => !tried.has(id)).length;
  }, [selected, triedIds]);

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleOpen() {
    setName("");
    setDescription("");
    setSelected(new Set());
    setPreferred(false);
    setDate("");
    setToday(dayIn(browserTimeZone(), new Date()));
    setError(null);
    setOpen(true);
  }

  function togglePreferred(on: boolean) {
    setPreferred(on);
    // One interview at a time, so start from the date already set.
    setDate(on ? (interviewDate ?? "") : "");
  }

  /** The date belongs to the preferred list, so picking one sets that too. */
  function pickDate(value: string) {
    setDate(value);
    if (value) setPreferred(true);
  }

  function handleCreate() {
    if (!canCreate) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/study-lists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || undefined,
            problemIds: [...selected],
            ...(preferred && {
              preferred: true,
              interview: date ? { date, timeZone: browserTimeZone() } : null,
            }),
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          setError(typeof body?.error === "string" ? body.error : "Couldn't create the list. Try again.");
          return;
        }
        setOpen(false);
        router.refresh();
      } catch {
        setError("Couldn't reach LeetPro. Check your connection and try again.");
      }
    });
  }

  return (
    <>
      <Button variant="default" size="default" onClick={handleOpen}>
        + New list
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New study list</DialogTitle>
          </DialogHeader>

          <div className="space-y-2">
            <input
              autoFocus
              type="text"
              placeholder="List name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
            />
            <input
              type="text"
              placeholder="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-muted-foreground outline-none focus:border-primary"
            />
          </div>

          <ProblemPicker selected={selected} onToggle={toggle} className="min-h-56" />

          {/* Full-bleed band, so it reads as its own step and not as the end of the problem list. */}
          <section aria-labelledby={trainId} className="-mx-4 -mb-4 border-t bg-surface-raised px-4 py-5">
            <h3 id={trainId} className="text-base font-semibold">
              Training for an interview?
            </h3>
            <div className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={preferred}
                  onChange={(e) => togglePreferred(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span>
                  <span className="font-medium">Set as preferred</span>
                  <span className="mt-1 block text-muted-foreground">
                    Today picks new problems from this list{preferredName ? ` instead of ${preferredName}` : ""}.
                  </span>
                </span>
              </label>
              <InterviewDateField
                label="Interview date (optional)"
                value={date}
                onChange={pickDate}
                today={today}
                untried={selected.size === 0 ? null : untried}
                hint={
                  preferred && interviewDate
                    ? "Left empty, this removes the interview date you have now."
                    : "LeetPro plans every day until then. Picking a date also sets the list as preferred."
                }
              />
            </div>
            {error && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}
          </section>

          <DialogFooter>
            <div className="flex w-full items-center justify-between gap-4">
              <span className="text-sm text-muted-foreground">
                {selected.size === 0
                  ? "No problems selected. You can add them later."
                  : `${selected.size} ${selected.size === 1 ? "problem" : "problems"} selected`}
              </span>
              <Button
                disabled={!canCreate || pending}
                onClick={handleCreate}
              >
                {pending ? "Creating..." : "Create list"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------- ImportListButton ----------

export function ImportListButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("");
  const [train, setTrain] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleOpen() {
    setSource("");
    setTrain(true);
    setError(null);
    setNotice(null);
    setOpen(true);
  }

  function handleImport() {
    if (!source.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/study-lists/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: source.trim(), train }),
      });
      const body = (await res.json().catch(() => null)) as
        | { error?: unknown; imported?: number; notFound?: number }
        | null;
      if (!res.ok) {
        setError(typeof body?.error === "string" ? body.error : "That didn't import. Check the link and try again.");
        return;
      }
      router.refresh();
      const missing = body?.notFound ?? 0;
      if (missing > 0) {
        // Say what was skipped before closing, so a typo doesn't go unnoticed.
        setNotice(
          `Imported ${body?.imported ?? 0}. ${missing} ${missing === 1 ? "problem wasn't" : "problems weren't"} found on LeetCode.`
        );
        return;
      }
      setOpen(false);
    });
  }

  return (
    <>
      <Button variant="outline" size="default" onClick={handleOpen}>
        Import from LeetCode
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import a LeetCode list</DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <label htmlFor="import-source" className="block text-sm text-muted-foreground">
              Paste a study plan or list link, like leetcode.com/studyplan/top-interview-150. For a
              private list, paste its problem links or the problems copied from the list page.
            </label>
            <textarea
              id="import-source"
              autoFocus
              rows={5}
              placeholder="https://leetcode.com/studyplan/top-interview-150/"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={train}
                onChange={(e) => setTrain(e.target.checked)}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                Train on this list
                <span className="block text-muted-foreground">
                  Makes it your preferred list, so Today picks new problems from it and schedules
                  reviews as you log them.
                </span>
              </span>
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="text-sm">
                {notice}
              </p>
            )}
          </div>

          <DialogFooter>
            {notice ? (
              <Button onClick={() => setOpen(false)}>Done</Button>
            ) : (
              <Button disabled={!source.trim() || pending} onClick={handleImport}>
                {pending ? "Importing..." : "Import"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------- ListOptions ----------

/** Everything you can do to a custom list, behind one button. */
export function ListOptions({
  listId,
  listName,
  problemIds,
  isPreferred,
  preferredName,
  interviewDate,
  untried,
}: {
  listId: string;
  listName: string;
  problemIds: number[];
  isPreferred: boolean;
  /** The preferred list right now, if any. */
  preferredName: string | null;
  /** The interview date already set, if it's still ahead (yyyy-MM-dd). */
  interviewDate: string | null;
  /** Problems on the list not tried yet; null when the list is empty. */
  untried: number | null;
}) {
  const [dialog, setDialog] = useState<"edit" | "interview" | "delete" | null>(null);
  const { toggle, pending } = useTogglePreferred(listId, isPreferred);
  const close = () => setDialog(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-lg" className="-mr-2 text-muted-foreground" />}
          aria-label={`Options for ${listName}`}
        >
          <MoreHorizontal className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem className={MENU_ITEM} onClick={() => setDialog("edit")}>
            <ListChecks />
            Edit problems
          </DropdownMenuItem>
          <DropdownMenuItem className={MENU_ITEM} disabled={pending} onClick={toggle}>
            {isPreferred ? <StarOff /> : <Star />}
            {isPreferred ? "Remove as preferred" : "Set as preferred"}
          </DropdownMenuItem>
          <DropdownMenuItem className={MENU_ITEM} onClick={() => setDialog("interview")}>
            <CalendarDays />
            {isPreferred && interviewDate ? "Change interview date" : "Set interview date"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={MENU_ITEM} variant="destructive" onClick={() => setDialog("delete")}>
            <Trash2 />
            Delete list
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialog === "edit"} onOpenChange={(open) => !open && close()}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
          <EditProblems listId={listId} listName={listName} initialIds={problemIds} onDone={close} />
        </DialogContent>
      </Dialog>
      <InterviewDateDialog
        listId={listId}
        listName={listName}
        isPreferred={isPreferred}
        preferredName={preferredName}
        date={interviewDate}
        untried={untried}
        open={dialog === "interview"}
        onOpenChange={(open) => !open && close()}
      />
      <Dialog open={dialog === "delete"} onOpenChange={(open) => !open && close()}>
        <DialogContent className="sm:max-w-sm">
          <DeleteList listId={listId} listName={listName} onDone={close} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** On an empty list: opens the picker straight from the card. */
export function AddProblemsButton({ listId, listName }: { listId: string; listName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="lg" className="px-4" onClick={() => setOpen(true)}>
        Add problems
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
          <EditProblems listId={listId} listName={listName} initialIds={[]} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

const MENU_ITEM = "gap-2.5 px-2 py-2";

/** Mounted each time the dialog opens, so it always starts from the saved problems. */
function EditProblems({
  listId,
  listName,
  initialIds,
  onDone,
}: {
  listId: string;
  listName: string;
  initialIds: number[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(new Set(initialIds));
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleSave() {
    setFailed(false);
    startTransition(async () => {
      const res = await fetch(`/api/study-lists/${listId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problemIds: [...selected] }),
      }).catch(() => null);
      if (!res?.ok) {
        setFailed(true);
        return;
      }
      onDone();
      router.refresh();
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit problems in {listName}</DialogTitle>
      </DialogHeader>

      <ProblemPicker selected={selected} onToggle={toggle} />

      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t save the list. Try again.
        </p>
      )}
      <DialogFooter>
        <div className="flex w-full items-center justify-between gap-4">
          <span className="text-sm text-muted-foreground">
            {selected.size} {selected.size === 1 ? "problem" : "problems"} selected
          </span>
          <Button disabled={pending} onClick={handleSave}>
            {pending ? "Saving..." : "Save"}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

function DeleteList({ listId, listName, onDone }: { listId: string; listName: string; onDone: () => void }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    setFailed(false);
    startTransition(async () => {
      const res = await fetch(`/api/study-lists/${listId}`, { method: "DELETE" }).catch(() => null);
      if (!res?.ok) {
        setFailed(true);
        return;
      }
      onDone();
      router.refresh();
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Delete {listName}?</DialogTitle>
      </DialogHeader>
      <p className="text-sm text-muted-foreground">
        This list will be permanently removed. Your tracked problems and attempt history are not affected.
      </p>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t delete the list. Try again.
        </p>
      )}
      <DialogFooter className="border-0 bg-transparent">
        <Button variant="destructive" disabled={pending} onClick={handleDelete}>
          {pending ? "Deleting..." : "Delete list"}
        </Button>
      </DialogFooter>
    </>
  );
}

// ---------- SetPreferredButton ----------

function useTogglePreferred(listId: string, isPreferred: boolean) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      // listId may be a built-in list's `builtin:<key>`, so encode it.
      const url = `/api/study-lists/${encodeURIComponent(listId)}/preferred`;
      await fetch(url, { method: isPreferred ? "DELETE" : "PUT" });
      router.refresh();
    });
  }

  return { toggle, pending };
}

export function SetPreferredButton({
  listId,
  isPreferred,
}: {
  listId: string;
  isPreferred: boolean;
}) {
  const { toggle: handleToggle, pending } = useTogglePreferred(listId, isPreferred);

  if (isPreferred) {
    return (
      <button
        onClick={handleToggle}
        disabled={pending}
        className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary"
        title="Click to remove as preferred"
      >
        <StarIcon filled />
        Preferred
      </button>
    );
  }

  return (
    <button
      onClick={handleToggle}
      disabled={pending}
      className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
    >
      <StarIcon filled={false} />
      Set as preferred
    </button>
  );
}

// ---------- ProblemPicker ----------

function ProblemPicker({
  selected,
  onToggle,
  className,
}: {
  selected: Set<number>;
  onToggle: (id: number) => void;
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [onlySelected, setOnlySelected] = useState(false);
  // Imported lists can hold problems the picker doesn't have.
  const outsideCatalog = [...selected].filter((id) => !CATALOG_IDS.has(id)).length;

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return CATALOG.filter((p) => {
      if (onlySelected && !selected.has(p.leetcodeId)) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !String(p.leetcodeId).includes(q)
      )
        return false;
      if (topic && !p.topics.includes(topic)) return false;
      if (difficulty && p.difficulty !== difficulty) return false;
      return true;
    }).sort((a, b) => a.title.localeCompare(b.title));
  }, [search, topic, difficulty, onlySelected, selected]);

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-2", className)}>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search by name or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={topic} onValueChange={(val) => setTopic(val as string)}>
          <SelectTrigger size="sm" className="text-xs">
            <SelectValue placeholder="All topics" />
          </SelectTrigger>
          <SelectContent align="start">
            <SelectItem value="">All topics</SelectItem>
            {ALL_TOPICS.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {DIFFICULTIES.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDifficulty(difficulty === d ? "" : d)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              difficulty === d
                ? DIFF_PILL_ACTIVE[d]
                : "border-border text-muted-foreground hover:border-foreground/20 hover:text-foreground"
            )}
          >
            {DIFF_LABEL[d]}
          </button>
        ))}

        <button
          type="button"
          aria-pressed={onlySelected}
          onClick={() => setOnlySelected(!onlySelected)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            onlySelected
              ? "border-foreground/40 bg-surface-raised text-foreground"
              : "border-border text-muted-foreground hover:border-foreground/20 hover:text-foreground"
          )}
        >
          Selected
        </button>

        {(search || topic || difficulty || onlySelected) && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setTopic("");
              setDifficulty("");
              setOnlySelected(false);
            }}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto rounded-lg border border-border">
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {onlySelected && selected.size === outsideCatalog
              ? "Nothing selected yet."
              : "No problems match your search."}
          </p>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((p) => {
              const checked = selected.has(p.leetcodeId);
              return (
                <button
                  key={p.leetcodeId}
                  type="button"
                  onClick={() => onToggle(p.leetcodeId)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-raised",
                    checked && "bg-primary/5"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
                      checked
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40"
                    )}
                  >
                    {checked && (
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        fill="none"
                      >
                        <path
                          d="M2 5L4 7L8 3"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {p.title}
                    <span className="ml-1.5 text-xs text-muted-foreground">
                      #{p.leetcodeId}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                    {p.topics[0]}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-xs font-medium",
                      DIFF_COLOR[p.difficulty]
                    )}
                  >
                    {DIFF_LABEL[p.difficulty]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {filtered.length < CATALOG.length && (
        <p className="text-xs text-muted-foreground">
          Showing {filtered.length} of {CATALOG.length}.
          {onlySelected &&
            outsideCatalog > 0 &&
            ` ${outsideCatalog} imported ${outsideCatalog === 1 ? "problem isn't" : "problems aren't"} listed here but will stay on the list.`}
        </p>
      )}
    </div>
  );
}

// ---------- StarIcon ----------

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}
