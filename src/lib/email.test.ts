import { afterEach, describe, expect, it, vi } from "vitest";
import { canSendEmail, sendEmail } from "./email";

const email = { to: "a@example.com", subject: "Hi", text: "secret link", html: "<p>secret link</p>" };

function env(nodeEnv: string, apiKey = "", from = "") {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.stubEnv("RESEND_API_KEY", apiKey);
  vi.stubEnv("EMAIL_FROM", from);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("canSendEmail", () => {
  it("needs both settings in production", () => {
    env("production");
    expect(canSendEmail()).toBe(false);
    env("production", "key");
    expect(canSendEmail()).toBe(false);
    env("production", "key", "LeetPro <a@leetpro.test>");
    expect(canSendEmail()).toBe(true);
  });

  it("falls back to the log in development", () => {
    env("development");
    expect(canSendEmail()).toBe(true);
  });
});

describe("sendEmail", () => {
  it("logs in development but never in production when unconfigured", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    env("production");
    await expect(sendEmail(email)).rejects.toThrow("not configured");
    expect(log).not.toHaveBeenCalled();
    env("development");
    await sendEmail(email);
    expect(log.mock.calls[0][0]).toContain("secret link");
  });

  it("posts to Resend and throws when it refuses", async () => {
    env("production", "key", "LeetPro <a@leetpro.test>");
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("{}")).mockResolvedValueOnce(new Response("bad domain", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmail(email);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer key");
    expect(JSON.parse(init.body)).toEqual({ from: "LeetPro <a@leetpro.test>", ...email });
    await expect(sendEmail(email)).rejects.toThrow("403");
  });
});
