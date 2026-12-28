/**
 * The incoming-change marks and the comment switch on the host side (requirements REVIEW-155,
 * REVIEW-195, REVIEW-197, REVIEW-198, REVIEW-199, and the side-by-side choice and its unavailable
 * answer, REVIEW-006, REVIEW-008, REVIEW-236): the controllers run against stub ports and a
 * stub preview, the clock is the `node:test` mock clock.
 */

import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { PREVIEW_CONFIGURATION_SECTION } from "../../src/core/configuration/previewConfiguration";
import { HostEvents } from "../../src/session/hostEvents";
import { createIncomingState, IncomingChangesController } from "../../src/session/features/incomingChanges";
import { ViewStateController } from "../../src/session/features/viewState";
import { fixture as readyRun } from "./blockFixture";

interface Fixture {
  readonly posted: Array<Record<string, unknown>>;
  readonly preview: any;
  readonly manager: any;
  readonly controller: IncomingChangesController;
  readonly watchers: Array<() => void>;
  readonly state: { head: string | undefined; diff: boolean; trusted: boolean; settings: Record<string, unknown> };
  headReads(): number;
}

const SOURCE = "one\nTWO\nthree\nFOUR\n";
const HEAD = "one\ntwo\nthree\nfour\n";

/** A preview of a tracked file whose shown text is `SOURCE` and whose text at HEAD is `HEAD`. */
function fixture(t: TestContext, uri = "file:///w/a.md"): Fixture {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const posted: Array<Record<string, unknown>> = [];
  const watchers: Array<() => void> = [];
  const state = { head: HEAD as string | undefined, diff: true, trusted: true, settings: {} as Record<string, unknown> };
  let reads = 0;
  const host = {
    workspace: { get trusted() { return state.trusted; } },
    documents: { idOf: (path: string) => `file://${path}` },
    editors: { active: () => undefined },
    settings: { section: () => ({ get: (key: string, fallback: unknown) => (key in state.settings ? state.settings[key] : fallback) }) },
    vcs: {
      headText: async () => {
        reads += 1;
        return state.head === undefined ? undefined : { commit: "c1", text: state.head };
      },
      watchHead: (_id: string, listener: () => void) => {
        watchers.push(listener);
        return { dispose: () => undefined };
      },
    },
  };
  const manager: any = { host, sharedRenders: { invalidate: () => undefined }, choices: { viewPreferences: { get incomingChanges() { return state.diff; } } } };
  const preview: any = {
    disposed: false,
    panel: {},
    documentUri: uri,
    stage: {
      activeDocumentPath: "/w/a.md",
      activeDocumentIdentity: uri,
      activeDocumentRevision: 7,
      requestId: 3,
      sourceText: SOURCE,
    },
    configuration: { showIncomingChanges: true, showComments: true, hiddenComments: [] },
    incoming: createIncomingState(),
    probe: { incomingPosts: 0, baselinePosts: 0 },
    queue: { getState: () => ({ lastGood: undefined }) },
    postToPage: (message: Record<string, unknown>) => {
      posted.push(message);
      return Promise.resolve();
    },
  };
  const controller = new IncomingChangesController(manager);
  manager.incoming = controller;
  manager.view = new ViewStateController(manager);
  manager.comments = { schedule: () => undefined };
  manager.events = new HostEvents(manager);
  manager.sessions = () => new Set([preview]);
  manager.refreshTrust = () => undefined;
  t.after(() => controller.clear(preview));
  return { posted, preview, manager, controller, watchers, state, headReads: () => reads };
}

/** Lets the promise chains of a post run (real `setImmediate`, the mock clock only has timeouts). */
async function flush(): Promise<void> {
  for (let index = 0; index < 5; index += 1) await new Promise<void>((resolve) => setImmediate(resolve));
}

