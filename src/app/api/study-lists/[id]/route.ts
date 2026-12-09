import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { limitUser } from "@/lib/rate-limit";
import { readJson } from "@/lib/request";
import { updateStudyListSchema } from "@/lib/validations";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  const { id } = await ctx.params;
  const existing = await prisma.studyList.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await readJson(request);
  const parsed = updateStudyListSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const updated = await prisma.studyList.update({
    where: { id },
    data: {
      ...(parsed.data.name != null && { name: parsed.data.name }),
      ...(parsed.data.description !== undefined && {
        description: parsed.data.description,
      }),
      ...(parsed.data.problemIds != null && {
        problemIds: parsed.data.problemIds,
      }),
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  const { id } = await ctx.params;
  const existing = await prisma.studyList.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { preferredListId: true },
  });

  await prisma.$transaction(async (tx) => {
    if (user.preferredListId === id) {
      await tx.user.update({
        where: { id: session.user.id },
        data: { preferredListId: null },
      });
    }
    await tx.studyList.delete({ where: { id } });
  });

  return NextResponse.json({ deleted: true });
}
