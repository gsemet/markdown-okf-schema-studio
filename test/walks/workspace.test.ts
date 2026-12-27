/**
 * The use case walks of the workspace area: each walk is one path of a user use case, on the window
 * in memory (test/walks/vscodeWindow.ts), around the real activation of the extension. A walk acts
 * on that window and on a page, and reads what the reader sees there.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { openWindow, STUDIO_VIEW, TIMEOUT_MS, until, type Tab, type VsWindow } from "./vscodeWindow";

const PREVIEW = "markdown-okf-schema-studio.openPreview";
const REFRESH = "markdown-okf-schema-studio.refreshPreview";
const OPEN_AT_LINE = "markdown-okf-schema-studio.openInStudioAtLine";
const OPEN_AS_TEXT = "markdown-okf-schema-studio.openAsText";
const LINE_NUMBERS = "markdownOkfSchemaStudio.preview.codeBlocks.lineNumbers";
const CONTENT = "#sphinx-myst-preview-content";

const long = (title: string, lines = 80): string =>
  `# ${title}\n\n${Array.from({ length: lines }, (_, at) => `Paragraph ${at + 1} of ${title}.`).join("\n\n")}\n`;

const heading = (page: Page): Promise<string> => page.locator("#sphinx-myst-preview-content h1").first().innerText();

const content = (page: Page): Promise<string> => page.locator(CONTENT).innerText();
const paragraph = (page: Page, text: string) => page.locator(`${CONTENT} p`).getByText(text, { exact: true });
/** Where a paragraph lies below the top of the reader's view. */
const topOf = (page: Page, text: string): Promise<number> => paragraph(page, text).evaluate((element) => element.getBoundingClientRect().top);
const status = (page: Page): Promise<string> => page.locator("[data-sphinx-preview-status] > strong").first()
  .textContent().then((text) => text ?? "");

async function shows(page: Page, text: string): Promise<void> {
  await until(`the page to show ${text}`, async () => (await content(page)).includes(text));
}

async function ready(page: Page): Promise<void> {
  await until("Preview ready", async () => await status(page) === "Preview ready");
}