const incoming = (f: Fixture) => f.posted.filter((message) => message.type === "previewIncomingChanges");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S1
test("a tracked file posts the 1-based ranges of the shown lines that differ from HEAD", async (t) => {
  const f = fixture(t);
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 1);
  assert.deepEqual(incoming(f)[0], {
    type: "previewIncomingChanges",
    enabled: true,
    ranges: [{ start: 2, end: 2 }, { start: 4, end: 4 }],
    removed: [],
    documentId: "file:///w/a.md",
    revision: 7,
    requestId: 3,
  });

  // An unsaved edit is part of the shown text: its line is in the ranges.
  f.preview.stage.sourceText = "one\nTWO\nTHREE\nFOUR\n";
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual((incoming(f)[1]!.ranges), [{ start: 2, end: 4 }]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S2
test("a render schedules the marks after 300 ms and a second render replaces the pending one", async (t) => {
  const f = fixture(t);
  f.controller.schedule(f.preview);
  t.mock.timers.tick(299);
  await flush();
  assert.equal(f.headReads(), 0, "nothing at 299 ms");
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 1, "the marks are posted at 300 ms");

  // Two renders within 300 ms: the first timer is cleared and only one post follows.
  f.controller.schedule(f.preview);
  t.mock.timers.tick(200);
  f.controller.schedule(f.preview);
  t.mock.timers.tick(299);
  await flush();
  assert.equal(incoming(f).length, 1, "the first timer was replaced: nothing at 200 + 299 ms");
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 2, "one post for the two renders");
  t.mock.timers.tick(1_000);
  await flush();
  assert.equal(incoming(f).length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S2
test("a new HEAD commit, trust and a settings change post the marks again without delay", async (t) => {
  const f = fixture(t);
  f.controller.schedule(f.preview);
  t.mock.timers.tick(300);
  await flush();
  assert.equal(incoming(f).length, 1);
  assert.equal(f.watchers.length, 1, "the HEAD of the repository is watched once marks were read");

  // The HEAD commit changes.
  f.watchers[0]!();
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 2, "posted at once, not after 300 ms");

  // Trust is granted.
  f.manager.events.onTrustGranted();
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 3);

  // The preview settings change.
  f.manager.events.onSettingsChanged({ affects: (section: string) => section === PREVIEW_CONFIGURATION_SECTION });
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 4);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S4
test("nothing is posted for a page without marks and an unchanged enabled value, marks are taken back", async (t) => {
  const f = fixture(t);
  // A file Git does not know: no ranges, no marks showing, "enabled" equal to the one posted.
  f.state.head = undefined;
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(f.headReads(), 1, "the refresh ran");
  assert.deepEqual(f.posted, [], "and posted nothing");
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.posted, []);

  // Marks showing, then a document that equals HEAD: an empty list is posted, once.
  f.state.head = HEAD;
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 1);
  f.preview.stage.sourceText = HEAD;
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 2);
  assert.deepEqual(incoming(f)[1]!.ranges, []);
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 2, "nothing more once the marks are gone");

  // Marks showing, then the Diff choice turned off: an empty list again.
  f.preview.stage.sourceText = SOURCE;
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 3);
  f.state.diff = false;
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(incoming(f).length, 4);
  assert.deepEqual(incoming(f)[3]!.ranges, []);

  // Marks showing, then a file Git no longer knows, then an untrusted workspace: cleared each time.
  const post = async () => {
    f.controller.schedule(f.preview, 0);
    t.mock.timers.tick(1);
    await flush();
  };
  f.state.diff = true;
  for (const lose of [() => { f.state.head = undefined; }, () => { f.state.trusted = false; }]) {
    f.state.head = HEAD;
    f.state.trusted = true;
    await post();
    assert.notDeepEqual(incoming(f).at(-1)!.ranges, []);
    lose();
    await post();
    assert.deepEqual(incoming(f).at(-1)!.ranges, []);
    const count = incoming(f).length;
    await post();
    assert.equal(incoming(f).length, count, "nothing more once the marks are gone");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S3
test("another scheme, an untrusted workspace or the choice off with no mark showing posts nothing", async (t) => {
  const cases: Array<[string, (f: Fixture) => void]> = [
    ["untitled:a", () => undefined],
    ["file:///w/a.md", (f) => { f.state.trusted = false; }],
    ["file:///w/a.md", (f) => { f.state.diff = false; }],
  ];
  for (const [uri, arrange] of cases) {
    t.mock.timers.reset();
    const f = fixture(t, uri);
    arrange(f);
    f.controller.schedule(f.preview, 0);
    t.mock.timers.tick(1);
    await flush();
    assert.deepEqual(f.posted, [], uri);
    assert.equal(f.headReads(), 0, uri);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-035#S5
test("with preview.showIncomingChanges off the page is told the marks are off, with no range", async (t) => {
  const f = fixture(t);
  f.preview.configuration.showIncomingChanges = false;
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(incoming(f).map((message) => [message.enabled, message.ranges]), [[false, []]]);
  assert.equal(f.headReads(), 0, "nothing is read from Git");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S2
test("a page that has just loaded gets the incoming-change marks at once", async () => {
  const run = readyRun();
  Object.assign(run.manager.host, { logger: { error: () => undefined, warn: () => undefined, info: () => undefined } });
  Object.assign(run.manager.scroll, { markEditorSelectionInPreview: () => undefined, postPageLiveState: () => undefined });
  const delays: unknown[] = [];
  run.manager.incoming.schedule = (_preview: unknown, delay?: number) => { delays.push(delay); };
  await run.send("previewReady", { blockEditOpen: false });
  assert.deepEqual(delays, [0]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S4
test("the value of preview.showComments is posted to the page when the settings change, without a render", async (t) => {
  const f = fixture(t);
  f.manager.view.postShowComments(f.preview);
  assert.deepEqual(f.posted, [{
    type: "previewShowComments",
    showComments: true,
    documentId: "file:///w/a.md",
    revision: 7,
    requestId: 3,
  }]);

  // The setting turns false: the preview settings are read again and the page gets the new value.
  f.state.settings = { showComments: false };
  f.manager.events.onSettingsChanged({ affects: (section: string) => section === PREVIEW_CONFIGURATION_SECTION });
  const shown = f.posted.filter((message) => message.type === "previewShowComments");
  assert.equal(shown.length, 2);
  assert.equal(shown[1]!.showComments, false);
  assert.equal(f.posted.some((message) => message.type === "previewContentPatch"), false, "no render was asked for");
  f.controller.clear(f.preview);
});

/** A fixture whose controller renders the baseline with a stub that counts its calls. */
function sideBySideFixture(t: TestContext, html: string | null = "<p data-line=\"2\">two</p>") {
  const f = fixture(t);
  const renders: string[] = [];
  const stages: unknown[] = [];
  const controller = new IncomingChangesController(f.manager, async (_manager, _preview, stage, text) => {
    renders.push(text);
    stages.push(stage);
    return html ?? undefined;
  });
  f.manager.incoming = controller;
  t.after(() => controller.clear(f.preview));
  const baselines = () => f.posted.filter((message) => message.type === "previewBaselineDiff");
  const run = async (): Promise<void> => {
    controller.schedule(f.preview, 0);
    t.mock.timers.tick(1);
    await flush();
  };
  return { ...f, controller, renders, stages, baselines, run };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S1
test("CR147: with the side-by-side diff on, the page gets the HEAD rendering and the hunks, rendered once per HEAD text", async (t) => {
  const f = sideBySideFixture(t);
  await f.run();
  assert.deepEqual(f.baselines(), [], "nothing while the diff is off");
  assert.deepEqual(f.renders, []);

  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.baselines(), [{
    type: "previewBaselineDiff",
    html: "<p data-line=\"2\">two</p>",
    hunks: [{ baseStart: 2, baseEnd: 2, start: 2, end: 2 }, { baseStart: 4, baseEnd: 4, start: 4, end: 4 }],
    available: true,
    documentId: "file:///w/a.md",
    revision: 7,
    requestId: 3,
  }]);
  assert.deepEqual(f.renders, [HEAD]);

  // The shown text changes: new hunks, the same HEAD text is not rendered again.
  f.preview.stage.sourceText = "one\nTWO\nthree\nfour\n";
  await f.run();
  assert.equal(f.baselines().length, 2);
  assert.deepEqual((f.baselines()[1] as any).hunks, [{ baseStart: 2, baseEnd: 2, start: 2, end: 2 }]);
  assert.equal(f.renders.length, 1);

  // Another commit: rendered again.
  f.state.head = "one\ntwo\nthree\nfour\nfive\n";
  await f.run();
  assert.equal(f.renders.length, 2);

  // Off: nothing more is posted or rendered.
  f.controller.setSideBySide(f.preview, false);
  await f.run();
  assert.equal(f.baselines().length, 3);
  assert.equal(f.renders.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S16
test("CR-720 C9: another list of hidden comments renders the same HEAD text again", async (t) => {
  const f = sideBySideFixture(t);
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.renders, [HEAD]);

  // The preview rendered again with another list: the baseline follows it, and keeps it.
  f.preview.stage.hiddenComments = ["markspec:"];
  await f.run();
  await f.run();
  assert.deepEqual(f.renders, [HEAD, HEAD]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S2
test("CR147: the baseline does not depend on the Diff button and is empty for an untracked file", async (t) => {
  const f = sideBySideFixture(t);
  f.state.diff = false;
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(f.baselines().length, 1, "the baseline does not depend on the Diff button");
  assert.deepEqual(incoming(f).map((message) => message.ranges), [], "and no ranges are posted");

  // A file Git does not know: an empty baseline, no render.
  f.state.head = undefined;
  await f.run();
  assert.deepEqual([(f.baselines()[1] as any).html, (f.baselines()[1] as any).hunks, (f.baselines()[1] as any).available], ["", [], false]);

});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S2
test("CR147: a HEAD text that cannot be rendered is posted empty, so the page keeps the green bars", async (t) => {
  const broken = sideBySideFixture(t, null);
  broken.controller.setSideBySide(broken.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual([(broken.baselines()[0] as any).html, (broken.baselines()[0] as any).hunks], ["", []]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S2
test("CR147: with preview.showIncomingChanges off nothing is read or posted", async (t) => {
  const off = sideBySideFixture(t);
  off.preview.configuration.showIncomingChanges = false;
  off.controller.setSideBySide(off.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(off.baselines().length, 0);
  assert.equal(off.headReads(), 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S3
test("CR147: the page message switches the diff on the session", async (t) => {
  const f = sideBySideFixture(t);
  const handlers = new Map<string, (message: any, preview: any) => void>();
  f.manager.view.register({ on: (type: string, handler: (message: any, preview: any) => void) => handlers.set(type, handler) } as never);
  handlers.get("previewSideBySideChanged")!({ on: true }, f.preview);
  assert.equal(f.preview.incoming.sideBySide, true);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(f.baselines().length, 1);
  handlers.get("previewSideBySideChanged")!({ on: false }, f.preview);
  assert.equal(f.preview.incoming.sideBySide, false);
  assert.equal(f.preview.incoming.baseline, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-041#S1
test("CR463: lines removed since HEAD with nothing in their place are posted as removed hunks with their lines at HEAD", async (t) => {
  const f = fixture(t);
  f.preview.stage.sourceText = "one\nfour\n";
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(incoming(f)[0]!.ranges, []);
  assert.deepEqual(incoming(f)[0]!.removed, [{ baseStart: 2, baseEnd: 3, start: 2, end: 1 }]);
  // The removal alone is a mark showing: it is taken back (an empty list) when the text equals HEAD again.
  f.preview.stage.sourceText = HEAD;
  f.controller.schedule(f.preview, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(incoming(f)[1]!.removed, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-042#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-042#S2
test("CR463: a click asks for the HEAD rendering once, without the Side-by-side button", async (t) => {
  const f = sideBySideFixture(t);
  await f.run();
  assert.deepEqual(f.baselines(), [], "nothing is rendered until a click asks");
  f.controller.requestBaseline(f.preview);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(f.baselines().length, 1);
  assert.deepEqual(f.renders, [HEAD]);
  // One request, one answer: the next refresh posts no baseline again.
  await f.run();
  assert.equal(f.baselines().length, 1);
});

/** A second session of the same panel: what a switch to another root creates (a fresh state, same panel). */
function sessionOfSamePanel(f: Fixture, path: string, uri: string): any {
  const next: any = {
    ...f.preview,
    documentUri: uri,
    incoming: createIncomingState(),
    stage: { ...f.preview.stage, activeDocumentPath: path, activeDocumentIdentity: uri, activeDocumentRevision: 1 },
  };
  f.manager.sessions = () => new Set([next]);
  return next;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-006#S3
test("CR579: the side-by-side choice belongs to the panel and a new session of it starts with it", async (t) => {
  const f = sideBySideFixture(t);
  assert.equal(f.controller.sideBySideChoice(f.preview), false, "a new panel starts off");
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();

  // The panel switches to another root: a new session starts on, and posts the baseline without a click.
  const next = sessionOfSamePanel(f, "/w/b.md", "file:///w/b.md");
  assert.equal(f.controller.sideBySideChoice(next), true);
  t.after(() => f.controller.clear(next));
  f.controller.schedule(next, 0);
  t.mock.timers.tick(1);
  await flush();
  const last = f.baselines()[f.baselines().length - 1] as any;
  assert.equal(last.documentId, "file:///w/b.md");
  assert.equal(last.available, true);

  // Turning it off on the new session is the panel's choice too: the next session starts off.
  f.controller.setSideBySide(next, false);
  const third = sessionOfSamePanel(f, "/w/c.md", "file:///w/c.md");
  assert.equal(f.controller.sideBySideChoice(third), false);

  // Another panel is not affected.
  const other: any = { ...f.preview, panel: {}, incoming: createIncomingState() };
  assert.equal(f.controller.sideBySideChoice(other), false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S5
test("CR579: the HEAD rendering is kept per document: two documents with one HEAD text each get their own", async (t) => {
  const f = sideBySideFixture(t);
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(f.renders.length, 1);

  // The same document again: not rendered again.
  await f.run();
  assert.equal(f.renders.length, 1);

  // Another document, same HEAD text: rendered for itself, and posted with its own identity.
  const next = sessionOfSamePanel(f, "/w/b.md", "file:///w/b.md");
  t.after(() => f.controller.clear(next));
  next.incoming = f.preview.incoming;
  next.stage.requestId = 9;
  f.controller.schedule(next, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(f.renders.length, 2, "the rendering of a.md is not reused for b.md");
  const last = f.baselines()[f.baselines().length - 1] as any;
  assert.deepEqual([last.documentId, last.requestId, last.available], ["file:///w/b.md", 9, true]);
});

const answer = (message: any) => [message.available, message.html, message.hunks];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S2
test("CR579: with the mode on, a file Git does not know posts available false", async (t) => {
  const f = sideBySideFixture(t);
  f.state.head = undefined;
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.baselines().map(answer), [[false, "", []]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S2
test("CR579: with the mode on, a HEAD text that cannot be rendered posts available false", async (t) => {
  const f = sideBySideFixture(t, null);
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.baselines().map(answer), [[false, "", []]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S1
test("CR579: a document that equals HEAD has a comparison with no hunk: available true", async (t) => {
  const f = sideBySideFixture(t);
  f.preview.stage.sourceText = HEAD;
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.baselines().map(answer), [[true, "", []]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S6
test("CR579: an untrusted workspace posts available false and reads nothing from Git", async (t) => {
  const f = sideBySideFixture(t);
  f.state.trusted = false;
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.baselines().map(answer), [[false, "", []]]);
  assert.equal(f.headReads(), 0);
  assert.deepEqual(f.renders, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S6
test("CR579: a document that is not a file posts available false and reads nothing from Git", async (t) => {
  const f = sideBySideFixture(t);
  f.preview.documentUri = "untitled:Untitled-1";
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.baselines().map(answer), [[false, "", []]]);
  assert.equal(f.headReads(), 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S6
test("CR579: with the mode off no unavailable answer is posted", async (t) => {
  const f = sideBySideFixture(t);
  f.state.trusted = false;
  await f.run();
  assert.deepEqual(f.baselines(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S6
test("CR579: with preview.showIncomingChanges off no unavailable answer is posted", async (t) => {
  const f = sideBySideFixture(t);
  f.state.trusted = false;
  f.preview.configuration.showIncomingChanges = false;
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(f.baselines(), []);
});

/** Moves the session to another document (a link, Back or Next): the stage changes, the session stays. */
function navigate(f: ReturnType<typeof sideBySideFixture>, path: string, requestId: number): any {
  const stage = { ...f.preview.stage, activeDocumentPath: path, activeDocumentIdentity: `file://${path}`, requestId };
  f.preview.documentUri = stage.activeDocumentIdentity;
  f.preview.stage = stage;
  return stage;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-006#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S5
test("CR579: with the mode on, a link to another document and Back each post the baseline of that document", async (t) => {
  const f = sideBySideFixture(t);
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  const stageA = f.preview.stage;
  const lastBaseline = (): any => f.baselines()[f.baselines().length - 1];
  assert.equal(lastBaseline().documentId, "file:///w/a.md");

  // A link to b.md: the page of b.md boots on, and the host posts the baseline of b.md, rendered for b.md.
  const stageB = navigate(f, "/w/b.md", 4);
  assert.equal(f.controller.sideBySideChoice(f.preview), true, "the boot context of b.md says on");
  await f.run();
  assert.deepEqual([lastBaseline().documentId, lastBaseline().requestId, lastBaseline().available], ["file:///w/b.md", 4, true]);
  assert.deepEqual(f.stages, [stageA, stageB], "each document is rendered for its own stage");

  // Back to a.md: a.md's own baseline, rendered again for a.md (the cache holds one document).
  const stageA2 = navigate(f, "/w/a.md", 5);
  assert.equal(f.controller.sideBySideChoice(f.preview), true, "the boot context of a.md says on");
  await f.run();
  assert.deepEqual([lastBaseline().documentId, lastBaseline().requestId, lastBaseline().available], ["file:///w/a.md", 5, true]);
  assert.deepEqual(f.stages, [stageA, stageB, stageA2]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-006#S4
test("CR579: with the mode off, a link and Back leave it off and post no baseline", async (t) => {
  const f = sideBySideFixture(t);
  await f.run();
  navigate(f, "/w/b.md", 4);
  assert.equal(f.controller.sideBySideChoice(f.preview), false);
  await f.run();
  navigate(f, "/w/a.md", 5);
  assert.equal(f.controller.sideBySideChoice(f.preview), false);
  await f.run();
  assert.deepEqual(f.baselines(), []);
  assert.deepEqual(f.renders, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S5
test("CR579: a document unknown to Git says unavailable, the mode stays on and the next tracked document has its cards", async (t) => {
  const f = sideBySideFixture(t);
  f.controller.setSideBySide(f.preview, true);
  t.mock.timers.tick(1);
  await flush();
  const lastBaseline = (): any => f.baselines()[f.baselines().length - 1];
  assert.equal(lastBaseline().available, true);

  navigate(f, "/w/untracked.md", 4);
  f.state.head = undefined;
  await f.run();
  assert.deepEqual(answer(lastBaseline()), [false, "", []]);
  assert.equal(f.preview.incoming.sideBySide, true, "the mode is still on");

  navigate(f, "/w/c.md", 5);
  f.state.head = HEAD;
  await f.run();
  assert.equal(lastBaseline().documentId, "file:///w/c.md");
  assert.equal(lastBaseline().available, true);
  assert.equal(lastBaseline().hunks.length, 2);
});
