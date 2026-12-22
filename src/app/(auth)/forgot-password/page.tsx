"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { RESET_LINK_MINUTES } from "@/lib/password-reset";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/logo";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error } = await authClient.requestPasswordReset({ email });
    setLoading(false);
    if (error) {
      if (error.status === 429) setError("Too many requests. Wait a minute and try again.");
      else if (error.code === "RESET_PASSWORD_DISABLED") setError("Password reset isn't available right now.");
      else setError(error.message ?? "Couldn't send the reset link. Try again.");
      return;
    }
    setSent(true);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <Link href="/" aria-label="LeetPro home" className="mb-8 text-lg">
        <Logo />
      </Link>
      <Card className="w-full max-w-md rounded-2xl py-2 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.55)]">
        <CardHeader>
          <CardTitle className="marker text-[1.75rem] leading-tight font-bold">
            {sent ? "Check your email" : "Forgot your password?"}
          </CardTitle>
          <CardDescription role={sent ? "status" : undefined} className="break-words">
            {sent
              ? `If ${email} has a LeetPro account, a reset link is on its way. It works for ${RESET_LINK_MINUTES} minutes. Check your spam folder if you don't see it.`
              : "Enter your email and we'll send you a link to choose a new one."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {sent ? (
            <Button variant="outline" size="lg" className="w-full rounded-lg" onClick={() => setSent(false)}>
              Use a different email or resend
            </Button>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">{error}</p>
              )}
              <Button type="submit" size="lg" className="w-full rounded-lg" disabled={loading}>
                {loading ? "Sending…" : "Send reset link"}
              </Button>
            </form>
          )}
          <p className="text-center text-sm text-muted-foreground">
            <Link href="/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
              Back to sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
