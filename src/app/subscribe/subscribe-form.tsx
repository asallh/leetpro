"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/logo";
import Link from "next/link";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { DEFAULT_PLAN, PLANS, TEST_CARDS, TRIAL_DAYS, annualSavings, planInfo, type Plan } from "@/lib/billing";

const FEATURES = [
  "Spaced repetition scheduling",
  "Track every attempt, note and solution",
  "Progress insights and mastery tracking",
  "Chrome extension for LeetCode and NeetCode",
  "Custom study lists",
];

export function SubscribeForm({ testMode, canceled }: { testMode: boolean; canceled: boolean }) {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>(DEFAULT_PLAN);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selected = planInfo(plan);
  const savings = annualSavings();

  async function startTrial() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      if (res.status === 401) {
        // Signed out: make an account first. The app sends new accounts
        // back here because they have no subscription yet.
        router.push("/sign-up");
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error ?? "Couldn't start checkout. Try again.");
    } catch {
      setError("Couldn't reach the server. Try again.");
    }
    setLoading(false);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link href="/" aria-label="LeetPro home" className="mb-8">
        <Logo />
      </Link>
      <Card className="w-full max-w-md rounded-2xl py-2 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.55)]">
        <CardHeader className="text-center">
          <CardTitle className="marker text-[1.75rem] leading-tight font-bold">Choose your plan</CardTitle>
          <CardDescription>
            {TRIAL_DAYS} days free on either plan. Cancel anytime before the trial ends and you pay nothing.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {canceled && (
            <p className="rounded-lg bg-raised px-3 py-2 text-sm text-muted-foreground">
              Checkout was canceled and nothing was charged. Pick a plan to try again.
            </p>
          )}

          <div role="radiogroup" aria-label="Billing plan" className="space-y-3">
            {PLANS.map((p) => {
              const checked = plan === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => setPlan(p.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors",
                    checked ? "border-primary bg-raised" : "border-border hover:bg-raised",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-full border",
                      checked ? "border-primary" : "border-muted-foreground",
                    )}
                  >
                    {checked && <span className="size-2 rounded-full bg-primary" />}
                  </span>
                  <span className="flex-1">
                    <span className="flex items-center gap-2 font-medium">
                      {p.label}
                      {p.id === "annual" && (
                        <span className="rounded-full bg-remembered-soft px-2 py-0.5 text-xs text-remembered">
                          Best value, save {savings.percent}%
                        </span>
                      )}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {p.period === "year"
                        ? `$${p.price} billed yearly, $${savings.dollars} less than monthly`
                        : `$${p.price} billed every month`}
                    </span>
                  </span>
                  <span className="num text-right">
                    <span className="font-semibold">${p.perMonth}</span>
                    <span className="text-sm text-muted-foreground">/mo</span>
                  </span>
                </button>
              );
            })}
          </div>

          <ul className="space-y-3">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-3 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-remembered" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <Button size="lg" className="w-full rounded-lg" onClick={startTrial} disabled={loading}>
            {loading ? "Redirecting to checkout…" : `Start free trial, ${selected.label.toLowerCase()} plan`}
          </Button>
          {error && (
            <p role="alert" className="text-center text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="text-center text-sm text-muted-foreground">
            Nothing is charged today. After {TRIAL_DAYS} days you pay ${selected.price} per {selected.period}.
          </p>
        </CardContent>
      </Card>

      {testMode && <TestCards />}
    </div>
  );
}

/** Stripe test-mode card numbers. Only rendered when the server has a test key. */
function TestCards() {
  return (
    <section aria-labelledby="test-cards" className="mt-6 w-full max-w-md rounded-2xl border border-dashed px-5 py-4 text-sm">
      <h2 id="test-cards" className="font-semibold">
        Stripe test mode
      </h2>
      <p className="mt-1 text-muted-foreground">
        No real money moves. At checkout use any future expiry, any CVC and any postcode with one of these cards:
      </p>
      <ul className="mt-3 space-y-2">
        {TEST_CARDS.map((card) => (
          <li key={card.number}>
            <code className="num font-medium">{card.number}</code>
            <span className="block text-muted-foreground">{card.outcome}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
