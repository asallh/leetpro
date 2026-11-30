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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

const ALL_TOPICS = [...new Set(CATALOG.flatMap((p) => p.topics))].sort();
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

export function CreateListButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [pending, startTransition] = useTransition();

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
    setOpen(true);
  }

  function handleCreate() {
    if (!name.trim()) return;
    startTransition(async () => {
      const res = await fetch("/api/study-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          problemIds: [...selected],
        }),
      });
      if (res.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <Button variant="default" size="default" onClick={handleOpen}>
        + New list
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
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

          <ProblemPicker selected={selected} onToggle={toggle} />

          <DialogFooter>
            <div className="flex w-full items-center justify-between">
              <span className="text-sm text-muted-foreground">
                {selected.size}{" "}
                {selected.size === 1 ? "problem" : "problems"} selected
              </span>
              <Button
                disabled={!name.trim() || pending}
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

// ---------- EditListProblems ----------

export function EditListProblems({
  listId,
  listName,
  initialIds,
}: {
  listId: string;
  listName: string;
  initialIds: number[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set(initialIds));
  const [pending, startTransition] = useTransition();

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleOpen() {
    setSelected(new Set(initialIds));
    setOpen(true);
  }

  function handleSave() {
    startTransition(async () => {
      await fetch(`/api/study-lists/${listId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problemIds: [...selected] }),
      });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" size="xs" onClick={handleOpen}>
        Edit problems
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit problems &mdash; {listName}</DialogTitle>
          </DialogHeader>

          <ProblemPicker selected={selected} onToggle={toggle} />

          <DialogFooter>
            <div className="flex w-full items-center justify-between">
              <span className="text-sm text-muted-foreground">
                {selected.size}{" "}
                {selected.size === 1 ? "problem" : "problems"} selected
              </span>
              <Button disabled={pending} onClick={handleSave}>
                {pending ? "Saving..." : "Save"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------- SetPreferredButton ----------

export function SetPreferredButton({
  listId,
  isPreferred,
}: {
  listId: string;
  isPreferred: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleToggle() {
    startTransition(async () => {
      if (isPreferred) {
        await fetch(`/api/study-lists/${listId}/preferred`, {
          method: "DELETE",
        });
      } else {
        await fetch(`/api/study-lists/${listId}/preferred`, {
          method: "PUT",
        });
      }
      router.refresh();
    });
  }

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

// ---------- DeleteListButton ----------

export function DeleteListButton({
  listId,
  listName,
}: {
  listId: string;
  listName: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  function handleDelete() {
    startTransition(async () => {
      await fetch(`/api/study-lists/${listId}`, { method: "DELETE" });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-raised hover:text-destructive"
        aria-label="Delete list"
      >
        <TrashIcon />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {listName}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This list will be permanently removed. Your tracked problems and
            attempt history are not affected.
          </p>
          <DialogFooter className="border-0 bg-transparent">
            <Button
              variant="destructive"
              disabled={pending}
              onClick={handleDelete}
            >
              {pending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------- ProblemPicker ----------

function ProblemPicker({
  selected,
  onToggle,
}: {
  selected: Set<number>;
  onToggle: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return CATALOG.filter((p) => {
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
  }, [search, topic, difficulty]);

  const selectedInView = filtered.filter((p) =>
    selected.has(p.leetcodeId)
  ).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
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

        {(search || topic || difficulty) && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setTopic("");
              setDifficulty("");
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
            No problems match your search.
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
          Showing {filtered.length} of {CATALOG.length}
        </p>
      )}
    </div>
  );
}

// ---------- StarIcon ----------

function TrashIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}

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
