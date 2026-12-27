/**
 * Acceptance of the workspace use cases that no other real-window test walks: one test per use-case
 * path, in a trusted window, driven with the commands, the keys and the clicks a reader uses. The
 * files of each path sit in the second folder of the window, the fixture folder, so that a folder can
 * be removed without a restart of the extension host.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Frame, Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { closeAllEditors, openSidePreview, waitFor } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench } from "./support";

export const windowKind: WindowKind = "trusted";

const REFRESH = "markdown-okf-schema-studio.refreshPreview";
const CONTENT = "#sphinx-myst-preview-content";
const EXTENSION_ID = "GaetanSemet.markdown-okf-schema-studio";
const SCREENSHOTS = path.resolve(__dirname, "../../../..", "out", "reports", "acceptance", "lifecycle-sync");

const pause = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));

const long = (title: string, lines = 80): string =>
  `# ${title}\n\n${Array.from({ length: lines }, (_, at) => `Paragraph ${at + 1} of ${title}.`).join("\n\n")}\n`;

interface Folder {
  readonly directory: string;
  file(name: string): string;
  uri(name: string): vscode.Uri;
  write(name: string, content: string): void;
}

/** A folder of the path's own files in the fixture folder of the window, removed afterwards. */
async function withFiles(files: Record<string, string>, run: (folder: Folder) => Promise<void>): Promise<void> {
  const root = vscode.workspace.workspaceFolders?.[1]?.uri.fsPath;
  assert.ok(root, "the window has a second folder, the fixture folder");
  const directory = fs.mkdtempSync(path.join(root, "acceptance-lifecycle-"));
  const folder: Folder = {
    directory,
    file: (name) => path.join(directory, name),
    uri: (name) => vscode.Uri.file(path.join(directory, name)),
    write(name, content) {
      fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
      fs.writeFileSync(path.join(directory, name), content);
    },
  };
  let passed = false;
  try {
    for (const [name, content] of Object.entries(files)) folder.write(name, content);
    await run(folder);
    passed = true;
  } finally {
    const closing = closeAllEditors().finally(() => fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5 }));
    // After a failed path, its own error stays the one reported.
    await (passed ? closing : closing.catch((error: unknown) => console.log(`closing the editors failed: ${String(error)}`)));
  }
}

/** The visible Studio page of the window: the webview frame that holds the status of a preview. */
async function studioFrame(page: Page): Promise<Frame> {
  let found: Frame | undefined;
  await waitFor("a visible Studio page", async () => {
    for (const frame of page.frames()) {
      if (!frame.url().includes("vscode-webview")) continue;
      try {
        if (await frame.locator("[data-sphinx-preview-status]").count() > 0 && await (await frame.frameElement()).isVisible()) {
          found = frame;
          return true;
        }
      } catch {
        // A frame that goes away while it is read is not the page.
      }
    }
    return false;
  }, 30_000);
  return found!;
}

/** Reads the page until `done` accepts it; a page that is replaced meanwhile is read again. */
async function untilPage<T>(
  page: Page, description: string, read: (frame: Frame) => Promise<T>, done: (value: T) => boolean, timeoutMs = 30_000,
): Promise<T> {
  let last: T | undefined;
  try {
    await waitFor(description, async () => {
      try {
        last = await read(await studioFrame(page));
      } catch (error) {
        if (!/detach|destroyed|cannot find context/iu.test(String(error))) throw error;
        return false;
      }
      return done(last);
    }, timeoutMs);
  } catch (error) {
    throw new Error(`${String(error)} Last read: ${String(JSON.stringify(last)).slice(0, 400)}`);
  }
  return last!;
}

const textOf = (frame: Frame): Promise<string> => frame.locator(CONTENT).innerText({ timeout: 2_000 }).catch(() => "");
const statusOf = (frame: Frame): Promise<string> => frame.locator("[data-sphinx-preview-status] > strong").first()
  .textContent({ timeout: 2_000 }).then((text) => text ?? "", () => "");
const attributeOf = (name: string) => (frame: Frame): Promise<string | null> =>
  frame.locator("html").getAttribute(name, { timeout: 2_000 });

const shows = (page: Page, text: string): Promise<string> =>
  untilPage(page, `the page to show ${text}`, textOf, (content) => content.includes(text));
