import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { limitUser } from "@/lib/rate-limit";
import { readJson } from "@/lib/request";
import { createStudyListSchema } from "@/lib/validations";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiRead");
  if (limited) return limited;

  const lists = await prisma.studyList.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { preferredListId: true },
  });

  return NextResponse.json({ lists, preferredListId: user.preferredListId });
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  const body = await readJson(request);
  const parsed = createStudyListSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const count = await prisma.studyList.count({
    where: { userId: session.user.id },
  });
  if (count >= 20) {
    return NextResponse.json(
      { error: "Maximum of 20 custom lists reached" },
      { status: 400 }
    );
  }

  const list = await prisma.studyList.create({
    data: {
      userId: session.user.id,
      name: parsed.data.name,
      description: parsed.data.description,
      problemIds: parsed.data.problemIds,
    },
  });

  return NextResponse.json(list, { status: 201 });
}
