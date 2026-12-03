"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/logo";
import Link from "next/link";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const FEATURES = [
  "Spaced repetition scheduling",
  "Track every attempt, note and solution",
  "Progress insights and mastery tracking",
  "Chrome extension for LeetCode and NeetCode",
  "Custom study lists",
];

type Plan = "monthly" | "annual";

export default function SubscribePage() {
  const [plan, setPlan] = useState<Plan>("monthly");
  const [loading, setLoading] = useState(false);

  async function startTrial() {
    setLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <Link href="/" aria-label="LeetPro home" className="mb-8">
        <Logo />
      </Link>
      <Card className="w-full max-w-md rounded-2xl py-2 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.55)]">
        <CardHeader className="text-center">
          <CardTitle className="marker text-[1.75rem] leading-tight font-bold">
            Start your free trial
          </CardTitle>
          <CardDescription>
            7 days free, then {plan === "monthly" ? "$8/month" : "$72/year"}. Cancel anytime.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex gap-2 rounded-lg bg-raised p-1">
            <button
              type="button"
              onClick={() => setPlan("monthly")}
              className={cn(
                "flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                plan === "monthly"
                  ? "bg-card text-ink shadow-sm"
                  : "text-muted-foreground hover:text-ink",
              )}
            >
              Monthly · $8
            </button>
            <button
              type="button"
              onClick={() => setPlan("annual")}
              className={cn(
                "flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                plan === "annual"
                  ? "bg-card text-ink shadow-sm"
                  : "text-muted-foreground hover:text-ink",
              )}
            >
              Annual · $72
              <span className="ml-1.5 text-xs text-remembered">Save 25%</span>
            </button>
          </div>
          <ul className="space-y-3">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-3 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-remembered" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <Button
            size="lg"
            className="w-full rounded-lg"
            onClick={startTrial}
            disabled={loading}
          >
            {loading ? "Redirecting to checkout…" : "Start free trial"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            You won&apos;t be charged during the trial.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
