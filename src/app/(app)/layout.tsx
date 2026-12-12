import { redirect } from "next/navigation";
import { Nav } from "@/components/nav";
import { envPill } from "@/lib/app-env";
import { getRequiredSession } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { hasActiveSubscription } from "@/lib/subscription";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getRequiredSession();
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { subscriptionStatus: true, trialEndsAt: true },
  });

  if (!hasActiveSubscription(user)) {
    redirect("/subscribe");
  }

  return (
    <>
      <Nav envPill={envPill()} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
        {children}
      </main>
    </>
  );
}
