import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkGatePassword, expectedGateToken, gateEnabled, isValidGateToken, safeNextPath } from "./site-gate";

describe("safeNextPath", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
    expect(safeNextPath("/problems?sort=recall#top")).toBe("/problems?sort=recall#top");
  });

  it("falls back to / for anything that isn't a string", () => {
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath(42)).toBe("/");
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("/\\evil.com")).toBe("/");
    expect(safeNextPath("javascript:alert(1)")).toBe("/");
    expect(safeNextPath("dashboard")).toBe("/");
  });

  it("rejects paths that browsers turn into another host", () => {
    // URL parsing strips tabs and newlines, so these become //evil.com.
    expect(safeNextPath("/\t/evil.com")).toBe("/");
    expect(safeNextPath("/\n/evil.com")).toBe("/");
    expect(safeNextPath("/\r\n/evil.com")).toBe("/");
    // A backslash after the first slash is read as a slash.
    expect(safeNextPath("/\\/evil.com")).toBe("/");
    expect(safeNextPath(" //evil.com")).toBe("/");
  });

  it("doesn't loop back to the gate", () => {
    expect(safeNextPath("/gate")).toBe("/");
    expect(safeNextPath("/gate?next=/x")).toBe("/");
  });
});

describe("gate password", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.SITE_PASSWORD = "open sesame";
    process.env.BETTER_AUTH_SECRET = "test-secret";
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("is off without SITE_PASSWORD", async () => {
    delete process.env.SITE_PASSWORD;
    expect(gateEnabled()).toBe(false);
    expect(await checkGatePassword("")).toBe(false);
    expect(await isValidGateToken("anything")).toBe(false);
  });

  it("accepts only the right password", async () => {
    expect(await checkGatePassword("open sesame")).toBe(true);
    expect(await checkGatePassword("open sesam")).toBe(false);
    expect(await checkGatePassword("")).toBe(false);
  });

  it("accepts the issued token and nothing else", async () => {
    const token = await expectedGateToken();
    expect(await isValidGateToken(token)).toBe(true);
    expect(await isValidGateToken(undefined)).toBe(false);
    expect(await isValidGateToken(token.slice(0, -1) + (token.endsWith("0") ? "1" : "0"))).toBe(false);
  });

  it("invalidates old tokens when the password changes", async () => {
    const token = await expectedGateToken();
    process.env.SITE_PASSWORD = "new password";
    expect(await isValidGateToken(token)).toBe(false);
  });
});
