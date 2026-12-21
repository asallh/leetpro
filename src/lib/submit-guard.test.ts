import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

// extension/content/submit-guard.js is a plain content script (globals, no
// exports), so run the real file in a sandbox and read its globals back.
type Guard = {
  arm(current?: object | null): void;
  disarm(): void;
  handled(current?: object | null): void;
  check(verdict: object | null): boolean;
};
type GuardApi = {
  lpCreateSubmitGuard(opts?: { windowMs?: number; now?: () => number }): Guard;
  lpFromOverlay(event: unknown): boolean;
};

function load(): GuardApi {
  const file = fileURLToPath(new URL("../../extension/content/submit-guard.js", import.meta.url));
  const context = vm.createContext({});
  vm.runInContext(readFileSync(file, "utf8"), context);
  return context as unknown as GuardApi;
}

const { lpCreateSubmitGuard, lpFromOverlay } = load();

describe("lpCreateSubmitGuard", () => {
  let clock: number;
  let guard: Guard;
  beforeEach(() => {
    clock = 0;
    guard = lpCreateSubmitGuard({ windowMs: 120_000, now: () => clock });
  });

  it("fires once for a fresh verdict after Submit", () => {
    guard.arm(null);
    const verdict = {};
    expect(guard.check(verdict)).toBe(true);
    expect(guard.check(verdict)).toBe(false);
  });

  it("stays quiet until Submit is pressed", () => {
    expect(guard.check({})).toBe(false);
  });

  it("ignores a verdict after Run disarms it", () => {
    guard.arm(null);
    guard.disarm();
    expect(guard.check({})).toBe(false);
  });

  it("expires after the window", () => {
    guard.arm(null);
    clock = 120_001;
    expect(guard.check({})).toBe(false);
  });

  // Issue #64: the overlay logged the accepted submission, then something
  // re-armed the fallback while the same "Accepted" was still on screen. The
  // next DOM change must not log it again.
  it("never re-fires for a verdict that already produced an overlay", () => {
    guard.arm(null);
    const verdict = {};
    expect(guard.check(verdict)).toBe(true);
    clock = 60_000;
    guard.arm(verdict);
    expect(guard.check(verdict)).toBe(false);
  });

  it("treats the verdict on screen at Submit time as stale", () => {
    const old = {};
    guard.arm(old);
    expect(guard.check(old)).toBe(false);
    expect(guard.check({})).toBe(true);
  });

  it("stops the fallback once the network watcher handled the submission", () => {
    guard.arm(null);
    const verdict = {};
    guard.handled(verdict);
    expect(guard.check(verdict)).toBe(false);
    guard.arm(null);
    expect(guard.check(verdict)).toBe(false);
  });
});

describe("lpFromOverlay", () => {
  const event = (path: unknown[]) => ({ composedPath: () => path });

  it("spots a key or click from inside the LeetPro overlay", () => {
    expect(lpFromOverlay(event([{ id: "" }, { id: "leetpro-feedback-overlay" }, {}]))).toBe(true);
  });

  it("lets the page's own Submit through", () => {
    expect(lpFromOverlay(event([{ id: "submit" }, {}]))).toBe(false);
    expect(lpFromOverlay({})).toBe(false);
  });
});
