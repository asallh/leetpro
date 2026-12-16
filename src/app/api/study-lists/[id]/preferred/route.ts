import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parsePreferredListId } from "@/lib/preferred-list";
import { limitUser } from "@/lib/rate-limit";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(_request: Request, ctx: Ctx) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  // `id` is a custom list's id or a built-in list's `builtin:<key>`.
  const { id } = await ctx.params;
  const ref = parsePreferredListId(id);
  if (!ref) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (ref.kind === "custom") {
    const existing = await prisma.studyList.findFirst({
      where: { id, userId: session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { preferredListId: id },
  });

  return NextResponse.json({ preferredListId: id });
}

export async function DELETE() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  await prisma.user.update({
    where: { id: session.user.id },
    data: { preferredListId: null },
  });

  return NextResponse.json({ preferredListId: null });
}
