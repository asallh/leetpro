"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const titleClass = "marker text-[1.75rem] leading-tight font-bold";
const linkButtonClass = cn(buttonVariants({ size: "lg" }), "w-full rounded-lg");

export function ResetPasswordForm() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "done" | "invalid">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (password !== confirm) {
      setError("The passwords don't match.");
      return;
    }
    setState("saving");
    setError("");
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    if (!error) {
      setState("done");
      return;
    }
    if (error.code === "INVALID_TOKEN") {
      setState("invalid");
      return;
    }
    setState("idle");
    setError(
      error.status === 429
        ? "Too many attempts. Wait a minute and try again."
        : (error.message ?? "Couldn't reset your password. Try again."),
    );
  }

  if (state === "done") {
    return (
      <>
        <CardHeader>
          <CardTitle className={titleClass}>Password changed</CardTitle>
          <CardDescription role="status">
            You&apos;re signed out everywhere. Sign in with your new password.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* `expired`: this browser may still hold a cookie for a session the
              reset just ended, and the proxy would bounce it off /sign-in. */}
          <Link href="/sign-in?expired=1" className={linkButtonClass}>
            Sign in
          </Link>
        </CardContent>
      </>
    );
  }

  if (!token || state === "invalid") {
    return (
      <>
        <CardHeader>
          <CardTitle className={titleClass}>This link doesn&apos;t work</CardTitle>
          <CardDescription role="alert">
            It has expired, was already used, or is incomplete. Request a new one to reset your password.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/forgot-password" className={linkButtonClass}>
            Get a new link
          </Link>
        </CardContent>
      </>
    );
  }

  return (
    <>
      <CardHeader>
        <CardTitle className={titleClass}>Choose a new password</CardTitle>
        <CardDescription>Saving it signs you out on all your devices.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              placeholder="Min 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              maxLength={128}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">{error}</p>
          )}
          <Button type="submit" size="lg" className="w-full rounded-lg" disabled={state === "saving"}>
            {state === "saving" ? "Saving…" : "Save new password"}
          </Button>
        </form>
      </CardContent>
    </>
  );
}
