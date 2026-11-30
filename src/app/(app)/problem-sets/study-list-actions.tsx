"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function CreateListButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  async function handleCreate() {
    if (!name.trim()) return;
    startTransition(async () => {
      const res = await fetch("/api/study-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (res.ok) {
        setName("");
        setOpen(false);
        router.refresh();
      }
    });
  }

  if (!open) {
    return (
      <Button variant="default" size="default" onClick={() => setOpen(true)}>
        + New list
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <input
        autoFocus
        type="text"
        placeholder="List name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleCreate();
          if (e.key === "Escape") setOpen(false);
        }}
        className="h-8 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
      />
      <Button size="default" disabled={!name.trim() || pending} onClick={handleCreate}>
        {pending ? "Creating..." : "Create"}
      </Button>
      <Button variant="ghost" size="default" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </div>
  );
}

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

export function DeleteListButton({ listId }: { listId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  function handleDelete() {
    startTransition(async () => {
      await fetch(`/api/study-lists/${listId}`, { method: "DELETE" });
      router.refresh();
    });
  }

  if (confirming) {
    return (
      <span className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Delete this list?</span>
        <Button variant="destructive" size="xs" disabled={pending} onClick={handleDelete}>
          {pending ? "Deleting..." : "Yes, delete"}
        </Button>
        <Button variant="ghost" size="xs" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      </span>
    );
  }

  return (
    <Button variant="ghost" size="xs" onClick={() => setConfirming(true)} className="text-muted-foreground">
      Delete
    </Button>
  );
}

export function EditListProblems({
  listId,
  initialIds,
}: {
  listId: string;
  initialIds: number[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [ids, setIds] = useState(initialIds.join(", "));
  const [pending, startTransition] = useTransition();

  function handleSave() {
    const parsed = ids
      .split(/[,\s]+/)
      .map((s) => parseInt(s, 10))
      .filter((n) => !isNaN(n) && n > 0);

    startTransition(async () => {
      await fetch(`/api/study-lists/${listId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problemIds: parsed }),
      });
      setEditing(false);
      router.refresh();
    });
  }

  if (!editing) {
    return (
      <Button variant="outline" size="xs" onClick={() => setEditing(true)}>
        Edit
      </Button>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      <label className="block text-sm text-muted-foreground">
        LeetCode problem IDs (comma-separated)
      </label>
      <textarea
        value={ids}
        onChange={(e) => setIds(e.target.value)}
        rows={3}
        className="w-full rounded-lg border border-border bg-background p-3 text-sm font-mono outline-none focus:border-primary"
        placeholder="1, 15, 121, 238"
      />
      <div className="flex gap-2">
        <Button size="xs" disabled={pending} onClick={handleSave}>
          {pending ? "Saving..." : "Save"}
        </Button>
        <Button variant="ghost" size="xs" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    </div>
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
