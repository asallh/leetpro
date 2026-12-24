import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dayIn } from "@/lib/interview-plan";
import { limitUser } from "@/lib/rate-limit";
import { readJson } from "@/lib/request";
import { interviewPlanSchema } from "@/lib/validations";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export async function PUT(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await limitUser(session.user.id, "apiWrite");
  if (limited) return limited;

  const parsed = interviewPlanSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid interview date." }, { status: 400 });
  }
  const { date, timeZone } = parsed.data;
  // Both are yyyy-MM-dd, so they compare as text.
  if (date < dayIn(timeZone, new Date())) {
    return NextResponse.json({ error: "That date has already passed." }, { status: 400 });
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { preferredListId: true },
  });
  if (!user.preferredListId) {
    return NextResponse.json({ error: "Set a preferred list first." }, { status: 409 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { interviewDate: new Date(date), interviewTimeZone: timeZone },
  });
  return NextResponse.json({ date, timeZone });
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
    data: { interviewDate: null, interviewTimeZone: null },
  });
  return NextResponse.json({ date: null });
}
