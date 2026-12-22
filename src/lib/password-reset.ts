import type { Email } from "./email";

/** How long a reset link works. The email and the pages state this. */
export const RESET_LINK_MINUTES = 60;

/**
 * The link we email. It opens our own page instead of Better Auth's
 * /api/auth/reset-password/:token redirect, because the site gate answers API
 * paths with a JSON 401 but sends pages through /gate and back.
 */
export function resetPasswordUrl(token: string, baseUrl: string): string {
  const url = new URL("/reset-password", baseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

export function resetPasswordEmail(to: string, url: string): Email {
  const intro = "Someone asked to reset the password for your LeetPro account. Choose a new one here:";
  const outro = `The link works once and expires in ${RESET_LINK_MINUTES} minutes. If this wasn't you, ignore this email and your password stays the same.`;
  const href = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return {
    to,
    subject: "Reset your LeetPro password",
    text: `${intro}\n\n${url}\n\n${outro}\n`,
    html: [
      `<div style="font-family:system-ui,-apple-system,sans-serif;font-size:16px;line-height:1.5;color:#16171A;max-width:480px">`,
      `<p>${intro}</p>`,
      `<p><a href="${href}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#F0B429;color:#1A1408;font-weight:600;text-decoration:none">Reset password</a></p>`,
      `<p>${outro}</p>`,
      `</div>`,
    ].join(""),
  };
}

// Matches token=… as is, and percent-encoded inside another URL
// (/gate?next=%2Freset-password%3Ftoken%3D…).
const TOKEN_PARAM = /(\btoken|%3Ftoken|%26token)(=|%3D|%253D)[^&#%"'\s]+/gi;

/**
 * Copies a value with reset tokens removed from every string in it, so page
 * URLs sent to analytics can't be used to take over an account.
 */
export function redactResetTokens<T>(value: T): T {
  if (typeof value === "string") return value.replace(TOKEN_PARAM, "$1$2redacted") as T;
  if (Array.isArray(value)) return value.map(redactResetTokens) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactResetTokens(v)])) as T;
  }
  return value;
}
