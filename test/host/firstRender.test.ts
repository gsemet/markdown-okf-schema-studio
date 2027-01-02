/**
 * Host tests of CR-742 on the first render of a preview: it skips the typing delay, its pending page
 * is written once, and it does not wait for the lock of the editor group. And of CR-768: an event
 * that does not change the document renders no second first page.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test, type TestContext } from "node:test";

// The harness first: it installs the fake `vscode` module the production imports below need.
import {
  COMMAND_ID, fake, FakeTextDocument, type FakeWebviewPanel, identityOfDocument, setRenderOverrideForTests, start, type Studio, Uri,
  workspaceRoot, writeFile,
} from "./lifeReqHarness";

const SOURCE = "# Title\n\nText.\n";
const LOCK = "workbench.action.lockEditorGroup";
const STATUS_PAGE = /data-sphinx-preview-status-page/u;

/** Replaces the render, which ends when the test lets it; returns the texts asked and the release. */
function heldRender(): { asked: string[]; release: () => void } {
  const asked: string[] = [];
  let release!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  setRenderOverrideForTests(async (source) => {
    asked.push(source);
    await released;
    return { html: "<p data-sphinx-source-line=\"1\">done</p>" };
  });
  return { asked, release };
}

/** Opens a side preview without waiting; resolves with its panel once it exists. */
async function openPanel(studio: Studio): Promise<{ panel: FakeWebviewPanel; command: Promise<unknown> }> {
  const before = fake.controls.panels.length;
  const command = studio.runCommand(COMMAND_ID);
  command.catch(() => undefined);
  await studio.until(() => fake.controls.panels.length > before, "the preview panel");
  return { panel: fake.controls.panels.at(-1)!, command };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-010#S1
test("the first render starts without the typing delay; the render of a later edit keeps it", async (t) => {
  const studio = start(t);
  const asked: string[] = [];
  setRenderOverrideForTests(async (source) => {
    asked.push(source);
    return { html: "<p data-sphinx-source-line=\"1\">done</p>" };
  });
  const document = await studio.show(writeFile(SOURCE));
  const { panel } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render, with the clock still");
  await studio.renderDone(panel);
  fake.controls.changeDocument(document, "# Edited\n");
  await studio.settle();
  assert.equal(asked.length, 1, "no render before the typing delay");
  await studio.advance(100);
  assert.equal(asked.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-008#S4
test("a first render that fails replaces the pending page with the error page", async (t) => {
  const studio = start(t);
  setRenderOverrideForTests(() => Promise.reject(new Error("first render broke")));
  await studio.show(writeFile(SOURCE));
  const { panel } = await openPanel(studio);
  await studio.until(() => panel.htmlAssignments.at(-1)!.includes("first render broke"), "the error page");
  await studio.settle();
  const pendingPages = panel.htmlAssignments.filter((html) => html.includes('<aside data-sphinx-preview-status="pending"'));
  assert.equal(pendingPages.length, 1, "the pending page is written once");
  assert.match(panel.htmlAssignments.at(-1)!, /<aside data-sphinx-preview-status="error"[\s\S]*first render broke/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-010#S2
test("a source deleted during the first render replaces the pending page with the missing-source page", async (t) => {
  const studio = start(t);
  const { asked, release } = heldRender();
  const filePath = writeFile(SOURCE);
  await studio.show(filePath);
  const { panel } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render");
  fs.rmSync(filePath);
  studio.dependencyWatcherOf(workspaceRoot).deleted.fire(Uri.file(filePath));
  await studio.settle();
  assert.match(panel.htmlAssignments.at(-1)!, /source was deleted/u);
  release();
});

/** The panels of this test are the active ones, alone in their group: their group gets locked. */
function activePanels(t: TestContext, lock: () => unknown): void {
  const window = fake.vscode.window as unknown as { createWebviewPanel: (...args: unknown[]) => { active: boolean } };
  const createPanel = window.createWebviewPanel;
  window.createWebviewPanel = (...args: unknown[]) => {
    const panel = createPanel(...args);
    panel.active = true;
    return panel;
  };
  fake.controls.commands.set(LOCK, lock);
  t.after(() => {
    window.createWebviewPanel = createPanel;
    fake.controls.commands.delete(LOCK);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S1
test("the first render does not wait for the group lock, and the group is locked when the command completes", async (t) => {
  let asked = false;
  let unlock!: () => void;
  const locked = new Promise<void>((resolve) => { unlock = resolve; });
  activePanels(t, () => { asked = true; return locked; });
  const studio = start(t);
  await studio.show(writeFile(SOURCE));
  const { panel, command } = await openPanel(studio);
  let completed = false;
  void command.then(() => { completed = true; });
  await studio.renderDone(panel);
  assert.ok(asked, "the lock was asked");
  await studio.settle();
  assert.equal(completed, false, "the command still waits for the lock");
  unlock();
  await studio.until(() => completed, "the command");
  assert.notEqual([...studio.manager.sessions()].at(-1)!.lockedColumn, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S1
test("a lock command that fails leaves the preview rendered", async (t) => {
  activePanels(t, () => Promise.reject(new Error("no lock")));
  const studio = start(t);
  await studio.show(writeFile(SOURCE));
  const { panel, command } = await openPanel(studio);
  await studio.renderDone(panel);
  await command;
  assert.doesNotMatch(panel.htmlAssignments.at(-1)!, STATUS_PAGE);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S1
test("a group lock that fails before the render ends is reported by the command, never as unhandled", async (t) => {
  const studio = start(t);
  const { asked, release } = heldRender();
  t.mock.method(studio.manager, "lockNewGroup", () => Promise.reject(new Error("lock failed")));
  await studio.show(writeFile(SOURCE));
  const { panel, command } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render");
  await studio.settle();
  release();
  await studio.renderDone(panel);
  await assert.rejects(command, /lock failed/u);
});

/**
 * Opens a preview, runs `during` while its first render builds, then lets every queued render run.
 * Returns the renders asked and the runtime context of each full page assigned.
 */
async function firstRenderWith(t: TestContext, during: (studio: Studio, filePath: string) => void) {
  const studio = start(t);
  const { asked, release } = heldRender();
  const filePath = writeFile(SOURCE);
  await studio.show(filePath);
  const { panel } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render");
  during(studio, filePath);
  release();
  await studio.renderDone(panel);
  await studio.advance(1_000); // longer than the longest wait before a queued render
  const pages = panel.htmlAssignments.filter((html) => identityOfDocument(html) !== undefined);
  return { asked, pages };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("a watcher event of the shown file during the first render assigns one page", async (t) => {
  const { asked, pages } = await firstRenderWith(t, (studio, filePath) => {
    const watcher = studio.dependencyWatcherOf(workspaceRoot);
    watcher.created.fire(Uri.file(filePath));
    watcher.changed.fire(Uri.file(filePath));
    assert.equal([...studio.manager.sessions()][0]!.probe.activePathChanges, 2, "both events reached the preview");
  });
  assert.equal(asked.length, 1, "one render");
  assert.equal(pages.length, 1, "one full page");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-027#S10
test("a color theme change during the first render assigns one page, in the new theme", async (t) => {
  const theme = (fake.vscode.window as unknown as { activeColorTheme: { kind: number } }).activeColorTheme;
  const kind = theme.kind;
  t.after(() => { theme.kind = kind; });
  const { asked, pages } = await firstRenderWith(t, (studio) => {
    theme.kind = 1;
    fake.controls.events.changeColorTheme.fire(theme);
    assert.equal([...studio.manager.sessions()][0]!.probe.themeChanges, 1, "the change reached the preview");
  });
  assert.equal(asked.length, 1, "one render");
  assert.equal(pages.length, 1, "one full page");
  assert.match(pages[0]!, /"themeKind":1[,}]/u);
});

/** Holds every show of a finished render; `release(error)` lets them run, the first one failing with it. */
function heldShow(t: TestContext, studio: Studio): { held: () => number; release: (error?: Error) => void } {
  const rendering = studio.manager.rendering as unknown as { showPreview(...args: unknown[]): Promise<void> };
  const showPreview = rendering.showPreview.bind(rendering);
  let failure: Error | undefined;
  let open!: () => void;
  const opened = new Promise<void>((resolve) => { open = resolve; });
  let held = 0;
  t.mock.method(rendering, "showPreview", async (...args: unknown[]) => {
    const first = (held += 1) === 1;
    await opened;
    if (first && failure) throw failure;
    return showPreview(...args);
  });
  return { held: () => held, release: (error) => { failure = error; open(); } };
}

/**
 * Opens a preview, holds the show of its finished first render, fires a watcher event of the file and
 * a theme change, runs `during`, then releases the show (which fails with `error` when given).
 */
async function firstShowWith(t: TestContext, error?: Error, during?: (studio: Studio) => Promise<void>) {
  const studio = start(t);
  const { asked, release } = heldRender();
  release();
  const show = heldShow(t, studio);
  const filePath = writeFile(SOURCE);
  await studio.show(filePath);
  const { panel, command } = await openPanel(studio);
  await studio.until(() => show.held() === 1, "the show of the first render");
  const probe = [...studio.manager.sessions()][0]!.probe;
  studio.dependencyWatcherOf(workspaceRoot).changed.fire(Uri.file(filePath));
  fake.controls.events.changeColorTheme.fire((fake.vscode.window as unknown as { activeColorTheme: unknown }).activeColorTheme);
  assert.deepEqual([probe.activePathChanges, probe.themeChanges, probe.htmlAssignments], [1, 1, 1],
    "both events came before the first page");
  await during?.(studio);
  show.release(error);
  await studio.renderDone(panel);
  await studio.advance(1_000);
  await command.catch(() => undefined);
  const pages = panel.htmlAssignments.map(identityOfDocument).filter((identity) => identity !== undefined);
  return { asked, pages };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-027#S10
test("events between the first render and its page assign one page", async (t) => {
  const { asked, pages } = await firstShowWith(t);
  assert.equal(asked.length, 1, "one render");
  assert.equal(pages.length, 1, "one full page");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("a first page that cannot be shown is rendered again for the events that came meanwhile", async (t) => {
  const { asked, pages } = await firstShowWith(t, new Error("no page"));
  assert.equal(asked.length, 2, "the events render again");
  assert.equal(pages.length, 1, "one full page");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("a document switch before the first page leaves the new document shown", async (t) => {
  const other = "# Other\n";
  let next!: FakeTextDocument;
  let shown!: Studio;
  const { asked, pages } = await firstShowWith(t, undefined, async (studio) => {
    shown = studio;
    next = await studio.show(writeFile(other));
    fake.controls.events.changeActiveEditor.fire((fake.vscode.window as unknown as { activeTextEditor: unknown }).activeTextEditor);
    await studio.advance(1_000); // the render of the new document starts after the typing delay
  });
  const session = [...shown.manager.sessions()][0]!;
  assert.equal(session.document?.id, next.uri.toString(), "the preview stays on the new document");
  assert.deepEqual(asked, [SOURCE, other], "one render of each");
  assert.deepEqual(pages.map((page) => page.documentId), [next.uri.toString()], "one full page, of the new document");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("a watcher event during the first render still renders a buffer that holds new text", async (t) => {
  const studio = start(t);
  const { asked, release } = heldRender();
  const filePath = writeFile(SOURCE);
  const document = await studio.show(filePath);
  const { panel } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render");
  // The watcher reports the file before the host reports the change of the buffer.
  document.replaceText("# Reloaded\n");
  studio.dependencyWatcherOf(workspaceRoot).changed.fire(Uri.file(filePath));
  release();
  await studio.renderDone(panel);
  await studio.advance(1_000);
  assert.deepEqual(asked, [SOURCE, "# Reloaded\n"]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("a watcher event while the queue holds a render of another document still renders the shown one", async (t) => {
  const { asked } = await firstRenderWith(t, (studio, filePath) => {
    const session = [...studio.manager.sessions()][0]!;
    // Of the same revision: only its id tells it apart from the shown document.
    const other = { id: "file:///other.md", revision: session.document!.revision, getText: () => "# Other\n" };
    void session.queue.request(other as unknown as Parameters<typeof session.queue.request>[0], { immediate: true });
    studio.dependencyWatcherOf(workspaceRoot).changed.fire(Uri.file(filePath));
  });
  assert.deepEqual(asked, [SOURCE, SOURCE], "the shown document is rendered, not the other one");
});

type Session = ReturnType<Studio["manager"]["sessions"]> extends Iterable<infer T> ? T : never;

/**
 * Opens a preview and runs `during` while its first render is queued (`debouncing`) or building. The
 * builds listed in `failing` (1 is the first) fail, and so does the first show with `showFails`.
 */
async function firstPageLost(
  t: TestContext,
  options: {
    when: "debouncing" | "building";
    failing?: number[];
    showFails?: boolean;
    during: (studio: Studio, filePath: string, session: Session) => void | Promise<void>;
  },
) {
  const studio = start(t);
  const asked: string[] = [];
  let release!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  setRenderOverrideForTests(async (source) => {
    const build = asked.push(source);
    await released;
    if (options.failing?.includes(build)) throw new Error("build broke");
    return { html: "<p data-sphinx-source-line=\"1\">done</p>" };
  });
  const show = heldShow(t, studio);
  show.release(options.showFails ? new Error("no page") : undefined);
  const filePath = writeFile(SOURCE);
  let fired = false;
  const fire = (session: Session): void | Promise<void> => {
    fired = true;
    assert.equal(session.queue.getState().phase, options.when, "the event comes at that time");
    return options.during(studio, filePath, session);
  };
  const rendering = studio.manager.rendering;
  const handleQueueState = rendering.handleQueueState.bind(rendering);
  let queued = false;
  t.mock.method(rendering, "handleQueueState", (...args: Parameters<typeof handleQueueState>) => {
    handleQueueState(...args);
    // Once the request is in its slot, before its timer runs.
    if (options.when === "debouncing" && !queued && args[1].phase === "debouncing") {
      queued = true;
      queueMicrotask(() => void fire(args[0]));
    }
  });
  await studio.show(filePath);
  const { panel, command } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render");
  if (options.when === "building") await fire([...studio.manager.sessions()][0]!);
  assert.ok(fired, "the event was sent");
  release();
  await studio.advance(5_000);
  await command.catch(() => undefined);
  const pages = panel.htmlAssignments.filter((html) => identityOfDocument(html) !== undefined);
  return { asked, shows: show.held(), pages, last: panel.htmlAssignments.at(-1)! };
}

/** A watcher event of the file and a color theme change. */
function bothEvents(studio: Studio, filePath: string, session: Session): void {
  studio.dependencyWatcherOf(workspaceRoot).changed.fire(Uri.file(filePath));
  fake.controls.events.changeColorTheme.fire((fake.vscode.window as unknown as { activeColorTheme: unknown }).activeColorTheme);
  assert.deepEqual([session.probe.activePathChanges, session.probe.themeChanges], [1, 1], "both events reached the preview");
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-027#S10
for (const when of ["debouncing", "building"] as const) {
  for (const lost of ["build", "show"] as const) {
    test(`events while the first render is ${when} render again once when its ${lost} fails`, async (t) => {
      const { asked, shows, pages } = await firstPageLost(t, {
        when, ...(lost === "build" ? { failing: [1] } : { showFails: true }), during: bothEvents,
      });
      // After a failed show, the render of the same text may be the shared one: count what is shown.
      if (lost === "build") assert.deepEqual([asked.length, shows], [2, 1], "one more render for the events");
      else assert.equal(shows, 2, "the events show the document again");
      assert.equal(pages.length, 1, "one full page");
    });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("events held for a first render that a newer one supersedes render once more, not in a loop", async (t) => {
  const { asked, pages, last } = await firstPageLost(t, {
    when: "debouncing",
    failing: [1, 2, 3],
    during: (studio, filePath, session) => {
      bothEvents(studio, filePath, session);
      void session.queue.request(session.document!, { immediate: true });
    },
  });
  assert.equal(asked.length, 2, "the newer render, then the events', which fails too");
  assert.equal(pages.length, 0);
  assert.match(last, /<aside data-sphinx-preview-status="error"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("events held for a document the preview left render nothing, even when the new one fails", async (t) => {
  const other = "# Other\n";
  const { asked } = await firstPageLost(t, {
    when: "building",
    failing: [1, 2],
    during: async (studio, filePath, session) => {
      bothEvents(studio, filePath, session);
      const next = await studio.show(writeFile(other));
      fake.controls.events.changeActiveEditor.fire((fake.vscode.window as unknown as { activeTextEditor: unknown }).activeTextEditor);
      await studio.settle();
      assert.equal(session.documentUri, next.uri.toString(), "the preview left before the first build ended");
    },
  });
  assert.deepEqual(asked, [SOURCE, other], "one render of each");
});

/** Opens a preview, holds the show of its finished first render and sends both events. */
async function heldFirstShow(t: TestContext) {
  const studio = start(t);
  const { asked, release } = heldRender();
  release();
  const show = heldShow(t, studio);
  const filePath = writeFile(SOURCE);
  const document = await studio.show(filePath);
  const { panel } = await openPanel(studio);
  await studio.until(() => show.held() === 1, "the show of the first render");
  bothEvents(studio, filePath, [...studio.manager.sessions()][0]!);
  return { studio, show, asked, filePath, document, panel };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("events held for a first show that fails after the source was deleted leave the deletion page", async (t) => {
  const { studio, show, asked, filePath, panel } = await heldFirstShow(t);
  fs.rmSync(filePath);
  studio.dependencyWatcherOf(workspaceRoot).deleted.fire(Uri.file(filePath));
  show.release(new Error("no page"));
  await studio.advance(1_000);
  assert.equal(asked.length, 1);
  assert.match(panel.htmlAssignments.at(-1)!, /source was deleted/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("events held for a first show of a preview that was closed render nothing", async (t) => {
  const { studio, show, asked, panel } = await heldFirstShow(t);
  panel.dispose();
  show.release(new Error("no page"));
  await studio.advance(1_000);
  assert.deepEqual([asked.length, show.held()], [1, 1]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S8
test("events held for a first show that fails while a newer render waits to be shown leave it to that render", async (t) => {
  const { studio, show, asked, document, panel } = await heldFirstShow(t);
  fake.controls.changeDocument(document, "# Edited\n");
  await studio.advance(1_000);
  assert.equal(asked.length, 2, "the newer render ended");
  show.release(new Error("no page"));
  await studio.advance(1_000);
  assert.equal(show.held(), 2, "the show of the first render, then of the newer one");
  assert.equal(panel.htmlAssignments.map(identityOfDocument).filter((identity) => identity !== undefined).length, 1, "one full page");
});
