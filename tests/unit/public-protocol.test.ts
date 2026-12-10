import { expect, test } from "bun:test";
import { completedResult } from "./support/result";
import { pageContext } from "../../extension/src/content/repository";
import {
  pageRepository,
  pageRoute,
  sameRepository,
  tabRepository,
  tabRoute,
} from "../../extension/src/github/repository";
import {
  publicFailure,
  validEnvelope,
  validPopupPublicRequest,
  validPublicReply,
  validPublicRequest,
  validSummaryUpdate,
} from "../../extension/src/protocol/public";

const requestId = "123e4567-e89b-42d3-a456-426614174000";
const navigationId = "123e4567-e89b-42d3-a456-426614174001";
const sha = "a".repeat(40);
const envelope = {
  repositoryId: "42",
  owner: "owner",
  name: "repo",
  defaultBranch: "main",
  visibility: "public",
  sha,
  sizeKb: 2048,
  resolvedAt: Date.now(),
};

test("accepts only GitHub repository overview routes", () => {
  expect(pageRepository("https://github.com/owner/repo")).toEqual({
    owner: "owner",
    name: "repo",
  });
  expect(pageRepository("https://github.com/owner/repo/")).toEqual({
    owner: "owner",
    name: "repo",
  });
  for (const url of [
    "https://github.com/owner/repo#readme",
    "https://github.com/owner/repo/#usage",
    "https://github.com/owner/repo#",
    "https://github.com/owner/repo?tab=readme-ov-file",
    "https://github.com/owner/repo?tab=contributing-ov-file#readme",
  ]) {
    expect(pageRepository(url)).toEqual({ owner: "owner", name: "repo" });
    expect(pageRoute(url)).toEqual({
      repository: { owner: "owner", name: "repo" },
    });
  }
  for (const [url, ref] of [
    ["https://github.com/owner/repo/tree/main", "main"],
    ["https://github.com/owner/repo/tree/main/", "main"],
    [
      "https://github.com/owner/repo/tree/release/1.x?tab=readme",
      "release/1.x",
    ],
    ["https://github.com/owner/repo/tree/caf%C3%A9", "café"],
  ] as const)
    expect(pageRoute(url)).toEqual({
      repository: { owner: "owner", name: "repo" },
      ref,
    });
  for (const url of [
    "https://github.com/owner/repo/issues",
    "https://github.com/owner/repo/issues#readme",
    "https://github.com/owner/repo/tree",
    "https://github.com/owner/repo/tree/",
    "https://github.com/owner/repo/tree/a//b",
    "https://github.com/owner/repo/tree/%E0%A4%A",
    "https://github.com/owner/repo/blob/main/README.md",
    "https://github.com/owner/repo/pulls",
    "https://github.com/owner//repo",
    "https://evil.example/owner/repo",
    "https://user@github.com/owner/repo",
    "https://github.com/owner/..",
    "https://github.com/owner",
    "https://github.com/settings/profile",
  ])
    expect(pageRepository(url)).toBeUndefined();
});

test("reads the branch, tag, or commit that a repository page names", () => {
  const repository = { owner: "owner", name: "repo" };
  for (const [url, target] of [
    ["https://github.com/owner/repo", undefined],
    ["https://github.com/owner/repo/issues", undefined],
    ["https://github.com/owner/repo/pull/4/files", undefined],
    [
      "https://github.com/owner/repo/tree/ding-dong",
      { path: "ding-dong", exact: false },
    ],
    [
      "https://github.com/owner/repo/tree/ding-dong/src/",
      { path: "ding-dong/src", exact: false },
    ],
    [
      "https://github.com/owner/repo/blob/feature/x/README.md#L2",
      { path: "feature/x/README.md", exact: false },
    ],
    [
      "https://github.com/owner/repo/blame/v1.0/a.ts",
      { path: "v1.0/a.ts", exact: false },
    ],
    [
      "https://github.com/owner/repo/commits/main?author=octo",
      { path: "main", exact: false },
    ],
    [
      "https://github.com/owner/repo/commit/ABCDEF1",
      { path: "ABCDEF1", exact: true },
    ],
    [
      "https://github.com/owner/repo/releases/tag/v2.0%2Brc",
      { path: "v2.0+rc", exact: true },
    ],
    ["https://github.com/owner/repo/commit/xyz", undefined],
    ["https://github.com/owner/repo/tree/a//b", undefined],
  ] as const)
    expect(tabRoute(url)).toEqual(
      target === undefined ? { repository } : { repository, target },
    );
  expect(
    tabRoute(`https://github.com/owner/repo/tree/${"a/".repeat(600)}b`),
  ).toEqual({ repository });
  expect(tabRoute("https://github.com/settings/profile")).toBeUndefined();
});

