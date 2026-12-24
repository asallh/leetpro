// Transactional email through Resend's HTTP API (https://resend.com/docs).

export type Email = { to: string; subject: string; text: string; html: string };

function emailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  return apiKey && from ? { apiKey, from } : null;
}

/**
 * Whether emails can go anywhere: a configured provider, or the server log
 * outside production builds. Never the log in production, since emails carry
 * password reset links.
 */
export function canSendEmail(): boolean {
  return emailConfig() !== null || process.env.NODE_ENV !== "production";
}

/** Sends one email. Throws if the provider refuses it or can't be reached. */
export async function sendEmail(email: Email): Promise<void> {
  const config = emailConfig();
  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email is not configured: set RESEND_API_KEY and EMAIL_FROM.");
    }
    console.info(`[email] Not configured, so not sent.\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: config.from, ...email }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Resend refused the email (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
}
