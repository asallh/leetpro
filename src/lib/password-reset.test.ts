import { describe, expect, it } from "vitest";
import { redactResetTokens, resetPasswordEmail, resetPasswordUrl } from "./password-reset";

describe("resetPasswordUrl", () => {
  it("points at the reset page on the app's own origin", () => {
    expect(resetPasswordUrl("abc123", "https://leetpro.test")).toBe("https://leetpro.test/reset-password?token=abc123");
    expect(resetPasswordUrl("abc123", "https://leetpro.test/")).toBe("https://leetpro.test/reset-password?token=abc123");
  });

  it("encodes the token", () => {
    expect(resetPasswordUrl("a&b=c", "https://leetpro.test")).toBe("https://leetpro.test/reset-password?token=a%26b%3Dc");
  });
});

describe("resetPasswordEmail", () => {
  it("puts the link in both the text and HTML versions", () => {
    const url = "https://leetpro.test/reset-password?token=abc123";
    const email = resetPasswordEmail("a@example.com", url);
    expect(email.to).toBe("a@example.com");
    expect(email.text).toContain(url);
    expect(email.html).toContain(`href="${url}"`);
  });

  it("escapes the link in HTML", () => {
    const email = resetPasswordEmail("a@example.com", 'https://leetpro.test/?a=1&b="x');
    expect(email.html).toContain('href="https://leetpro.test/?a=1&amp;b=&quot;x"');
  });
});

describe("redactResetTokens", () => {
  it("removes the token from a page URL and keeps the rest", () => {
    expect(redactResetTokens("https://leetpro.test/reset-password?token=abc123&x=1#top")).toBe(
      "https://leetpro.test/reset-password?token=redacted&x=1#top",
    );
  });

  it("removes a token encoded inside the gate's next parameter", () => {
    expect(redactResetTokens("https://leetpro.test/gate?next=%2Freset-password%3Ftoken%3Dabc123")).toBe(
      "https://leetpro.test/gate?next=%2Freset-password%3Ftoken%3Dredacted",
    );
  });

  it("reaches nested values and leaves everything else alone", () => {
    const at = new Date(0);
    expect(redactResetTokens({ n: 1, none: null, at, urls: [{ href: "/reset-password?token=abc" }], path: "/problems?q=token" })).toEqual({
      n: 1,
      none: null,
      at,
      urls: [{ href: "/reset-password?token=redacted" }],
      path: "/problems?q=token",
    });
  });
});