test("recognizes every page inside a repository for the toolbar popup", () => {
  for (const url of [
    "https://github.com/owner/repo",
    "https://github.com/owner/repo?tab=readme-ov-file",
    "https://github.com/owner/repo/issues",
    "https://github.com/owner/repo/releases/",
    "https://github.com/owner/repo/graphs/contributors?from=7%2F11%2F2026",
    "https://github.com/owner/repo/tree/main/src",
    "https://github.com/owner/repo/blob/main/README.md#L4",
    "https://github.com/Settings-fan/repo/pulls",
  ])
    expect(tabRepository(url)?.name).toBe("repo");
  for (const url of [
    "https://github.com/owner",
    "https://github.com/owner?tab=repositories",
    "https://github.com/settings/profile",
    "https://github.com/Settings/profile",
    "https://github.com/orgs/owner/people",
    "https://github.com/marketplace/actions/checkout",
    "https://github.com/topics/rust",
    "https://github.com/trending/rust?since=daily",
    "https://github.com/sponsors/owner",
    "https://github.com/users/owner/projects/1",
    "https://github.com/user-attachments/assets/1",
    "https://github.com/owner//repo/issues",
    "https://gist.github.com/owner/repo",
    "https://evil.example/owner/repo/issues",
  ])
    expect(tabRepository(url)).toBeUndefined();
});

test("anchors the summary after the visible About forks row", () => {
  const row = (visible: boolean, app: Element | null = null) =>
    ({
      checkVisibility: () => visible,
      closest: () => app,
    }) as unknown as Element;
  const link = (href: string, parent: Element) =>
    ({ parentElement: parent, getAttribute: () => href }) as unknown as Element;
  const app = (loaded: boolean) =>
    ({
      classList: { contains: (name: string) => loaded && name === "loaded" },
    }) as unknown as Element;
  const page = (links: Element[], nwo?: string) =>
    ({
      querySelectorAll(selector: string) {
        return selector === ".mt-2 > a[href]" ? links : [];
      },
      querySelector(selector: string) {
        return nwo !== undefined &&
          selector === 'meta[name="octolytics-dimension-repository_nwo"]'
          ? ({ getAttribute: () => nwo } as unknown as Element)
          : null;
      },
    }) as unknown as Document;
  const hidden = row(false);
  const forks = row(true);
  const document = page([
    link("/owner/repo/stargazers", row(true)),
    link("/Owner/Repo/forks", hidden),
    link("/other/repo/forks", row(true)),
    link("/owner/repo/forks", forks),
  ]);
  expect(pageContext("https://github.com/owner/repo", document)).toEqual({
    repository: { owner: "owner", name: "repo" },
    ref: "",
    anchor: forks,
  });
  expect(
    pageContext("https://github.com/owner/repo/issues", document),
  ).toBeUndefined();
  expect(
    pageContext("https://github.com/OWNER/REPO#readme", document)?.anchor,
  ).toBe(forks);
  expect(
    pageContext(
      "https://github.com/owner/repo",
      page([link("/owner/repo/forks", hidden)]),
    ),
  ).toBeUndefined();
  expect(
    pageContext("https://github.com/owner/repo", page([])),
  ).toBeUndefined();
  const loaded = row(true, app(true));
  expect(
    pageContext(
      "https://github.com/owner/repo",
      page([link("/owner/repo/forks", loaded)]),
    )?.anchor,
  ).toBe(loaded);
});

