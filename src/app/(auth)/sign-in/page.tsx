"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import Link from "next/link";
import { Logo } from "@/components/logo";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error } = await signIn.email({
      email,
      password,
    });
    if (error) {
      setError(error.message ?? "Sign in failed");
      setLoading(false);
      return;
    }
    router.push("/dashboard");
  }

  async function handleSocialSignIn(provider: "google" | "github" | "discord") {
    await signIn.social({ provider, callbackURL: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <Link
        href="/"
        aria-label="LeetPro home"
        className="mb-8 text-lg"
      >
        <Logo />
      </Link>
      <Card className="w-full max-w-md rounded-2xl py-2 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.55)]">
        <CardHeader>
          <CardTitle className="marker text-[1.75rem] leading-tight font-bold">Welcome back</CardTitle>
          <CardDescription>Sign in to your LeetPro account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Button
              variant="outline"
              size="lg"
              className="rounded-lg"
              onClick={() => handleSocialSignIn("google")}
            >
              Google
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="rounded-lg"
              onClick={() => handleSocialSignIn("github")}
            >
              GitHub
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="rounded-lg"
              onClick={() => handleSocialSignIn("discord")}
            >
              Discord
            </Button>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <Separator className="w-full" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="bg-card px-2 text-muted-foreground">
                or use your email
              </span>
            </div>
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <p className="text-right text-sm">
                <Link href="/forgot-password" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Forgot password?
                </Link>
              </p>
            </div>
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
            <Button type="submit" size="lg" className="w-full rounded-lg" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/sign-up" className="font-medium text-primary underline-offset-4 hover:underline">
              Sign up
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
