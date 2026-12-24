/* eslint-disable @typescript-eslint/no-unused-vars -- globals used by leetcode.js and neetcode.js */
// Shared by the LeetCode and NeetCode content scripts. Loaded before them, so
// these are plain globals (content scripts aren't modules).

// True when a key or click came from inside the LeetPro overlay. Its own
// Cmd/Ctrl+Enter shortcut ("save") must never count as the site's Submit
// shortcut: that re-armed the result-panel fallback, which then logged the
// same accepted submission a second time (issue #64).
function lpFromOverlay(event) {
  const path = typeof event?.composedPath === "function" ? event.composedPath() : [];
  return path.some((node) => node?.id === "leetpro-feedback-overlay");
}

// Decides when the result panel's "Accepted" is a new verdict worth an
// overlay. Submit arms it for a while; Run disarms it. A verdict element that
// was already on screen when Submit was pressed, or that already produced an
// overlay, is stale and never fires again, however often the page re-renders.
function lpCreateSubmitGuard({ windowMs = 2 * 60 * 1000, now = () => Date.now() } = {}) {
  let armedUntil = 0;
  const seen = new WeakSet();
  const remember = (verdict) => {
    if (verdict && typeof verdict === "object") seen.add(verdict);
  };

  return {
    // Pass the verdict currently shown, if any: it belongs to an older run.
    arm(currentVerdict) {
      armedUntil = now() + windowMs;
      remember(currentVerdict);
    },
    disarm() {
      armedUntil = 0;
    },
    // Another signal (the network watcher) handled this submission.
    handled(currentVerdict) {
      armedUntil = 0;
      remember(currentVerdict);
    },
    // On a DOM change: true once for a fresh verdict while armed.
    check(verdict) {
      if (!verdict || now() >= armedUntil || seen.has(verdict)) return false;
      remember(verdict);
      armedUntil = 0;
      return true;
    },
  };
}