test("shows the summary on branch overviews that have an About sidebar", () => {
  const forks = {
    checkVisibility: () => true,
    closest: () => null,
  } as unknown as Element;
  const link = {
    parentElement: forks,
    getAttribute: () => "/owner/repo/forks",
  } as unknown as Element;
  const page = (links: Element[], nwo?: string) =>
    ({
      querySelectorAll: (selector: string) =>
        selector === ".mt-2 > a[href]" ? links : [],
      querySelector: (selector: string) =>
        nwo !== undefined &&
        selector === 'meta[name="octolytics-dimension-repository_nwo"]'
          ? ({ getAttribute: () => nwo } as unknown as Element)
          : null,
    }) as unknown as Document;
  const repository = { owner: "owner", name: "repo" };
  expect(
    pageContext(
      "https://github.com/owner/repo?tab=readme-ov-file",
      page([link]),
    ),
  ).toEqual({ repository, ref: "", anchor: forks });
  for (const [url, ref] of [
    ["https://github.com/owner/repo/tree/main", "main"],
    ["https://github.com/owner/repo/tree/ding-dong", "ding-dong"],
    ["https://github.com/owner/repo/tree/feature/x?tab=readme", "feature/x"],
    ["https://github.com/owner/repo/tree/v1.0", "v1.0"],
  ] as const)
    expect(pageContext(url, page([link]))).toEqual({
      repository,
      ref,
      anchor: forks,
    });
  expect(
    pageContext("https://github.com/owner/repo", page([], "owner/repo")),
  ).toEqual({ repository, ref: "" });
  for (const url of [
    "https://github.com/owner/repo/tree/ding-dong",
    "https://github.com/owner/repo/tree/main/src",
  ])
    expect(pageContext(url, page([], "owner/repo"))).toBeUndefined();
  expect(
    pageContext(
      "https://github.com/owner/repo/blob/main/README.md",
      page([link]),
    ),
  ).toBeUndefined();
});

test("starts from the repository marker and waits for GitHub hydration", () => {
  const hydrating = {
    classList: { contains: () => false },
  } as unknown as Element;
  const row = {
    checkVisibility: () => true,
    closest: () => hydrating,
  } as unknown as Element;
  const page = (links: Element[], nwo?: string) =>
    ({
      querySelectorAll: () => links,
      querySelector: (selector: string) =>
        nwo !== undefined &&
        selector === 'meta[name="octolytics-dimension-repository_nwo"]'
          ? ({ getAttribute: () => nwo } as unknown as Element)
          : null,
    }) as unknown as Document;
  expect(
    pageContext("https://github.com/owner/repo", page([], "Owner/Repo")),
  ).toEqual({ repository: { owner: "owner", name: "repo" }, ref: "" });
  for (const nwo of [undefined, "other/repo", "owner/repo-fork"])
    expect(
      pageContext("https://github.com/owner/repo", page([], nwo)),
    ).toBeUndefined();
  expect(
    pageContext("https://github.com/orgs/people", page([], "owner/repo")),
  ).toBeUndefined();
  expect(
    pageContext(
      "https://github.com/owner/repo",
      page([
        {
          parentElement: row,
          getAttribute: () => "/owner/repo/forks",
        } as unknown as Element,
      ]),
    ),
  ).toEqual({
    repository: { owner: "owner", name: "repo" },
    ref: "",
    anchor: row,
    hydrating,
  });
});

test("lets only the page ask to open the toolbar popup", () => {
  const request = {
    protocolVersion: 1,
    type: "popup.open",
    requestId,
    navigationId,
  };
  expect(validPublicRequest(request)).toBe(true);
  expect(
    validPublicRequest({
      ...request,
      repository: { owner: "owner", name: "repo" },
    }),
  ).toBe(false);
  expect(validPopupPublicRequest({ ...request, tabId: 7 })).toBe(false);
  const reply = {
    protocolVersion: 1,
    type: "popup.opened",
    requestId,
    navigationId,
    opened: true,
  };
  expect(validPublicReply(reply, requestId, navigationId)).toBe(true);
  expect(
    validPublicReply({ ...reply, opened: "yes" }, requestId, navigationId),
  ).toBe(false);
  expect(
    validPublicReply({ ...reply, extra: true }, requestId, navigationId),
  ).toBe(false);
});

test("lets only the page ask to open the GitHub settings", () => {
  const request = {
    protocolVersion: 1,
    type: "settings.open",
    requestId,
    navigationId,
  };
  expect(validPublicRequest(request)).toBe(true);
  expect(validPublicRequest({ ...request, section: "github" })).toBe(false);
  expect(validPopupPublicRequest({ ...request, tabId: 7 })).toBe(false);
  expect(
    validPublicReply(
      { ...request, type: "settings.opened", opened: true },
      requestId,
      navigationId,
    ),
  ).toBe(true);
});

