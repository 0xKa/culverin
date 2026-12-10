import { expect, test } from "bun:test";
import { initialView, reduce } from "../../extension/src/popup/state";

test("tracks repository, busy state, result and details", () => {
  const repository = reduce(initialView, {
    type: "repository",
    value: "owner/repo",
    url: "https://github.com/owner/repo",
  });
  expect(repository.analysisVisible).toBe(true);
  expect(repository.repository).toBe("owner/repo");
  expect(repository.repositoryUrl).toBe("https://github.com/owner/repo");
  const busy = reduce(repository, { type: "busy", busy: true, disabled: true });
  expect(busy.cancelVisible).toBe(true);
  const ready = busy;
  const result = {
    codeTotal: "1",
    fileTotal: "1",
    fileLabel: "file",
    fileTitle: "All files at this commit, 1 counted as code or text.",
    stats: [],
    commit: "abc",
    snapshotSize: "20 B",
    sizeTitle: "Total size of the files at commit abc, as checked out.",
    revision: { name: "main", commit: false },
    url: "https://github.com/owner/repo",
    codeSummary: [],
    codeRows: [],
    textSummary: [],
    textRows: [],
    otherSummary: [],
    otherRows: [],
    mediaSummary: [],
    mediaRows: [],
    noLanguages: "No language totals.",
    coverage: "",
    oversizedFiles: [],
  };
  expect(ready.reanalyze).toBe(false);
  const shown = reduce(ready, { type: "result", value: result });
  expect(shown.detailsOpen).toBe(true);
  expect(shown.reanalyze).toBe(true);
  expect(shown.result?.snapshotSize).toBe("20 B");
  const collapsed = reduce(shown, { type: "details", open: false });
  const reanalyzing = reduce(collapsed, {
    type: "busy",
    busy: true,
    disabled: true,
  });
  expect(reanalyzing.result).toBe(result);
  expect(reanalyzing.result?.snapshotSize).toBe("20 B");
  expect(reanalyzing.detailsOpen).toBe(false);
  expect(reanalyzing.reanalyze).toBe(true);
  const updated = reduce(reanalyzing, {
    type: "result",
    value: { ...result, codeTotal: "2" },
  });
  expect(updated.result?.codeTotal).toBe("2");
  expect(updated.detailsOpen).toBe(false);
  const cleared = reduce(shown, { type: "clearResult" });
  expect(cleared.result).toBeUndefined();
  expect(cleared.detailsOpen).toBe(false);
  expect(cleared.reanalyze).toBe(false);
});

test("stays pending until revealed", () => {
  expect(initialView.pending).toBe(true);
  const revealed = reduce(initialView, { type: "reveal" });
  expect(revealed.pending).toBe(false);
  expect(reduce(revealed, { type: "reveal" })).toBe(revealed);
});

test("leaving a repository resets every repository-specific field", () => {
  const active = {
    ...initialView,
    repository: "owner/repo",
    analysisVisible: true,
    analyzeDisabled: false,
    cancelVisible: true,
    ignoreSummary: "Ignored files: 1 rule",
    detailsOpen: true,
    reanalyze: true,
  };
  expect(reduce(active, { type: "left" })).toEqual({
    ...initialView,
    pending: false,
    status: {
      label: "Tab changed",
      tone: "neutral",
      mark: "idle",
      detail: "The active tab changed. Reopen the popup to analyze it.",
    },
  });
});

test("keeps the API limit when leaving a repository", () => {
  const apiLimit = {
    text: "API 57/60",
    title: "",
    value: { limit: 60, remaining: 57, reset: 1 },
    now: 0,
  };
  const shown = reduce(initialView, { type: "apiLimit", value: apiLimit });
  expect(shown.apiLimit).toEqual(apiLimit);
  expect(reduce(shown, { type: "left" }).apiLimit).toEqual(apiLimit);
  expect(reduce(shown, { type: "apiLimit" }).apiLimit).toBeUndefined();
});

test("shows and hides the GitHub settings action", () => {
  const shown = reduce(initialView, {
    type: "connect",
    label: "Connect GitHub",
  });
  expect(shown.connect).toBe("Connect GitHub");
  expect(reduce(shown, { type: "connect", label: "Connect GitHub" })).toBe(
    shown,
  );
  expect(reduce(shown, { type: "connect" }).connect).toBeUndefined();
  expect(reduce(shown, { type: "left" }).connect).toBeUndefined();
});

test("keeps wait times with their result until the result is cleared", () => {
  let view = reduce(initialView, {
    type: "waited",
    value: "Waited 38s for GitHub and 4.1s for the counter",
  });
  expect(view.waited).toBe("Waited 38s for GitHub and 4.1s for the counter");
  expect(
    reduce(view, {
      type: "waited",
      value: "Waited 38s for GitHub and 4.1s for the counter",
    }),
  ).toBe(view);
  view = reduce(view, { type: "busy", busy: true, disabled: true });
  expect(view.waited).toBe("Waited 38s for GitHub and 4.1s for the counter");
  view = reduce(view, { type: "clearResult" });
  expect(view.waited).toBeUndefined();
});

test("shows a timer only while busy and keeps the last duration", () => {
  let view = reduce(initialView, { type: "busy", busy: true, disabled: true });
  view = reduce(view, { type: "timer", value: { queued: true } });
  expect(view.timer).toEqual({ queued: true });
  view = reduce(view, { type: "timer", value: { startedAt: 1_000 } });
  expect(view.timer).toEqual({ startedAt: 1_000 });
  view = reduce(view, { type: "filesRead", value: "12,480 files read" });
  expect(view.filesRead).toBe("12,480 files read");
  expect(reduce(view, { type: "filesRead", value: "12,480 files read" })).toBe(
    view,
  );
  view = reduce(view, { type: "duration", value: "Counted in 42s" });
  view = reduce(view, { type: "busy", busy: false, disabled: false });
  expect(view.timer).toBeUndefined();
  expect(view.filesRead).toBeUndefined();
  expect(view.duration).toBe("Counted in 42s");
  view = reduce(view, { type: "left" });
  expect(view.duration).toBeUndefined();
});
