(async function () {
  const match = window.location.pathname.match(/\/problems\/([\w-]+)/);
  if (!match) return;
  const slug = match[1];

  // NeetCode is an Angular app: the problem header renders after load. Wait
  // for the difficulty pill itself. A broad selector such as "title" matches
  // the <head> <title> at once, so the page was read before it rendered and
  // every problem fell back to "medium" with its slug as the title.
  await waitForElement(".difficulty-pill", 15000);

  let title = readTitle() || slug;
  let difficulty = readDifficulty() || "medium";

  let leetcodeId = undefined;

  // Extract category from breadcrumb or sidebar
  const topics = [];
  const breadcrumb = document.querySelector(
    '[class*="breadcrumb"], nav a, [class*="category"]'
  );
  if (breadcrumb) {
    const cat = breadcrumb.textContent?.trim();
    if (cat && cat.length < 50) topics.push(cat);
  }

  const problemData = {
    neetcodeId: slug,
    title: title.replace(/^\d+\.\s*/, ""),
    slug,
    difficulty,
    url: `https://neetcode.io/problems/${slug}`,
    platform: "neetcode",
    topics,
    leetcodeId,
  };

  try {
    chrome.runtime.sendMessage({
      type: "PROBLEM_DETECTED",
      data: problemData,
    });
    chrome.storage.local.set({ currentProblem: problemData });
  } catch {
    // The extension was reloaded; this old content script is orphaned.
  }

  // SPA navigation: NeetCode swaps problems without a page load, and this
  // script read the problem from the DOM once. Reload on a new slug so the
  // next submission is logged against the right problem (issue #15).
  // Content scripts run in an isolated world, so patching history.pushState
  // here never sees the page's own navigation; watch the URL instead.
  const onLocationChange = () => {
    const newSlug = window.location.pathname.match(/\/problems\/([\w-]+)/)?.[1];
    if (newSlug && newSlug !== slug) location.reload();
  };
  window.addEventListener("popstate", onLocationChange);
  setInterval(onLocationChange, 1000);

  // Watch for accepted submissions and auto-show the feedback overlay
  watchForAcceptedSubmission(problemData);

  function watchForAcceptedSubmission(problem) {
    // Submit and Run share one result panel, and the URL doesn't change on
    // submit, so we key each overlay by submission rather than by page.
    const guard = lpCreateSubmitGuard(); // DOM fallback, armed by Submit
    let lastTriggerAt = 0;

    function trigger() {
      // Network and DOM signals can both see the same submission.
      if (Date.now() - lastTriggerAt < 15000) return;
      lastTriggerAt = Date.now();
      guard.handled(findAcceptedResult());
      // The header has certainly rendered by now; refresh in case the
      // first read ran before it did.
      const freshDifficulty = readDifficulty();
      if (freshDifficulty) problem.difficulty = freshDifficulty;
      const freshTitle = readTitle();
      if (freshTitle) problem.title = freshTitle.replace(/^\d+\.\s*/, "");
      readEditorSolution(grabSolutionCode).then((solution) =>
        showFeedbackOverlay(problem, solution)
      );
    }

    // Primary: submit-watch.js (MAIN world) sees NeetCode's submit response.
    // It only matches the submit function, never the Run function.
    document.addEventListener("leetpro:accepted", () => trigger());

    // Fallback: the result panel. Armed by Submit (button or Ctrl/Cmd+Enter),
    // disarmed by Run (button or Ctrl/Cmd+'), because Run renders its own
    // "Accepted" in the same panel. Keys and clicks inside the LeetPro
    // overlay never count: its own Cmd/Ctrl+Enter saves the attempt (#64).
    const arm = () => guard.arm(findAcceptedResult());
    const disarm = () => guard.disarm();

    document.addEventListener(
      "click",
      (event) => {
        if (lpFromOverlay(event)) return;
        const button = event.target?.closest?.("button");
        if (!button) return;
        const label = button.textContent?.trim().toLowerCase();
        if (button.classList.contains("submit-btn") || label === "submit") arm();
        else if (label === "run") disarm();
      },
      true
    );
    document.addEventListener(
      "keydown",
      (event) => {
        if (!(event.metaKey || event.ctrlKey) || lpFromOverlay(event)) return;
        if (event.key === "Enter") arm();
        else if (event.key === "'") disarm();
      },
      true
    );

    const observer = new MutationObserver(() => {
      if (guard.check(findAcceptedResult())) trigger();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // An element whose own text is exactly "Accepted" (the verdict heading),
    // ignoring buttons, the submissions history table, and test-case tabs.
    function findAcceptedResult() {
      const candidates = document.querySelectorAll(
        ".submission-result-accepted, h1, h2, h3, h4, span, div, p"
      );
      for (const el of candidates) {
        if (el.children.length > 0) continue;
        if (el.textContent?.trim() !== "Accepted") continue;
        if (el.closest("button, table, [role='tab']")) continue;
        return el;
      }
      return null;
    }
  }

  function readTitle() {
    const el =
      document.querySelector("h1.problem-title") ||
      document.querySelector("h1");
    return el?.textContent?.trim() || null;
  }

  // The pill looks like <span class="difficulty-pill easy">Easy</span>.
  // Prefer its class, then its text; never guess from other elements.
  function readDifficulty() {
    const pill = document.querySelector(".difficulty-pill");
    if (!pill) return null;
    for (const level of ["easy", "medium", "hard"]) {
      if (pill.classList.contains(level)) return level;
    }
    const text = pill.textContent?.trim().toLowerCase();
    return ["easy", "medium", "hard"].includes(text) ? text : null;
  }

  function grabSolutionCode() {
    // Monaco editor
    const lines = document.querySelectorAll(".view-line");
    if (lines.length > 0) {
      return [...lines].map((l) => l.textContent).join("\n");
    }
    // CodeMirror
    const cm = document.querySelector(".CodeMirror");
    if (cm?.CodeMirror) return cm.CodeMirror.getValue();
    return null;
  }

  function waitForElement(selector, timeout = 5000) {
    return new Promise((resolve) => {
      const el = document.querySelector(selector);
      if (el) return resolve(el);

      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) {
          observer.disconnect();
          resolve(el);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeout);
    });
  }
})();
