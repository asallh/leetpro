import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/logo";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Reset password · LeetPro",
  robots: { index: false, follow: false },
  // The URL holds the reset token, so never pass it on as a referrer.
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <Link href="/" aria-label="LeetPro home" className="mb-8 text-lg">
        <Logo />
      </Link>
      <Card className="w-full max-w-md rounded-2xl py-2 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.55)]">
        <Suspense fallback={<div className="h-72" />}>
          <ResetPasswordForm />
        </Suspense>
      </Card>
    </div>
  );
}
