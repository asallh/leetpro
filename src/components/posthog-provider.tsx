"use client";

import posthog from "posthog-js";
import { PostHogProvider as PHProvider } from "posthog-js/react";
import { useEffect, useRef } from "react";
import { useSession } from "@/lib/auth-client";
import { redactResetTokens } from "@/lib/password-reset";

const LAST_VISIT_KEY = "leetpro_last_visit";
const DAY_MS = 24 * 60 * 60 * 1000;

function usePostHogInit() {
  const initialized = useRef(false);
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
    if (!key || initialized.current) return;
    initialized.current = true;
    posthog.init(key, {
      api_host: host || "https://us.i.posthog.com",
      capture_pageview: true,
      capture_pageleave: true,
      // Events carry page URLs, and a reset link's URL holds its token.
      before_send: redactResetTokens,
      loaded: () => {},
    });
  }, []);
}

function PostHogIdentify() {
  const { data: session } = useSession();
  const identified = useRef<string | null>(null);

  useEffect(() => {
    if (!session?.user || !posthog.__loaded) return;
    const uid = session.user.id;
    if (identified.current === uid) return;
    identified.current = uid;
    posthog.identify(uid, { email: session.user.email, name: session.user.name });

    // return_visit: fire if last visit was >24h ago
    try {
      const last = localStorage.getItem(LAST_VISIT_KEY);
      if (last && Date.now() - Number(last) > DAY_MS) {
        posthog.capture("return_visit", { userId: uid });
      }
      localStorage.setItem(LAST_VISIT_KEY, String(Date.now()));
    } catch {
      // localStorage unavailable
    }
  }, [session]);

  return null;
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  usePostHogInit();

  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    return <>{children}</>;
  }

  return (
    <PHProvider client={posthog}>
      <PostHogIdentify />
      {children}
    </PHProvider>
  );
}