const ready = (page: Page): Promise<string> =>
  untilPage(page, "Preview ready", statusOf, (status) => status === "Preview ready");

/** Where a paragraph of the page lies below the top of the reader's view. */
async function topOf(page: Page, text: string): Promise<number> {
  return untilPage(page, `the paragraph ${text}`, (frame) => frame.locator(`${CONTENT} p`).getByText(text, { exact: true })
    .evaluate((element) => element.getBoundingClientRect().top, undefined, { timeout: 2_000 }), () => true);
}

/** Turns the wheel over the page until a paragraph lies `top` pixels below the top of the view. */
async function scrollTo(page: Page, text: string, top: number): Promise<void> {
  const box = await (await (await studioFrame(page)).frameElement()).boundingBox();
  assert.ok(box, "the page has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, await topOf(page, text) - top);
  await waitFor(`${text} to lie ${top} px down`, async () => Math.abs(await topOf(page, text) - top) < 40);
}

const tabsOf = (viewType: "preview" | "text", uri?: vscode.Uri): vscode.Tab[] => vscode.window.tabGroups.all
  .flatMap((group) => group.tabs)
  .filter((tab) => viewType === "preview" ? tab.input instanceof vscode.TabInputWebview
    : tab.input instanceof vscode.TabInputText && tab.input.uri.toString() === uri?.toString());

/** Opens a file as text in the first group with its side preview, once the page shows its title. */
async function preview(page: Page, folder: Folder, name: string, title: string): Promise<vscode.TextDocument> {
  const document = await vscode.workspace.openTextDocument(folder.uri(name));
  await openSidePreview(document);
  await shows(page, title);
  await ready(page);
  return document;
}

/** Puts the reader's cursor at the start of a line of the text editor, with the keyboard in it. */
async function typeAt(page: Page, source: vscode.TextDocument, line: number): Promise<void> {
  const editor = await vscode.window.showTextDocument(source, vscode.ViewColumn.One);
  const at = new vscode.Position(line - 1, 0);
  editor.selection = new vscode.Selection(at, at);
  await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
  await waitFor("the text editor to hold the keyboard", () =>
    page.evaluate(() => document.activeElement?.closest(".monaco-editor") !== null));
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-002#S1
async function followsTheActiveFile(page: Page): Promise<void> {
  // The second document takes long enough to render that its pending state can be read.
  await withFiles({ "first.md": "# First\n", "second.md": long("Second", 4000) }, async (folder) => {
    await preview(page, folder, "first.md", "First");
    const statuses = await recordStatuses(page);
    const second = await vscode.workspace.openTextDocument(folder.uri("second.md"));
    await vscode.window.showTextDocument(second, vscode.ViewColumn.One);
    await shows(page, "Paragraph 4000 of Second.");
    await ready(page);
    const states = await statuses();
    assert.deepEqual(states.slice(-2), ["Preview pending", "Preview ready"], states.join(" | "));
    assert.match(tabsOf("preview")[0]!.label, /second\.md/u);
  });
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-002#S2
async function refreshesUnsavedText(page: Page): Promise<void> {
  await withFiles({ "first.md": "# First\n\nSaved.\n" }, async (folder) => {
    const document = await preview(page, folder, "first.md", "First");
    await typeAt(page, document, 3);
    await page.keyboard.type("Unsaved. ");
    await shows(page, "Unsaved. Saved.");
    await ready(page);
    const request = attributeOf("data-sphinx-preview-request-id");
    const renders = async (what: string, ask: () => PromiseLike<unknown>): Promise<void> => {
      const before = Number(await request(await studioFrame(page)));
      await ask();
      await untilPage(page, `a new render after ${what}`, request, (value) => Number(value) > before);
      await ready(page);
      await shows(page, "Unsaved. Saved.");
    };
    await renders("the Refresh button", async () => (await studioFrame(page)).locator("[data-sphinx-preview-refresh]").click());
    await renders("Refresh Preview", async () => {
      await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
      await vscode.commands.executeCommand(REFRESH);
    });
    assert.equal(fs.readFileSync(folder.file("first.md"), "utf8"), "# First\n\nSaved.\n");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-003#S1
async function updatesAsTheReaderTypes(page: Page): Promise<void> {
  await withFiles({ "first.md": "# First\n\nText.\n" }, async (folder) => {
    const document = await preview(page, folder, "first.md", "First");
    await (await studioFrame(page)).evaluate(() => Object.assign(document, { walkMark: true }));
    await typeAt(page, document, 3);
    await page.keyboard.type("Typed now. ");
    await shows(page, "Typed now. Text.");
    const mark = await (await studioFrame(page)).evaluate(() => (document as unknown as { walkMark?: boolean }).walkMark);
    assert.equal(mark, true, "the page was loaded again");
    assert.equal(fs.readFileSync(folder.file("first.md"), "utf8"), "# First\n\nText.\n");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-003#S2
async function followsAFileAndASetting(page: Page): Promise<void> {
  const files = {
    "first.md": "# First\n\n```{include} part.md\n```\n\n```js\nconst one = 1;\nconst two = 2;\n```\n",
    "part.md": "Part before.\n",
  };
  await withFiles(files, async (folder) => {
    await preview(page, folder, "first.md", "Part before.");
    const numbers = attributeOf("data-okf-code-line-numbers");
    await untilPage(page, "line numbers", numbers, (value) => value === "true");
    folder.write("part.md", "Part after.\n");
    await shows(page, "Part after.");
    const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.preview.codeBlocks");
    await settings.update("lineNumbers", false, vscode.ConfigurationTarget.Workspace);
    try {
      await untilPage(page, "the code blocks to lose their line numbers", numbers, (value) => value === "false");
    } finally {
      await settings.update("lineNumbers", undefined, vscode.ConfigurationTarget.Workspace);
    }
  });
}

/**
 * Records, in the webview's own frame, each status its page shows. The renderer keeps this running
 * while a render holds the extension host, where this test cannot read the page.
 */
async function recordStatuses(page: Page): Promise<() => Promise<string[]>> {
  const outer = (await studioFrame(page)).parentFrame();
  assert.ok(outer, "the page has no webview frame");
  await outer.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { walkStatuses: seen });
    setInterval(() => {
      for (const frame of Array.from(document.querySelectorAll("iframe"))) {
        const status = frame.contentDocument?.querySelector("[data-sphinx-preview-status] > strong")?.textContent;
        if (status && status !== seen[seen.length - 1]) seen.push(status);
      }
    }, 10);
  });
  return () => outer.evaluate(() => (window as unknown as { walkStatuses: string[] }).walkStatuses);
}

const overlay = (frame: Frame): Promise<boolean> => frame.locator("[data-sphinx-preview-pending-overlay]").isVisible();

/**
 * Types in the text editor that holds the keyboard until the page says that a render is pending,
 * which it does after 1.5 s: over a rendered page the status region keeps what that page shows (D-22).
 */
async function typeUntilPending(page: Page): Promise<void> {
  let typing = true;
  const typed = (async () => {
    while (typing) {
      await page.keyboard.type("a");
      await pause(30);
    }
  })();
  try {
    await untilPage(page, "the pending notice", overlay, (visible) => visible, 45_000);
  } finally {
    typing = false;
    await typed;
  }
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-004#S1
async function waitsForARender(page: Page): Promise<void> {
  await withFiles({ "start.md": "# Start\n", "first.md": long("First", 4000) }, async (folder) => {
    await preview(page, folder, "start.md", "Start");
    const statuses = await recordStatuses(page);
    // The side preview follows to a document that takes long to render: a new preview, which waits.
    const document = await vscode.workspace.openTextDocument(folder.uri("first.md"));
    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await shows(page, "Paragraph 4000 of First.");
    await ready(page);
    const states = await statuses();
    assert.deepEqual(states.slice(-2), ["Preview pending", "Preview ready"], states.join(" | "));
    // The reader keeps typing for more than 1.5 s: the pending notice shows, then goes.
    await typeAt(page, document, 3);
    await typeUntilPending(page);
    await untilPage(page, "the notice to go", overlay, (visible) => !visible);
    await ready(page);
  });
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-004#S2
async function losesAndFindsTheSource(page: Page): Promise<void> {
  await withFiles({ "first.md": "# First\n\nBefore.\n" }, async (folder) => {
    await preview(page, folder, "first.md", "Before.");
    fs.unlinkSync(folder.file("first.md"));
    await untilPage(page, "Preview source missing", statusOf, (status) => status === "Preview source missing");
    const reason = await (await studioFrame(page)).locator("[data-sphinx-preview-status-message]").first().innerText();
    assert.match(reason, /deleted|missing|not found|no longer/iu);
    folder.write("first.md", "# First\n\nAgain.\n");
    await shows(page, "Again.");
    await ready(page);
  });
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-005#S2
async function keepsTheReadingLine(page: Page): Promise<void> {
  await withFiles({ "first.md": long("First", 100) }, async (folder) => {
    const document = await preview(page, folder, "first.md", "First");
    await scrollTo(page, "Paragraph 40 of First.", 100);
    // The text editor follows the page; the edit comes once both rest.
    await pause(1_000);
    const before = await topOf(page, "Paragraph 40 of First.");
    const firstLine = (): number => vscode.window.visibleTextEditors
      .find((editor) => editor.document === document)!.visibleRanges[0]!.start.line;
    const editorLine = firstLine();
    assert.ok(editorLine > 2, `the editor follows the page (first line ${editorLine})`);
    const edit = new vscode.WorkspaceEdit();
    edit.insert(document.uri, new vscode.Position(2, 0), "Added one.\n\nAdded two.\n\nAdded three.\n\n");
    assert.ok(await vscode.workspace.applyEdit(edit), "the lines were not added");
    await shows(page, "Added three.");
    await ready(page);
    // The same line at the reading line: less than one line of the page from where it was.
    await waitFor("paragraph 40 to stay in place",
      async () => Math.abs(await topOf(page, "Paragraph 40 of First.") - before) < 25);
    // VS Code leaves the editor at the same line numbers: it does not follow the text the lines pushed down.
    assert.equal(firstLine(), editorLine, "the editor's first visible line");
  });
}

interface ListedSetting {
  readonly name: string;
  readonly description: string;
  readonly value: string;
}

/** The rows the settings editor draws now: only those on screen are in its document. */
function drawnSettings(): ListedSetting[] {
  return Array.from(document.querySelectorAll(".settings-editor .setting-item-contents")).map((row) => {
    const input = row.querySelector<HTMLInputElement>(".setting-item-value input, .setting-item-value textarea");
    const select = row.querySelector<HTMLSelectElement>(".setting-item-value select");
    const checkbox = row.querySelector(".setting-item-value-checkbox, .setting-value-checkbox");
    const text = (selector: string): string => row.querySelector(selector)?.textContent?.trim() ?? "";
    return {
      // With the extension filter the editor prefixes each category with the name of the extension.
      name: `${text(".setting-item-category").replace(/^Markdown Okf Schema Studio › /u, "")}${text(".setting-item-label")}`,
      description: text(".setting-item-description"),
      value: checkbox ? String(checkbox.classList.contains("checked") || checkbox.getAttribute("aria-checked") === "true")
        : select ? select.options[select.selectedIndex]?.text ?? "" : input?.value ?? "",
    };
  });
}

/** `preview.codeBlocks.lineNumbers` as the settings editor titles it: "Preview › Code Blocks: Line Numbers". */
function titleOf(key: string): string {
  const words = (part: string): string => part.replace(/([a-z0-9])([A-Z])/gu, "$1 $2").replace(/^./u, (first) => first.toUpperCase());
  const parts = key.replace("markdownOkfSchemaStudio.", "").split(".").map(words);
  const label = parts.pop()!;
  return `${parts.join(" › ")}: ${label}`;
}

const plain = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/gu, "");

// @accepts_req StRS-MDOKFSTUDIO-WORK-007#S1
async function findsTheSettings(page: Page): Promise<void> {
  const manifest = vscode.extensions.getExtension(EXTENSION_ID)?.packageJSON as {
    contributes: { configuration: Array<{ title: string; order: number; properties: Record<string, { default: unknown; order: number }> }> };
  };
  const groups = [...manifest.contributes.configuration].sort((left, right) => left.order - right.order);
  const expected = groups.flatMap((group) => Object.entries(group.properties)
    .sort(([, left], [, right]) => left.order - right.order)
    .map(([key, setting]) => ({ key, group: group.title, default: setting.default })));
  await vscode.commands.executeCommand("workbench.action.openSettings", `@ext:${EXTENSION_ID}`);
  try {
    const editor = page.locator(".settings-editor");
    await editor.locator(".setting-item-contents").first().waitFor({ timeout: 30_000 });
    const titles = async (): Promise<string[]> => (await editor.locator(".settings-toc-container .monaco-list-row").allInnerTexts())
      .map((title) => title.replace(/\s*\(\d+\)\s*$/u, "").trim());
    await waitFor("the groups of the table of contents", async () => (await titles()).includes("PlantUML"), 30_000);
    const listed = (await titles()).filter((title) => groups.some((group) => group.title === title));
    assert.deepEqual(listed, groups.map((group) => group.title), "the groups, in their order");

    fs.mkdirSync(SCREENSHOTS, { recursive: true });
    await editor.screenshot({ path: path.join(SCREENSHOTS, "work-007-settings.png") });

    // The editor draws only the rows on screen: the reader scrolls through the list.
    const rows: ListedSetting[] = [];
    const box = await editor.locator(".settings-tree-container").boundingBox();
    assert.ok(box, "the list of settings has no box");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let turn = 0; turn < 40; turn += 1) {
      for (const row of await page.evaluate(drawnSettings)) {
        if (!rows.some((known) => known.name === row.name)) rows.push(row);
      }
      if (rows.length >= expected.length) break;
      await page.mouse.wheel(0, box.height / 2);
      await pause(200);
    }
    assert.deepEqual(rows.map((row) => plain(row.name)), expected.map((setting) => plain(titleOf(setting.key))),
      `each setting in its place (read: ${rows.map((row) => row.name).join(" | ")})`);
    for (const [index, setting] of expected.entries()) {
      const row = rows[index]!;
      assert.ok(row.description !== "", `${setting.key} shows no description`);
      if (typeof setting.default === "boolean" || typeof setting.default === "number") {
        assert.equal(row.value, String(setting.default), `${setting.key} does not show its default`);
      } else if (typeof setting.default === "string") {
        assert.equal(plain(row.value), plain(setting.default), `${setting.key} does not show its default`);
      }
    }
  } finally {
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
  }
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-008#S1
async function closesAPreview(page: Page): Promise<void> {
  // A Sphinx project that enables no MyST extension: the colon fence of the document is a warning in Problems.
  const files = {
    "conf.py": 'extensions = ["myst_parser"]\nmyst_enable_extensions = []\n',
    "first.md": `# First\n\n:::{note}\nA note.\n:::\n\n${long("Body", 1500)}`,
  };
  await withFiles(files, async (folder) => {
    const document = await preview(page, folder, "first.md", "First");
    const problems = (): vscode.Diagnostic[] => vscode.languages.getDiagnostics(document.uri)
      .filter((entry) => entry.code === "myst-extension");
    await waitFor("an entry in Problems", () => problems().length === 1, 30_000);
    await typeAt(page, document, 3);
    await typeUntilPending(page);
    assert.equal(await (await studioFrame(page)).locator("[data-sphinx-preview-pending-overlay] > strong").innerText(),
      "Preview pending", "the preview is rendering");
    assert.ok(await vscode.window.tabGroups.close(tabsOf("preview")[0]!), "the preview did not close");
    await waitFor("the entry to leave Problems", () => problems().length === 0, 30_000);
    folder.write("first.md", "# First\n\n:::{note}\nAnother note.\n:::\n");
    await pause(2_000);
    assert.equal(tabsOf("preview").length, 0);
    assert.equal(problems().length, 0);
  });
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-008#S2
async function losesAndRegainsTheFolder(page: Page): Promise<void> {
  const files = {
    "docs/first.md": "# First\n\n```{include} ../shared.md\n```\n",
    "shared.md": "Words from outside the folder of the document.\n",
  };
  await withFiles(files, async (folder) => {
    await preview(page, folder, "docs/first.md", "Words from outside");
    const tab = (): string => tabsOf("preview").map((found) => found.label).join();
    const label = tab();
    const removed = vscode.workspace.workspaceFolders![1]!;
    assert.ok(vscode.workspace.updateWorkspaceFolders(1, 1), "the folder was not removed");
    try {
      await untilPage(page, "restricted reads", textOf,
        (content) => content.includes("First") && !content.includes("Words from outside"));
      assert.equal(tab(), label);
    } finally {
      await waitFor("the folder to be gone", () => (vscode.workspace.workspaceFolders?.length ?? 0) === 1);
      assert.ok(vscode.workspace.updateWorkspaceFolders(1, 0, { uri: removed.uri, name: removed.name }), "the folder was not added");
    }
    await shows(page, "Words from outside");
    assert.equal(tab(), label);
  });
}

/** Searches the workspace in the Search view and clicks the match in a file, as a reader does. */
async function clickSearchResult(page: Page, query: string, file: string): Promise<void> {
  await vscode.commands.executeCommand("workbench.action.findInFiles", { query, triggerSearch: true, isRegex: false });
  const match = page.locator(".search-view .monaco-list-row", { hasText: query }).last();
  await match.waitFor({ timeout: 30_000 });
  await match.click();
  await waitFor(`${file} to open from the search result`,
    () => vscode.window.activeTextEditor?.document.uri.fsPath.endsWith(file) === true);
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-009#S3
async function landsAJump(page: Page): Promise<void> {
  const other = long("Other", 60).replace("Paragraph 45 of Other.", ":::{dropdown} Folded section\nFound words.\n:::");
  await withFiles({ "first.md": long("First", 5), "other.md": other }, async (folder) => {
    await preview(page, folder, "first.md", "First");
    await clickSearchResult(page, "Found words", "other.md");
    const placed = (frame: Frame): Promise<boolean> => frame.locator(`${CONTENT} p`).getByText("Found words.", { exact: true })
      .evaluate((element) => {
        const box = element.getBoundingClientRect();
        return box.height > 0 && box.top > 0 && box.bottom < innerHeight;
      }, undefined, { timeout: 2_000 }).catch(() => false);
    await untilPage(page, "the section to unfold and the line to show", placed, (value) => value);
    const marked = (frame: Frame): Promise<number> => frame.locator("[data-sphinx-line-marker]").count();
    await untilPage(page, "the mark", marked, (count) => count === 1);
    const frame = await studioFrame(page);
    assert.equal(await frame.locator(".sphinx-preview-line-marker-arrow").isVisible(), true, "an arrow");
    assert.equal(await frame.locator(".sphinx-preview-line-marker").first().isVisible(), true, "a band");

    const box = await (await frame.frameElement()).boundingBox();
    assert.ok(box, "the page has no box");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -600);
    await pause(500);
    assert.equal(await marked(await studioFrame(page)), 1, "the mark stays after a scroll");
    const document = await vscode.workspace.openTextDocument(folder.uri("other.md"));
    await typeAt(page, document, 3);
    await page.keyboard.type("Edited. ");
    await untilPage(page, "the mark to go after an edit", marked, (count) => count === 0);
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  const only = process.env.STUDIO_ACCEPTANCE_PATHS?.split(",");
  const paths: ReadonlyArray<readonly [string, (page: Page) => Promise<void>]> = [
    ["work-002-s1-follow", followsTheActiveFile],
    ["work-002-s2-refresh", refreshesUnsavedText],
    ["work-003-s1-typing", updatesAsTheReaderTypes],
    ["work-003-s2-dependency", followsAFileAndASetting],
    ["work-004-s1-wait", waitsForARender],
    ["work-004-s2-source", losesAndFindsTheSource],
    ["work-005-s2-reading-line", keepsTheReadingLine],
    ["work-007-s1-settings", findsTheSettings],
    ["work-008-s1-close", closesAPreview],
    ["work-008-s2-folder", losesAndRegainsTheFolder],
    ["work-009-s3-jump", landsAJump],
  ];
  const failed: string[] = [];
  try {
    for (const [name, walk] of paths) {
      if (only && !only.some((wanted) => name.startsWith(wanted))) continue;
      try {
        await step(name, () => walk(page));
      } catch (error) {
        failed.push(`${name}: ${String(error)}`);
        console.error(`PATH FAILED ${name}`, error);
      }
    }
  } finally {
    await browser.close();
  }
  assert.deepEqual(failed, [], "paths failed");
}