/** Records, in every page opened after this call, what its status says in turn and each content change it takes. */
async function watchPages(window: VsWindow): Promise<void> {
  await window.context.addInitScript(() => {
    const seen = JSON.parse(sessionStorage.getItem("walk-seen") ?? "[]") as string[];
    const note = (entry: string): void => {
      seen.push(entry);
      sessionStorage.setItem("walk-seen", JSON.stringify(seen));
    };
    new MutationObserver(() => {
      const label = document.querySelector("[data-sphinx-preview-status] > strong")?.textContent;
      if (label && [...seen].reverse().find((entry) => !entry.startsWith("patch")) !== label) note(label);
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
    addEventListener("message", (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === "previewContentPatch") note("patch");
    });
  });
}

const seenBy = (page: Page): Promise<string[]> => page.evaluate(() => JSON.parse(sessionStorage.getItem("walk-seen") ?? "[]") as string[]);

/** Presses a button of the preview toolbar, opening the toolbar first when it is collapsed. */
async function press(page: Page, button: string): Promise<void> {
  const state = (): Promise<string | null> => page.locator("html").getAttribute("data-sphinx-preview-toolbar-state");
  await until("the toolbar", async () => await state() !== null);
  if (!["data-sphinx-preview-refresh", "data-sphinx-preview-edit-toggle"].includes(button) && await state() === "collapsed") {
    await page.locator("[data-sphinx-preview-toolbar-collapse]").click();
    await until("the view controls", async () => await state() === "expanded");
  }
  await page.locator(`[${button}]`).click();
}

/** Scrolls the page with the wheel until a paragraph lies `top` pixels below the top of the view. */
async function scrollTo(page: Page, text: string, top: number): Promise<void> {
  await page.mouse.move(500, 350);
  await page.mouse.wheel(0, await topOf(page, text) - top);
  await until(`${text} to lie ${top} px down`, async () => Math.abs(await topOf(page, text) - top) < 40);
}

/**
 * Types in `first.md` until the page says that a render is pending, which it does after 1.5 s: over a
 * rendered page the status region keeps what that page shows (D-22). Returns the pending notice.
 */
async function typeUntilPending(window: VsWindow, page: Page) {
  const overlay = page.locator("[data-sphinx-preview-pending-overlay]");
  let typing = true;
  const typed = (async () => {
    while (typing) {
      window.type("first.md", "a");
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  })();
  try {
    await overlay.waitFor({ state: "visible", timeout: TIMEOUT_MS });
  } finally {
    typing = false;
    await typed;
  }
  return overlay;
}

const pageOf = (window: VsWindow, tab: Tab): Promise<Page> => window.page(tab);

/** Opens the side preview of the Markdown file the reader is on, and returns its page. */
async function sidePreview(window: VsWindow): Promise<Page> {
  await window.run(PREVIEW);
  await until("a side preview tab", () => window.tabs("preview").length === 1);
  return window.page(window.tabs("preview")[0]!);
}

// @tests_req StRS-MDOKFSTUDIO-WORK-001#S1
test("walk WORK-001 S1: a reader opens a side preview", async (t) => {
  const window = await openWindow(t, { files: { "first.md": "# First\n\nText.\n", "second.md": "# Second\n" } });
  if (!window) return;

  // A saved Markdown file is the active editor; the reader runs Open Preview to Side.
  window.openFile("first.md");
  const page = await sidePreview(window);
  assert.equal(window.groups.length, 2);
  assert.equal(window.tabs("preview")[0]!.group.viewColumn, 2);
  assert.match(await heading(page), /First/u);

  // With the focus in the preview, the reader opens another file: it opens with the text, the preview stays.
  await page.locator("#sphinx-myst-preview-content h1").click();
  await until("the preview to hold the focus", () => window.tabs("preview")[0]!.group.isActive);
  const second = window.openFile("second.md");
  assert.equal(second.group.viewColumn, 1);
  assert.equal(window.tabs("preview")[0]!.isActive, true);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-001#S2
test("walk WORK-001 S2: a reader opens a file in a Studio tab", async (t) => {
  const window = await openWindow(t, { files: { "first.md": "# First\n\nText.\n", "second.md": "# Second\n" } });
  if (!window) return;

  // Open With Studio on first.md: it shows rendered, in a tab titled with its name.
  const studio = window.openWith("first.md", "studio");
  const page = await pageOf(window, studio);
  assert.equal(studio.label, "first.md");
  assert.match(await heading(page), /First/u);

  // Another Markdown file becomes active: the tab still shows first.md when the reader comes back to it.
  const second = window.openFile("second.md");
  assert.equal(second.isActive && second.group.isActive, true);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.deepEqual(window.tabs("studio"), [studio]);
  assert.equal(studio.label, "first.md");
  window.focus(studio);
  assert.match(await heading(await pageOf(window, studio)), /First/u);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-002#S1
test("walk WORK-002 S1: the side preview follows the active file", async (t) => {
  const window = await openWindow(t, { files: { "first.md": "# First\n", "second.md": "# Second\n" } });
  if (!window) return;
  await watchPages(window);
  window.openFile("first.md");
  const page = await sidePreview(window);
  await ready(page);
  const before = (await seenBy(page)).length;

  window.openFile("second.md");
  await shows(page, "Second");
  await ready(page);
  const tab = window.tabs("preview")[0]!;
  assert.match(tab.label, /second\.md/u);
  const states = (await seenBy(page)).slice(before).filter((entry) => entry !== "patch");
  assert.deepEqual(states, ["Preview pending", "Preview ready"]);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-002#S2
test("walk WORK-002 S2: a reader refreshes the preview of unsaved text", async (t) => {
  const window = await openWindow(t, { files: { "first.md": "# First\n\nSaved.\n" } });
  if (!window) return;
  await watchPages(window);
  window.openFile("first.md");
  const page = await sidePreview(window);
  window.moveCursor("first.md", 3);
  window.type("first.md", "Unsaved. ");
  await shows(page, "Unsaved.");
  await ready(page);
  const patches = async (): Promise<number> => (await seenBy(page)).filter((entry) => entry === "patch").length;
  const renders = async (what: string, ask: () => Promise<unknown>): Promise<void> => {
    const before = await patches();
    await ask();
    await until(`a new render after ${what}`, async () => await patches() > before);
    await ready(page);
    assert.match(await content(page), /Unsaved\. Saved\./u);
  };

  await renders("the Refresh button", () => press(page, "data-sphinx-preview-refresh"));
  await renders("Refresh Preview", () => window.run(REFRESH));
  assert.equal(fs.readFileSync(window.pathOf("first.md"), "utf8"), "# First\n\nSaved.\n");
});

// @tests_req StRS-MDOKFSTUDIO-WORK-003#S1
test("walk WORK-003 S1: typing updates the preview without loading it again", async (t) => {
  const window = await openWindow(t, { files: { "first.md": "# First\n\nText.\n" } });
  if (!window) return;
  window.openFile("first.md");
  const page = await sidePreview(window);
  await ready(page);
  await page.evaluate(() => Object.assign(document, { walkMark: true }));

  window.moveCursor("first.md", 3);
  window.type("first.md", "Typed now. ");
  await shows(page, "Typed now. Text.");
  assert.equal(await page.evaluate(() => (document as unknown as { walkMark?: boolean }).walkMark), true, "the page was loaded again");
  assert.equal(fs.readFileSync(window.pathOf("first.md"), "utf8"), "# First\n\nText.\n");
});

// @tests_req StRS-MDOKFSTUDIO-WORK-003#S2
test("walk WORK-003 S2: a change of an included file or of a setting reaches the page", async (t) => {
  const window = await openWindow(t, {
    files: {
      "first.md": "# First\n\n```{include} part.md\n```\n\n```js\nconst one = 1;\nconst two = 2;\n```\n",
      "part.md": "Part before.\n",
    },
  });
  if (!window) return;
  window.openFile("first.md");
  const page = await sidePreview(window);
  await shows(page, "Part before.");
  const numbers = (): Promise<string | null> => page.locator("html").getAttribute("data-okf-code-line-numbers");
  assert.equal(await numbers(), "true");

  window.writeFile("part.md", "Part after.\n");
  await shows(page, "Part after.");
  window.setSetting(LINE_NUMBERS, false);
  await until("the code blocks to lose their line numbers", async () => await numbers() === "false");
});

// @tests_req StRS-MDOKFSTUDIO-WORK-004#S1
test("walk WORK-004 S1: a reader waits for the render", async (t) => {
  const window = await openWindow(t, { files: { "first.md": long("First", 1500) } });
  if (!window) return;
  await watchPages(window);
  window.openFile("first.md");
  const page = await sidePreview(window);
  await ready(page);
  const states = (await seenBy(page)).filter((entry) => entry !== "patch");
  assert.deepEqual(states.slice(-2), ["Preview pending", "Preview ready"]);

  // The reader keeps typing for more than 1.5 s: the pending notice shows, then goes.
  window.moveCursor("first.md", 3);
  const overlay = await typeUntilPending(window, page);
  await overlay.waitFor({ state: "hidden", timeout: TIMEOUT_MS });
  await ready(page);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-004#S2
test("walk WORK-004 S2: the source of the preview goes and comes back", async (t) => {
  const window = await openWindow(t, { files: { "first.md": "# First\n\nBefore.\n" } });
  if (!window) return;
  window.openFile("first.md");
  const page = await sidePreview(window);
  await ready(page);

  window.deleteFile("first.md");
  await until("Preview source missing", async () => await status(page) === "Preview source missing");
  assert.match(await page.locator("[data-sphinx-preview-status-message]").first().innerText(), /first\.md|not found|no longer|deleted/iu);

  window.writeFile("first.md", "# First\n\nAgain.\n");
  await shows(page, "Again.");
  await ready(page);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-005#S1
test("walk WORK-005 S1: the preview and the text scroll each other", async (t) => {
  const window = await openWindow(t, { files: { "first.md": long("First", 100) } });
  if (!window) return;
  window.openFile("first.md");
  const page = await sidePreview(window);
  await ready(page);

  // The reader scrolls the text: the preview shows the same paragraph at its top.
  window.scrollEditor("first.md", 61);
  await until("the preview to follow the text", async () => Math.abs(await topOf(page, "Paragraph 30 of First.")) < 150);

  // The reader scrolls the preview: the text follows.
  await scrollTo(page, "Paragraph 70 of First.", 60);
  await until("the text to follow the preview", () => {
    const top = window.editor("first.md").visibleRanges[0]!.start.line;
    return Math.abs(top - 2 * 70) < 8;
  });
});

// @tests_req StRS-MDOKFSTUDIO-WORK-005#S2
test("walk WORK-005 S2: the reading line stays in place over an update", async (t) => {
  const window = await openWindow(t, { files: { "first.md": long("First", 100) } });
  if (!window) return;
  window.openFile("first.md");
  const page = await sidePreview(window);
  await ready(page);
  await scrollTo(page, "Paragraph 40 of First.", 100);
  const before = await topOf(page, "Paragraph 40 of First.");

  // Lines are added above the line the reader is on.
  window.insert("first.md", 3, "Added one.\n\nAdded two.\n\nAdded three.\n\n");
  await shows(page, "Added three.");
  await ready(page);
  // The same line at the reading line: less than one line of the page from where it was.
  await until("paragraph 40 to stay in place", async () => Math.abs(await topOf(page, "Paragraph 40 of First.") - before) < 25);
});

const WITH_SECTION = long("First", 60).replace("Paragraph 45 of First.", ":::{dropdown} More of it\nHidden words.\n:::\n\nParagraph 45 of First.");

// @tests_req StRS-MDOKFSTUDIO-WORK-006#S1
test("walk WORK-006 S1: a reload brings the preview back where it was", async (t) => {
  const window = await openWindow(t, { files: { "first.md": WITH_SECTION } });
  if (!window) return;
  window.openFile("first.md");
  let page = await sidePreview(window);
  await ready(page);
  await scrollTo(page, "Paragraph 44 of First.", 200);
  await page.locator(`${CONTENT} details > summary`).click();
  await paragraph(page, "Hidden words.").waitFor({ timeout: TIMEOUT_MS });
  const before = await topOf(page, "Paragraph 44 of First.");
  const tab = window.tabs("preview")[0]!;
  await until("the page to keep its state", () => /"openDisclosures"/u.test(tab.state ?? "") && /"scrollTop":[1-9]/u.test(tab.state ?? ""));

  await window.reload();
  page = await window.page(window.tabs("preview")[0]!);
  await ready(page);
  assert.match(window.tabs("preview")[0]!.label, /first\.md/u);
  await until("the same place", async () => Math.abs(await topOf(page, "Paragraph 44 of First.") - before) < 40);
  assert.equal(await page.locator(`${CONTENT} details`).getAttribute("open") !== null, true, "the section is open");
});

// @tests_req StRS-MDOKFSTUDIO-WORK-006#S2
test("walk WORK-006 S2: a view choice is remembered", async (t) => {
  const window = await openWindow(t, { files: { "first.md": "# First\n" } });
  if (!window) return;
  window.openFile("first.md");
  let page = await sidePreview(window);
  await ready(page);
  const zoom = (): Promise<string | null> => page.locator("html").getAttribute("data-sphinx-preview-zoom");
  const initial = await zoom();
  await press(page, "data-sphinx-preview-zoom-in");
  await until("another zoom", async () => await zoom() !== initial);
  const chosen = await zoom();

  window.closeTab(window.tabs("preview")[0]!);
  assert.equal(window.tabs("preview").length, 0);
  window.openFile("first.md");
  page = await sidePreview(window);
  await ready(page);
  await until("the page to open with the chosen zoom", async () => await zoom() === chosen);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-008#S1
test("walk WORK-008 S1: a reader closes a preview that renders", async (t) => {
  // A Sphinx project that enables no MyST extension: the colon fence of the document is a warning in Problems.
  const conf = 'extensions = ["myst_parser"]\nmyst_enable_extensions = []\n';
  const window = await openWindow(t, { files: { "conf.py": conf, "first.md": `# First\n\n:::{note}\nA note.\n:::\n\n${long("Body", 1500)}` } });
  if (!window) return;
  window.openFile("first.md");
  // The preview's own watchers are those of one folder or file; the others watch for the whole extension.
  const ownWatchers = (): string[] => window.liveWatchers().map((watcher) => watcher.pattern).filter((pattern) => !pattern.startsWith("**/"));
  const page = await sidePreview(window);
  await until("an entry in Problems", () => window.problems.size > 0);
  await ready(page);
  assert.ok(ownWatchers().length > 0, "the preview watches files");

  window.moveCursor("first.md", 3);
  const overlay = await typeUntilPending(window, page);
  assert.equal(await overlay.locator("strong").innerText(), "Preview pending", "the preview is rendering");
  window.closeTab(window.tabs("preview")[0]!);
  assert.equal(window.tabs("preview").length, 0);
  await until("the entry to leave Problems", () => window.problems.size === 0);
  window.writeFile("first.md", "# First\n\n:::{note}\nAnother note.\n:::\n");
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.equal(window.tabs("preview").length, 0);
  assert.equal(window.problems.size, 0);
  assert.deepEqual(ownWatchers(), [], "a file watcher of the preview is left");
});

// @tests_req StRS-MDOKFSTUDIO-WORK-008#S2
test("walk WORK-008 S2: the folder of a preview leaves the workspace and comes back", async (t) => {
  const window = await openWindow(t, {
    files: { "docs/first.md": "# First\n\n```{include} ../shared.md\n```\n", "shared.md": "Words from outside the folder of the document.\n" },
  });
  if (!window) return;
  window.openFile("docs/first.md");
  const page = await sidePreview(window);
  await shows(page, "Words from outside");
  const tab = window.tabs("preview")[0]!;

  const addBack = window.removeFolder();
  await until("restricted reads", async () => !(await content(page)).includes("Words from outside"));
  assert.match(await content(page), /First/u);
  assert.deepEqual(window.tabs("preview"), [tab]);
  addBack();
  await shows(page, "Words from outside");
  assert.deepEqual(window.tabs("preview"), [tab]);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-009#S1
test("walk WORK-009 S1: a reader opens the Studio at the line of the cursor", async (t) => {
  const target = long("Other", 60).replace("Paragraph 40 of Other.", "## Target heading\n\nParagraph 40 of Other.");
  // Two blank lines under the title put paragraph 20 on line 42.
  const first = long("First", 60).replace("# First\n\n", "# First\n\n\n").replace("Paragraph 25 of First.", "[go](other.md#target-heading)");
  // Markdown opens in Studio, so a link of a Studio tab opens a Studio tab.
  const window = await openWindow(t, {
    files: { "first.md": first, "other.md": target },
    settings: { "workbench.editorAssociations": { globalValue: { "*.md": STUDIO_VIEW } } },
  });
  if (!window) return;
  const text = window.openWith("first.md", "text");
  window.moveCursor("first.md", 42);
  await window.run(OPEN_AT_LINE);
  await until("a Studio tab", () => window.tabs("studio").length === 1);
  const studio = window.tabs("studio")[0]!;
  const page = await pageOf(window, studio);
  await until("the line to be marked", async () => (await page.locator("[data-sphinx-line-marker]").textContent())?.includes("Paragraph 20 of First.") === true);
  assert.ok(text.group.tabs.includes(text), "the text tab stays");

  await page.locator(`${CONTENT} a`, { hasText: "go" }).click();
  await until("the target document", () => window.tabs("studio").some((tab) => tab.label === "other.md" && tab.isActive));
  const other = await pageOf(window, window.tabs("studio").find((tab) => tab.label === "other.md")!);
  await until("the target heading at the top", async () => Math.abs(await other.locator(`${CONTENT} h2`).evaluate((element) => element.getBoundingClientRect().top)) < 120);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-009#S2
test("walk WORK-009 S2: a reader opens the text of a scrolled Studio tab", async (t) => {
  const window = await openWindow(t, { files: { "first.md": long("First", 80) } });
  if (!window) return;
  const studio = window.openWith("first.md", "studio");
  const page = await pageOf(window, studio);
  await ready(page);
  await scrollTo(page, "Paragraph 40 of First.", 40);
  const group = studio.group;

  await window.run(OPEN_AS_TEXT);
  await until("the text editor in place of the Studio tab", () => window.tabs("studio").length === 0 && window.tabs("text").length === 1);
  assert.equal(window.tabs("text")[0]!.group, group);
  const editor = window.editor("first.md");
  await until("the text editor at that line", () => Math.abs(editor.selection.active.line - 80) <= 4);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.deepEqual([window.tabs("studio").length, window.tabs("text").length], [0, 1], "the text editor stays");
  window.type("first.md", "Typed here. ");
  assert.match(window.textOf("first.md"), /Typed here\. /u);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-009#S3
test("walk WORK-009 S3: a jump lands in the side preview", async (t) => {
  const other = long("Other", 60).replace("Paragraph 45 of Other.", ":::{dropdown} Folded section\nFound words.\n:::");
  const window = await openWindow(t, { files: { "first.md": long("First", 5), "other.md": other } });
  if (!window) return;
  window.openFile("first.md");
  const page = await sidePreview(window);
  await ready(page);

  // A click on a search result: a line of the folded section of other.md.
  const line = other.split("\n").indexOf("Found words.") + 1;
  window.openSearchResult("other.md", line);
  await shows(page, "Found words.");
  const found = paragraph(page, "Found words.");
  await until("the section to unfold and the line to show", async () => await found.isVisible()
    && await found.evaluate((element) => element.getBoundingClientRect().top > 0 && element.getBoundingClientRect().bottom < innerHeight));
  const marked = page.locator("[data-sphinx-line-marker]");
  await marked.waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await page.locator(".sphinx-preview-line-marker-arrow").isVisible(), true, "an arrow");
  assert.equal(await page.locator(".sphinx-preview-line-marker").first().isVisible(), true, "a band");

  await page.mouse.move(500, 350);
  await page.mouse.wheel(0, -600);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(await marked.count(), 1, "the mark stays after a scroll");
  window.type("other.md", "Edited. ");
  await until("the mark to go after an edit", async () => await marked.count() === 0);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-009#S4
test("walk WORK-009 S4: the old setting opens Markdown in Studio again", async (t) => {
  const retired = "markdownOkfSchemaStudio.open.markdownFilesInStudio";
  const window = await openWindow(t, {
    files: { "first.md": "# First\n", "second.md": "# Second\n" },
    settings: { [retired]: { globalValue: true, workspaceValue: true } },
  });
  if (!window) return;
  const association = (): { globalValue?: unknown; workspaceValue?: unknown } | undefined => window.settingOf("workbench.editorAssociations");
  await until("both associations", () => [association()?.globalValue, association()?.workspaceValue]
    .every((value) => (value as Record<string, string> | undefined)?.["*.md"] === STUDIO_VIEW));
  await until("the old settings to go", () => window.settingOf(retired)?.globalValue === undefined && window.settingOf(retired)?.workspaceValue === undefined);
  assert.deepEqual(window.messages, []);

  const opened = window.openFile("first.md");
  assert.equal(opened.kind, "studio");
  assert.match(await heading(await pageOf(window, opened)), /First/u);
});

/** A Studio tab split to the right: the text on one side, the Studio on the other. */
async function pairOf(window: VsWindow, file: string): Promise<{ text: () => Tab; studio: () => Tab }> {
  await pageOf(window, window.openWith(file, "studio"));
  window.splitRight();
  await until("the text on one side", () => window.groups.length === 2 && window.groups[0]!.activeTab?.kind === "text");
  return { text: () => window.groups[0]!.activeTab!, studio: () => window.groups[1]!.activeTab! };
}

const layout = (window: VsWindow): string[] => window.groups.map((group) => `${group.activeTab?.kind}:${group.activeTab?.label}`);

async function laidOut(window: VsWindow, expected: string[]): Promise<void> {
  await until(`the layout ${expected.join(" | ")} (now ${layout(window).join(" | ")})`, () => JSON.stringify(layout(window)) === JSON.stringify(expected));
}

// @tests_req StRS-MDOKFSTUDIO-WORK-010#S1
test("walk WORK-010 S1: a split Studio tab makes a pair that follows and returns", async (t) => {
  const window = await openWindow(t, { files: { "a.md": "# A\n", "b.md": "# B\n", "c.md": "# C\n" } });
  if (!window) return;
  const pair = await pairOf(window, "a.md");
  await laidOut(window, ["text:a.md", "studio:a.md"]);
  assert.match(await heading(await pageOf(window, pair.studio())), /A/u);

  // Another file in a pane: both show it, each in its role.
  window.focus(pair.text());
  window.openFile("b.md");
  await laidOut(window, ["text:b.md", "studio:b.md"]);
  window.focus(pair.studio());
  window.openWith("c.md", "studio");
  await laidOut(window, ["text:c.md", "studio:c.md"]);

  await window.reload();
  await laidOut(window, ["text:c.md", "studio:c.md"]);
  assert.match(await heading(await pageOf(window, pair.studio())), /C/u);
  window.focus(pair.text());
  window.openFile("b.md");
  await laidOut(window, ["text:b.md", "studio:b.md"]);
});

// @tests_req StRS-MDOKFSTUDIO-WORK-010#S2
test("walk WORK-010 S2: the Anchor button and the end of the pair", async (t) => {
  const window = await openWindow(t, { files: { "a.md": long("A"), "b.md": long("B"), "c.md": long("C") } });
  if (!window) return;
  const pair = await pairOf(window, "a.md");
  await laidOut(window, ["text:a.md", "studio:a.md"]);
  let page = await pageOf(window, pair.studio());
  await ready(page);
  const anchor = (): Promise<string | null> => page.locator("[data-sphinx-preview-anchor]").getAttribute("data-anchor-mode");

  // Off: scrolling the text does not move the Studio pane, and it does not follow.
  await press(page, "data-sphinx-preview-anchor");
  await until("the anchor off", async () => await anchor() === "off");
  window.scrollEditor("a.md", 81);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.ok(await topOf(page, "Paragraph 1 of A.") > 0, "the Studio pane did not scroll");
  window.focus(pair.text());
  window.openFile("b.md");
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.deepEqual(layout(window), ["text:b.md", "studio:a.md"]);

  // On again: the text pane shows the document of the Studio pane, and scrolling works.
  page = await pageOf(window, pair.studio());
  await press(page, "data-sphinx-preview-anchor");
  await until("the anchor on", async () => await anchor() === "on");
  await laidOut(window, ["text:a.md", "studio:a.md"]);
  window.scrollEditor("a.md", 1);
  window.scrollEditor("a.md", 81);
  await until("the Studio pane to scroll", async () => Math.abs(await topOf(page, "Paragraph 40 of A.")) < 150);

  // A pane closed: opening a file changes the other only.
  window.closeGroup(pair.studio().group);
  assert.equal(window.groups.length, 1);
  window.openFile("c.md");
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.deepEqual(layout(window), ["text:c.md"]);
});
