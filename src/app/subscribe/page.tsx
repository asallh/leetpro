import { Suspense } from "react";
import { envPill } from "@/lib/app-env";
import { stripeKeyMode } from "@/lib/billing";
import { SubscribeForm } from "./subscribe-form";

export default function SubscribePage(props: PageProps<"/subscribe">) {
  return (
    <Suspense>
      <SubscribeContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SubscribeContent({ searchParams }: { searchParams: PageProps<"/subscribe">["searchParams"] }) {
  // Awaiting the request's params first keeps this per request, so the key
  // below is read at runtime rather than baked in at build.
  const { canceled } = await searchParams;
  // Test cards are listed only when the server holds a test key in a
  // pre-release environment (ENV=dev or ENV=test), never in production.
  const testMode = stripeKeyMode(process.env.STRIPE_SECRET_KEY) === "test" && envPill() !== null;
  return <SubscribeForm testMode={testMode} canceled={canceled === "true"} />;
}