test("lets only the page ask which About items to show", () => {
  const request = {
    protocolVersion: 1,
    type: "display.get",
    requestId,
    navigationId,
  };
  expect(validPublicRequest(request)).toBe(true);
  expect(
    validPublicRequest({
      ...request,
      repository: { owner: "owner", name: "repo" },
    }),
  ).toBe(false);
  expect(validPopupPublicRequest({ ...request, tabId: 7 })).toBe(false);
  const reply = {
    ...request,
    type: "display",
    items: ["files", "lines"],
    formats: { counts: "abbreviated", sizes: "binary" },
    visibility: "all",
  };
  expect(validPublicReply(reply, requestId, navigationId)).toBe(true);
  for (const visibility of ["all", "public", "none"])
    expect(
      validPublicReply({ ...reply, visibility }, requestId, navigationId),
    ).toBe(true);
  for (const visibility of [undefined, "private", true])
    expect(
      validPublicReply({ ...reply, visibility }, requestId, navigationId),
    ).toBe(false);
  for (const items of [[], ["lines", "lines"], ["lines", "stars"], "lines"])
    expect(validPublicReply({ ...reply, items }, requestId, navigationId)).toBe(
      false,
    );
  expect(
    validPublicReply({ ...reply, extra: true }, requestId, navigationId),
  ).toBe(false);
  expect(
    validPublicReply(
      { ...reply, formats: { counts: "full", sizes: "decimal" } },
      requestId,
      navigationId,
    ),
  ).toBe(true);
  for (const formats of [
    undefined,
    null,
    [],
    "full",
    { counts: "full" },
    { counts: "compact", sizes: "binary" },
    { counts: "full", sizes: "MB" },
    { counts: "full", sizes: "decimal", token: "forbidden" },
  ])
    expect(
      validPublicReply({ ...reply, formats }, requestId, navigationId),
    ).toBe(false);
});

test("validates popup requests and compact page summary updates", () => {
  const popupRequest = {
    protocolVersion: 1,
    type: "repository.lookup",
    requestId,
    navigationId,
    repository: { owner: "owner", name: "repo" },
    tabId: 7,
  };
  expect(validPopupPublicRequest(popupRequest)).toBe(true);
  expect(validPopupPublicRequest({ ...popupRequest, tabId: -1 })).toBe(false);
  expect(validPopupPublicRequest({ ...popupRequest, token: "secret" })).toBe(
    false,
  );
  expect(validPopupPublicRequest({ ...popupRequest, other: true })).toBe(false);
  const reanalyze = {
    ...popupRequest,
    type: "analysis.request",
    reanalyze: true,
  };
  expect(validPopupPublicRequest(reanalyze)).toBe(true);
  expect(validPopupPublicRequest({ ...reanalyze, reanalyze: false })).toBe(
    false,
  );
  expect(
    validPopupPublicRequest({ ...reanalyze, type: "repository.lookup" }),
  ).toBe(false);
  const pageReanalyze: Partial<typeof reanalyze> = { ...reanalyze };
  delete pageReanalyze.tabId;
  expect(validPublicRequest(pageReanalyze)).toBe(false);
  const update = {
    protocolVersion: 1,
    type: "summary.update",
    repository: { owner: "owner", name: "repo" },
    ref: "",
    defaultBranch: "main",
    totalCodeLines: 125,
    uncountedFiles: 0,
    totalFiles: 3,
    totalBytes: 2048,
    customIgnore: false,
  };
  expect(validSummaryUpdate(update)).toBe(true);
  expect(validSummaryUpdate({ ...update, customIgnore: true })).toBe(true);
  expect(validSummaryUpdate({ ...update, customIgnore: "yes" })).toBe(false);
  const withoutFlag: Partial<typeof update> = { ...update };
  delete withoutFlag.customIgnore;
  expect(validSummaryUpdate(withoutFlag)).toBe(false);
  expect(validSummaryUpdate({ ...update, totalCodeLines: -1 })).toBe(false);
  expect(validSummaryUpdate({ ...update, totalCodeLines: "125" })).toBe(false);
  expect(validSummaryUpdate({ ...update, uncountedFiles: 2 })).toBe(true);
  expect(validSummaryUpdate({ ...update, uncountedFiles: -1 })).toBe(false);
  expect(validSummaryUpdate({ ...update, totalFiles: -1 })).toBe(false);
  expect(validSummaryUpdate({ ...update, totalBytes: 1.5 })).toBe(false);
  const withoutBytes: Partial<typeof update> = { ...update };
  delete withoutBytes.totalBytes;
  expect(validSummaryUpdate(withoutBytes)).toBe(false);
  expect(validSummaryUpdate({ ...update, token: "secret" })).toBe(false);
  expect(validSummaryUpdate({ ...update, ref: "feature/x" })).toBe(true);
  for (const ref of ["a//b", "a\u0000", undefined, 1])
    expect(validSummaryUpdate({ ...update, ref })).toBe(false);
  expect(validSummaryUpdate({ ...update, defaultBranch: "" })).toBe(false);
});

test("requires closed messages and repository identity", () => {
  const valid = {
    protocolVersion: 1,
    type: "analysis.request",
    requestId,
    navigationId,
    repository: { owner: "owner", name: "repo" },
  };
  expect(validPublicRequest(valid)).toBe(true);
  expect(validPublicRequest({ ...valid, token: "secret" })).toBe(false);
  expect(
    validPublicRequest({
      ...valid,
      repository: { owner: "other", name: "../repo" },
    }),
  ).toBe(false);
  expect(validPublicRequest({ ...valid, requestId: "guessable" })).toBe(false);
  expect(
    validPublicRequest({
      ...valid,
      type: "analysis.cancel",
      targetRequestId: requestId,
    }),
  ).toBe(false);
  expect(
    validPublicRequest({
      protocolVersion: 1,
      type: "analysis.cancel",
      requestId,
      navigationId,
      targetRequestId: requestId,
    }),
  ).toBe(true);
});

test("validates envelope, correlation, and safe errors", () => {
  expect(validEnvelope(envelope)).toBe(true);
  expect(validEnvelope({ ...envelope, repositoryId: "0042" })).toBe(false);
  expect(validEnvelope({ ...envelope, resolvedAt: Infinity })).toBe(false);
  expect(validEnvelope({ ...envelope, sizeKb: null })).toBe(true);
  expect(validEnvelope({ ...envelope, ref: "feature/x" })).toBe(true);
  for (const ref of ["main", "", "a//b", "x".repeat(256), null])
    expect(validEnvelope({ ...envelope, ref })).toBe(false);
  expect(validEnvelope({ ...envelope, sizeKb: 0 })).toBe(true);
  expect(validEnvelope({ ...envelope, sizeKb: -1 })).toBe(false);
  expect(validEnvelope({ ...envelope, sizeKb: 1.5 })).toBe(false);
  expect(validEnvelope({ ...envelope, sizeKb: "2048" })).toBe(false);
  const withoutSize: Partial<typeof envelope> = { ...envelope };
  delete withoutSize.sizeKb;
  expect(validEnvelope(withoutSize)).toBe(false);
  const reply = {
    protocolVersion: 1,
    type: "repository.cache_miss",
    requestId,
    navigationId,
    resolution: envelope,
  };
  expect(validPublicReply(reply, requestId, navigationId)).toBe(true);
  expect(
    validPublicReply({ ...reply, rulesChanged: true }, requestId, navigationId),
  ).toBe(true);
  expect(
    validPublicReply(
      { ...reply, rulesChanged: false },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  expect(
    validPublicReply({ ...reply, autoCount: true }, requestId, navigationId),
  ).toBe(true);
  expect(
    validPublicReply({ ...reply, autoCount: false }, requestId, navigationId),
  ).toBe(false);
  const notCached = {
    protocolVersion: 1,
    type: "repository.not_cached",
    requestId,
    navigationId,
  };
  expect(validPublicReply(notCached, requestId, navigationId)).toBe(true);
  expect(
    validPublicReply(
      { ...notCached, resolution: envelope },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  expect(validPublicReply(reply, requestId, crypto.randomUUID())).toBe(false);
  expect(
    validPublicReply(
      { ...reply, resolution: { ...envelope, visibility: "private" } },
      requestId,
      navigationId,
    ),
  ).toBe(true);
  expect(
    validPublicReply(
      { ...reply, resolution: { ...envelope, visibility: "internal" } },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  expect(
    validPublicReply(
      { ...reply, archiveUrl: "secret" },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  const result = {
    schemaVersion: 2,
    repository: { id: "42" },
    revision: { commitSha: sha },
    engine: {
      name: "tokei",
      version: "15.0.0",
      wrapperVersion: "5",
      rulesProfile: "source-v1",
      rulesVersion: "2",
      rulesHash: "b".repeat(64),
      coveragePolicyVersion: "2",
    },
    totals: { files: 0, lines: 0, code: 0, comments: 0, blanks: 0 },
    languages: [],
    otherFiles: { files: 0, lines: 0, extensions: [], moreExtensions: 0 },
    mediaFiles: [],
    coverage: {
      regularFiles: 0,
      countedFiles: 0,
      analyzedBytes: 0,
      totalBytes: 0,
      skippedFiles: 0,
      skippedByReason: {
        excluded_by_rule: 0,
        unsupported_language: 0,
        binary_content: 0,
        media_file: 0,
        oversized_source: 0,
        unsupported_notebook: 0,
      },
      complete: true,
      incompleteReasons: [],
    },
  };
  const completed = {
    protocolVersion: 1,
    type: "analysis.completed",
    requestId,
    navigationId,
    resolution: envelope,
    result,
    fromCache: false,
  };
  expect(validPublicReply(completed, requestId, navigationId)).toBe(true);
  expect(
    validPublicReply(
      { ...completed, type: "repository.cache_hit", fromCache: undefined },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  const hit = {
    protocolVersion: 1,
    type: "repository.cache_hit",
    requestId,
    navigationId,
    resolution: envelope,
    result,
  };
  expect(validPublicReply(hit, requestId, navigationId)).toBe(true);
  expect(
    validPublicReply(
      {
        ...hit,
        result: {
          ...result,
          coverage: {
            ...result.coverage,
            regularFiles: 1,
            totalBytes: 9_000_000,
            skippedFiles: 1,
            skippedByReason: {
              ...result.coverage.skippedByReason,
              oversized_source: 1,
            },
            complete: false,
            incompleteReasons: ["oversized_source"],
          },
        },
      },
      requestId,
      navigationId,
    ),
  ).toBe(true);
  expect(
    validPublicReply(
      {
        ...hit,
        result: {
          ...result,
          coverage: {
            ...result.coverage,
            complete: false,
            incompleteReasons: ["counter_inaccurate"],
          },
        },
      },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  expect(
    validPublicReply(
      { ...completed, fromCache: true },
      requestId,
      navigationId,
    ),
  ).toBe(true);
  expect(
    validPublicReply(
      { ...completed, fromCache: "yes" },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  expect(
    validPublicReply(
      {
        ...completed,
        result: { ...result, revision: { commitSha: "c".repeat(40) } },
      },
      requestId,
      navigationId,
    ),
  ).toBe(false);
  expect(publicFailure("nonsense").code).toBe("internal_error");
  expect(
    publicFailure("rate_limited", Date.now() + 1000).retryAt,
  ).toBeDefined();
  expect(publicFailure("rate_limited", Infinity).retryAt).toBeUndefined();
});

test("failures carry the job's limit in bytes only when it is a plausible limit", () => {
  const requestId = crypto.randomUUID();
  const navigationId = crypto.randomUUID();
  const failure = (extra: Record<string, unknown>) =>
    validPublicReply(
      {
        protocolVersion: 1,
        requestId,
        navigationId,
        type: "analysis.failed",
        code: "compressed_limit_exceeded",
        limit: "compressed",
        ...extra,
      },
      requestId,
      navigationId,
    );
  expect(failure({ limitBytes: 512 * 1024 ** 2 })).toBe(true);
  expect(failure({})).toBe(true);
  for (const limitBytes of [0, -1, 1.5, "512", 32 * 1024 ** 3 + 1])
    expect(failure({ limitBytes })).toBe(false);
  expect(
    publicFailure("compressed_limit_exceeded", undefined, "compressed", 1024),
  ).toEqual({
    code: "compressed_limit_exceeded",
    limit: "compressed",
    limitBytes: 1024,
  });
  expect(
    publicFailure("compressed_limit_exceeded", undefined, "compressed", 0),
  ).not.toHaveProperty("limitBytes");
});

test("download progress is accepted up to the largest download limit", () => {
  const requestId = crypto.randomUUID();
  const navigationId = crypto.randomUUID();
  const progress = (processedBytes: number) =>
    validPublicReply(
      {
        protocolVersion: 1,
        requestId,
        navigationId,
        type: "analysis.progress",
        phase: "downloading",
        processedBytes,
      },
      requestId,
      navigationId,
    );
  expect(progress(300 * 1024 ** 2)).toBe(true);
  expect(progress(4096 * 1024 ** 2)).toBe(true);
  expect(progress(4096 * 1024 ** 2 + 1)).toBe(false);
});

test("repository identity comparisons preserve casing without matching renamed or missing targets", () => {
  const repository = { owner: "Culverin", name: "Sample" };
  expect(
    sameRepository({ owner: "culverin", name: "sample" }, repository),
  ).toBe(true);
  expect(sameRepository({ owner: "other", name: "sample" }, repository)).toBe(
    false,
  );
  expect(
    sameRepository({ owner: "culverin", name: "renamed" }, repository),
  ).toBe(false);
  expect(sameRepository(undefined, repository)).toBe(false);
  expect(sameRepository(repository, undefined)).toBe(false);
});

test("start times and durations are optional and bounded", async () => {
  const requestId = crypto.randomUUID();
  const navigationId = crypto.randomUUID();
  const valid = (value: Record<string, unknown>) =>
    validPublicReply(
      { protocolVersion: 1, requestId, navigationId, ...value },
      requestId,
      navigationId,
    );
  const startedAt = Date.now() - 60_000;
  expect(
    valid({ type: "analysis.progress", phase: "counting", startedAt }),
  ).toBe(true);
  expect(valid({ type: "analysis.progress", phase: "queued", startedAt })).toBe(
    false,
  );
  expect(
    valid({
      type: "analysis.progress",
      phase: "counting",
      startedAt: Date.now() + 3_600_000,
    }),
  ).toBe(false);
  expect(valid({ type: "analysis.status", state: "running", startedAt })).toBe(
    true,
  );
  expect(valid({ type: "analysis.status", state: "queued", startedAt })).toBe(
    false,
  );
  const completed = await completedResult();
  expect(valid({ ...completed, durationMs: 124_000 })).toBe(true);
  expect(valid({ ...completed, durationMs: -1 })).toBe(false);
  expect(valid({ ...completed, durationMs: 1.5 })).toBe(false);
  expect(
    valid({
      type: "repository.cache_hit",
      result: completed.result,
      resolution: completed.resolution,
      durationMs: 0,
    }),
  ).toBe(true);
});

test("wait times travel only in pairs that fit within the duration", async () => {
  const requestId = crypto.randomUUID();
  const navigationId = crypto.randomUUID();
  const valid = (value: Record<string, unknown>) =>
    validPublicReply(
      { protocolVersion: 1, requestId, navigationId, ...value },
      requestId,
      navigationId,
    );
  const completed = await completedResult();
  const timed = {
    ...completed,
    durationMs: 10_000,
    githubWaitMs: 6_000,
    counterWaitMs: 3_000,
  };
  expect(valid(timed)).toBe(true);
  expect(
    valid({
      type: "repository.cache_hit",
      result: completed.result,
      resolution: completed.resolution,
      durationMs: 10_000,
      githubWaitMs: 6_000,
      counterWaitMs: 4_000,
    }),
  ).toBe(true);
  expect(valid({ ...timed, githubWaitMs: 8_000 })).toBe(false);
  expect(valid({ ...timed, counterWaitMs: undefined })).toBe(false);
  expect(valid({ ...timed, githubWaitMs: -1 })).toBe(false);
  expect(valid({ ...timed, durationMs: undefined })).toBe(false);
});

test("progress file counts are optional whole numbers within the file limit", () => {
  const requestId = crypto.randomUUID();
  const navigationId = crypto.randomUUID();
  const valid = (processedFiles: unknown) =>
    validPublicReply(
      {
        protocolVersion: 1,
        requestId,
        navigationId,
        type: "analysis.progress",
        phase: "counting",
        processedBytes: 1_048_576,
        processedFiles,
      },
      requestId,
      navigationId,
    );
  expect(valid(12_480)).toBe(true);
  expect(valid(0)).toBe(true);
  expect(valid(1_000_000)).toBe(true);
  expect(valid(1_000_001)).toBe(false);
  expect(valid(-1)).toBe(false);
  expect(valid(1.5)).toBe(false);
  expect(valid("12480")).toBe(false);
});
