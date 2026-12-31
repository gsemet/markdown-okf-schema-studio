import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { chromium, type Browser, type Frame, type Page } from "playwright-core";
import * as vscode from "vscode";

import {
  COMMAND_ID,
  disposeActivePreviewForTests,
  getActivePreviewForTests,
  storedEditModeForTests,
  storeWorkspaceChoicesForTests,
} from "./extensionApi";
import { E2E_REPORT_ROOT } from "../reportPaths";
import { pinStoredWorkspaceChoices } from "./storedChoices";
import { ensureTestWindowFocused, waitForActiveSourceEditor } from "./windowFocus";
import { setViewport } from "./realWindowViewport";

/** The errors of a read or an action on a preview frame that the webview replaced meanwhile. */
const REPLACED_FRAME =
  /frame.*detach|execution context was destroyed|cannot find context with specified id|no visible Studio webview frame/iu;

async function waitFor(
  description: string,
  predicate: () => boolean | Promise<boolean>,
  timeoutMs = 15_000,
  explain?: () => Promise<string>,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lost = "";
  while (Date.now() < deadline) {
    try {
      if (await predicate()) return;
    } catch (error) {
      // The webview may replace its frame while it is read or acted on: try again until the deadline.
      if (!REPLACED_FRAME.test(String(error))) throw error;
      lost = ` Last frame error: ${String(error)}`;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${description}.${lost}${explain ? ` State: ${await explain()}` : ""}`);
}

/** The first Studio webview frame that is showing now (the page may re-render between steps). */
async function liveFrame(page: Page): Promise<Frame> {
  for (const frame of page.frames()) {
    try {
      if (await frame.locator("#sphinx-myst-preview-content").count() === 0) continue;
      if (await (await frame.frameElement()).isVisible()) return frame;
    } catch {
      // a frame that detaches while it is probed is not the live one
    }
  }
  throw new Error("no visible Studio webview frame");
}

/**
 * One read or action on the live frame, again on a fresh one when the webview replaced it meanwhile.
 * No caller keeps a frame from one step to the next. An input already sent may be sent again on the
 * fresh page, and the run can still pass.
 */
async function onLiveFrame<T>(page: Page, use: (live: Frame) => Promise<T>, timeoutMs?: number): Promise<T> {
  let done: { value: T } | undefined;
  await waitFor("a Studio webview frame that stays", async () => {
    done = { value: await use(await liveFrame(page)) };
    return true;
  }, timeoutMs);
  return done!.value;
}

/**
 * Text between the top of the folded section and its match, so that the match, once unfolded, is more
 * than one window below the top of the page. None of it holds "studio" or "gem".
 */
const FILLER = Array.from({ length: 30 }, (_, index) => [`Field entry ${index + 1}: the river ran low all morning.`, ""]).flat();

const SOURCE = [
  "# Studio field notes", "",
  "The Studio preview shows the rendered page, and the studio keeps the source untouched.", "",
  ":::{note}",
  "Admonitions are searched too: the note mentions the Studio once more.",
  ":::", "",
  "| Item | Remark |",
  "| --- | --- |",
  "| One | the studio table cell |",
  "| Two | nothing here |", "",
  "## Details", "",
  ...FILLER,
  "A hidden gem lives in this section, next to a [studio link](https://example.com/studio).", "",
  "Inline math $studio + 1$ is not replaceable from the preview.", "",
  "A st**udio** split by markup is not replaceable either.", "",
  "## Closing", "",
  "Last words about the Studio.", "",
].join("\n");

/** Three "zebra", each more than one window below the one before it (CR 679). */
const ZEBRAS = [
  "# Replace", "",
  "zebra one.", "",
  ...FILLER,
  "zebra two.", "",
  ...FILLER,
  "zebra three.", "",
  ...FILLER,
].join("\n");

const DARK_THEME = "Default Dark Modern";
const LIGHT_THEME = "Default Light Modern";

/**
 * CR 144: find and replace in the preview, in a real VS Code window. `STUDIO_FIND_PHASE=before`
 * only takes the screenshots (on the code that has no find bar), anything else runs the checks and
 * takes the "after" screenshots into `STUDIO_FIND_SHOTS` (default: the e2e report folder).
 */
// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-012#S1
export async function run(): Promise<void> {
  assert.ok(process.env.STUDIO_CDP_PORT, "the trusted suite must expose a loopback CDP port");
  await vscode.extensions.getExtension("GaetanSemet.markdown-okf-schema-studio")?.activate();
  await ensureTestWindowFocused();
  const browser: Browser = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.STUDIO_CDP_PORT}`);
  try {
    const page = browser.contexts()[0]?.pages().find((candidate) => candidate.url().includes("workbench"));
    assert.ok(page, "the VS Code workbench is attached");
    await scenarioFindInPreview(page, {
      before: process.env.STUDIO_FIND_PHASE === "before",
      shotDirectory: process.env.STUDIO_FIND_SHOTS ?? path.join(E2E_REPORT_ROOT, "find-in-preview"),
    });
  } finally {
    await browser.close();
  }
}

export interface FindScenarioOptions {
  /** Only the screenshots, on the code that has no find bar (no check). */
  before?: boolean;
  /** Where the screenshots go; none when undefined (the stress rounds). */
  shotDirectory?: string;
}

/**
 * The find scenario on the workbench `page`: cream then dark, with find, match case, a folded
 * section and replace all. The stress plan repeats it (`find-in-preview`, CI rule 12), so it leaves
 * the window as it found it: viewport, colour theme, stored choices and stored edit mode restored,
 * no open editor, the temporary folder removed. Every wait is on a reported state.
 */
export async function scenarioFindInPreview(page: Page, options: FindScenarioOptions = {}): Promise<void> {
  const before = options.before === true;
  const shotDirectory = options.shotDirectory;
  const extensionRoot = path.resolve(__dirname, "../../..");
  if (shotDirectory !== undefined) fs.mkdirSync(shotDirectory, { recursive: true });
  const viewport = page.viewportSize();
  const editModeBefore = storedEditModeForTests();
  const directory = fs.mkdtempSync(path.join(extensionRoot, "test", "integration", "fixtures", "find-e2e-"));
  const filePath = path.join(directory, "field-notes.md");
  fs.writeFileSync(filePath, SOURCE);
  const workbench = vscode.workspace.getConfiguration("workbench");
  const originalTheme = workbench.inspect<string>("colorTheme")?.workspaceValue;
  const notes = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
  const find = process.platform === "darwin" ? "Meta+F" : "Control+F";
  const shoot = async (name: string): Promise<void> => {
    if (shotDirectory === undefined) return;
    await page.mouse.move(5, 5);
    await page.screenshot({ path: path.join(shotDirectory, `${before ? "before" : "after"}-${name}.png`) });
  };
  const openPreview = async (mode: "cream" | "dark", hostTheme: string, shown = notes): Promise<void> => {
    await storeWorkspaceChoicesForTests({ previewThemeMode: mode, toolbarCollapsed: false, paletteMode: "myst" });
    await workbench.update("colorTheme", hostTheme, vscode.ConfigurationTarget.Workspace);
    await setViewport(page, { width: 1100, height: 760 });
    await vscode.commands.executeCommand("workbench.action.closeSidebar");
    await vscode.commands.executeCommand("workbench.action.closeAuxiliaryBar");
    await vscode.window.showTextDocument(shown, vscode.ViewColumn.One);
    await waitForActiveSourceEditor(shown);
    await vscode.commands.executeCommand(COMMAND_ID);
    await settle("the rendered preview", async () => {
      const preview = getActivePreviewForTests();
      if (preview?.documentUri !== shown.uri.toString() || preview.phase !== "ready") return false;
      const frame = await liveFrame(page).catch(() => undefined);
      return frame !== undefined && await frame.locator("html").getAttribute("data-sphinx-preview-theme-mode") === mode;
    }, 30_000);
  };
  const closePreview = async (): Promise<void> => {
    disposeActivePreviewForTests();
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
  };
  // CR 169: what the host and the page hold when a step times out, so a heavy run explains itself:
  // the edit mode, an open (or loading) editor, the focused element, the element under the title's
  // centre (the test's click target), the find field and replace toggle, the table menu's box if
  // one exists, and the tail of the page's editor trace. The host's `pageEditorOpen` stays true after
  // an editor closed unchanged (Escape posts nothing) until the host next asks the page about it, so
  // it alone does not mean an editor is open: the page fields say that.
  const pageState = async (): Promise<string> => {
    const preview = getActivePreviewForTests();
    const host = {
      storedEditMode: storedEditModeForTests(), blockEditOpen: preview?.blockEditOpen,
      pageEditorOpen: preview?.pageEditorOpen, htmlAssignments: preview?.htmlAssignments,
    };
    const view = await onLiveFrame(page, (live) => live.evaluate(() => {
      const name = (element: Element | null | undefined): string => {
        if (!element) return "none";
        const data = Array.from(element.attributes).filter((attribute) => attribute.name.startsWith("data-"))
          .slice(0, 3).map((attribute) => `[${attribute.name}]`).join("");
        return `${element.tagName.toLowerCase()}${data}:${(element.textContent ?? "").trim().slice(0, 24)}`;
      };
      const root = document.documentElement;
      const title = document.querySelector("#sphinx-myst-preview-content h1")?.getBoundingClientRect();
      const menu = document.querySelector(".sphinx-preview-table-menu")?.getBoundingClientRect();
      const toggle = document.querySelector("[data-find-toggle-replace]");
      const diagnostics = (window as unknown as { __studioDiagnostics?: { trace(): unknown[] } }).__studioDiagnostics;
      return {
        editMode: root.getAttribute("data-sphinx-preview-edit-mode"),
        blockEditing: root.hasAttribute("data-sphinx-preview-block-editing"),
        editors: document.querySelectorAll("[data-sphinx-preview-block-editor]").length,
        editing: name(document.querySelector("[data-sphinx-preview-editing], [data-sphinx-preview-table-cell-selected]")),
        active: name(document.activeElement),
        pageFocus: document.hasFocus(),
        titleHit: title ? name(document.elementFromPoint(title.x + title.width / 2, title.y + title.height / 2)) : "no title",
        findInput: document.querySelector<HTMLInputElement>("[data-find-input]")?.value,
        findCount: document.querySelector("[data-find-count]")?.textContent,
        replaceToggle: toggle ? `${toggle.getAttribute("aria-disabled") ?? "enabled"} ${toggle.getAttribute("title")}` : "none",
        tableMenu: menu ? { x: menu.x, y: menu.y, width: menu.width, height: menu.height } : null,
        trace: diagnostics?.trace().slice(-12),
      };
    }), 2_000).catch((error: unknown) => `unreadable: ${String(error)}`);
    return JSON.stringify({ host, page: view });
  };
  const settle = (description: string, predicate: () => boolean | Promise<boolean>, timeoutMs?: number): Promise<void> =>
    waitFor(description, predicate, timeoutMs, pageState);
  const click = (selector: string): Promise<void> => onLiveFrame(page, (live) => live.locator(selector).click());
  const clickTitle = (): Promise<void> => onLiveFrame(page, (live) => live.locator("h1").first().click());
  const fill = (selector: string, value: string): Promise<void> =>
    onLiveFrame(page, (live) => live.locator(selector).fill(value));
  const setEditMode = async (mode: "on" | "off"): Promise<void> => {
    // The mode is read and the toggle clicked on one frame, only when needed: a retry cannot undo it.
    await onLiveFrame(page, async (live) => {
      if (await live.locator("html").getAttribute("data-sphinx-preview-edit-mode") !== mode) {
        await live.locator("[data-sphinx-preview-edit-toggle]").click();
      }
    });
    await settle(`edit mode ${mode}`, async () =>
      await (await liveFrame(page)).locator("html").getAttribute("data-sphinx-preview-edit-mode") === mode);
  };
  // CR 169: this test may run in edit mode (a document opens in preview mode, but an earlier step can
  // have turned it on), where a click on the title opens its block editor. That editor gets its source
  // after a round trip to the host and takes the focus when it does: a Cmd/Ctrl+F pressed before then
  // opened the find bar, the late editor took the focus back (the search text went into the
  // Markdown source) and stayed open (replace refused "Save or cancel the open edit"). The click
  // now waits for the editor to hold the focus and closes it with Escape (nothing changed, nothing
  // saved): the frame keeps the keyboard focus and no editor is open or on its way.
  const focusPageWithoutEdit = async (): Promise<void> => {
    await setEditMode("on");
    await clickTitle();
    await settle("the title's block editor to hold the focus", async () => await (await liveFrame(page)).evaluate(() =>
      document.hasFocus() && document.activeElement?.tagName === "TEXTAREA"
      && document.activeElement.closest("[data-sphinx-preview-block-editor]") !== null));
    await page.keyboard.press("Escape");
    await settle("the block editor to close, the frame keeping the focus", async () => await (await liveFrame(page)).evaluate(() =>
      document.hasFocus() && !document.documentElement.hasAttribute("data-sphinx-preview-block-editing")
      && document.querySelector("[data-sphinx-preview-block-editor]") === null));
  };
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S2
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S3
  // CR 196: Cmd/Ctrl+F with the focus in a block editor's text box, the query typed at once. The
  // page takes the key and opens the bar without waiting for the host: every typed key ends in the
  // query, none in the text box, and the Markdown is unchanged (the unchanged editor closes when
  // its text box loses the focus to the find field).
  const findFromBlockEditor = async (): Promise<void> => {
    await setEditMode("on");
    await clickTitle();
    await settle("the title's block editor to hold the focus", async () => await (await liveFrame(page)).evaluate(() =>
      document.hasFocus() && document.activeElement?.tagName === "TEXTAREA"
      && document.activeElement.closest("[data-sphinx-preview-block-editor]") !== null));
    await page.keyboard.press(find);
    await page.keyboard.type("studio");
    await settle("the typed query in the find field", async () => await (await liveFrame(page)).evaluate(() =>
      document.activeElement?.hasAttribute("data-find-input") === true
      && (document.activeElement as HTMLInputElement).value === "studio"));
    await settle("the unchanged block editor to close", async () => await (await liveFrame(page)).evaluate(() =>
      document.querySelector("[data-sphinx-preview-block-editor]") === null));
    // A late host find command for the same key changes nothing: the query is kept.
    await new Promise<void>((resolve) => setTimeout(resolve, 300));
    const after = await onLiveFrame(page, (live) => live.evaluate(() => ({
      query: document.querySelector<HTMLInputElement>("[data-find-input]")?.value,
      focused: document.activeElement?.hasAttribute("data-find-input") === true,
      bars: document.querySelectorAll("[data-sphinx-preview-find]").length,
    })));
    assert.deepEqual(after, { query: "studio", focused: true, bars: 1 }, `find bar after the key; state: ${await pageState()}`);
    assert.equal(notes.getText(), SOURCE, "the Markdown is unchanged: no typed key reached it");
    await page.keyboard.press("Escape");
    await settle("the bar to close", async () =>
      !(await (await liveFrame(page)).locator("[data-sphinx-preview-find]").isVisible()));
  };
  const assertReplaceAllowed = async (): Promise<void> => {
    const disabled = await onLiveFrame(page, (live) => live.locator("[data-find-toggle-replace]").getAttribute("aria-disabled"));
    assert.equal(disabled, null, `the replace toggle is enabled; state: ${await pageState()}`);
  };
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S8
  // CR 679: with the text editor beside the preview, Replace shows the next match, more than one
  // window further down, and so does a Replace by the same text, which writes nothing. The preview
  // leads (the anchor is on by default), so the text editor follows to that match.
  const replaceThenNextMatch = async (): Promise<void> => {
    const zebraPath = path.join(directory, "zebras.md");
    fs.writeFileSync(zebraPath, ZEBRAS);
    const zebras = await vscode.workspace.openTextDocument(vscode.Uri.file(zebraPath));
    const shown = (): Promise<{ count: string; paragraph: string; inWindow: boolean }> =>
      onLiveFrame(page, (live) => live.evaluate(() => {
        const range = Array.from(CSS.highlights.get("studio-find-current") ?? [])[0] as Range | undefined;
        const box = range?.getBoundingClientRect();
        return {
          count: document.querySelector("[data-find-count]")?.textContent ?? "",
          paragraph: range?.startContainer.textContent ?? "",
          inWindow: box !== undefined && box.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight,
        };
      }));
    const shows = async (count: string, paragraph: string): Promise<void> => {
      const expected = { count, paragraph, inWindow: true };
      const matches = async (): Promise<boolean> => JSON.stringify(await shown()) === JSON.stringify(expected);
      await waitFor(`${count} on "${paragraph}" in the window`, matches, 15_000, async () => JSON.stringify(await shown()));
      // The content update that follows a replacement does not take the page back.
      await new Promise<void>((resolve) => setTimeout(resolve, 500));
      assert.deepEqual(await shown(), expected);
    };
    const editorShows = (paragraph: string): boolean => {
      const line = new vscode.Position(ZEBRAS.split("\n").indexOf(paragraph), 0);
      return vscode.window.visibleTextEditors.some((editor) => editor.document.uri.toString() === zebras.uri.toString()
        && editor.visibleRanges.some((range) => range.contains(line)));
    };
    const editorReaches = (paragraph: string): Promise<void> => waitFor(`the text editor on "${paragraph}"`,
      () => editorShows(paragraph), 15_000, async () => JSON.stringify(vscode.window.visibleTextEditors.map((editor) =>
        ({ path: editor.document.uri.path, ranges: editor.visibleRanges.map((range) => [range.start.line, range.end.line]) }))));
    try {
      await openPreview("cream", LIGHT_THEME, zebras);
      await focusPageWithoutEdit();
      // The reader has read the page: it has a reading place, which the next render starts from.
      await onLiveFrame(page, (live) => live.evaluate(() => new Promise<void>((resolve) => {
        window.scrollTo(0, 200);
        setTimeout(() => { window.scrollTo(0, 0); setTimeout(resolve, 400); }, 400);
      })));
      await page.keyboard.press(find);
      await settle("the find bar", async () =>
        await (await liveFrame(page)).locator("[data-sphinx-preview-find]").isVisible());
      await page.keyboard.type("zebra");
      await shows("1 of 3", "zebra one.");
      assert.equal(editorShows("zebra two."), false, "the next match starts out of the text editor's view");
      await click("[data-find-toggle-replace]");
      await fill("[data-find-replace-input]", "horse");
      await onLiveFrame(page, (live) => live.locator("[data-find-replace-input]").press("Enter"));
      const replaced = ZEBRAS.replace("zebra one.", "horse one.");
      await settle("the document to change", () => zebras.getText() === replaced);
      await shows("1 of 2", "zebra two.");
      await editorReaches("zebra two.");
      assert.equal(editorShows("zebra three."), false, "the match after it is out of the text editor's view");
      const version = zebras.version;
      await fill("[data-find-replace-input]", "zebra");
      await click("[data-find-replace]");
      await shows("2 of 2", "zebra three.");
      await editorReaches("zebra three.");
      assert.equal(zebras.getText(), replaced, "a Replace by the same text leaves the document as it is");
      assert.equal(zebras.version, version, "and writes nothing");
    } finally {
      disposeActivePreviewForTests();
      await vscode.window.showTextDocument(zebras, vscode.ViewColumn.One);
      await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
      await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    }
  };
  try {
    // Cream: the find bar over the page.
    await openPreview("cream", LIGHT_THEME);
    if (before) await clickTitle();
    else await focusPageWithoutEdit();
    await settle("the preview frame to hold the keyboard focus", async () =>
      await (await liveFrame(page)).evaluate(() => document.hasFocus()));
    await page.keyboard.press(find);
    if (before) {
      await new Promise<void>((resolve) => setTimeout(resolve, 600));
      await page.keyboard.type("studio");
      await new Promise<void>((resolve) => setTimeout(resolve, 600));
      await shoot("cream-find");
      await closePreview();
      await openPreview("dark", DARK_THEME);
      await clickTitle();
      await page.keyboard.press(find);
      await page.keyboard.type("studio");
      await new Promise<void>((resolve) => setTimeout(resolve, 600));
      await shoot("dark-find");
      return;
    }

    const bar = (live: Frame) => live.locator("[data-sphinx-preview-find]");
    const findFieldFocused = async (): Promise<boolean> =>
      await (await liveFrame(page)).evaluate(() => document.activeElement?.hasAttribute("data-find-input") === true);
    await settle("the find bar", async () => await bar(await liveFrame(page)).isVisible());
    await settle("the find field to hold the focus", findFieldFocused);
    await page.keyboard.type("studio");
    const count = async (): Promise<string> =>
      (await onLiveFrame(page, (live) => live.locator("[data-find-count]").textContent())) ?? "";
    // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S1
    // Headline, paragraph x2, admonition, table, link, math, last words: "studio" in any case.
    await settle("the match count", async () => /^1 of \d+$/u.test(await count()));
    const total = Number((await count()).split(" of ")[1]);
    assert.ok(total >= 7, `matches in rendered text (tables, admonitions, links): ${total}`);
    assert.equal(await onLiveFrame(page, (live) => live.evaluate(() => CSS.highlights.get("studio-find")?.size ?? 0)), total);
    await page.keyboard.press("Enter");
    assert.equal(await count(), `2 of ${total}`);
    await page.keyboard.press("Shift+Enter");
    assert.equal(await count(), `1 of ${total}`);
    await shoot("cream-find");

    // The native find of VS Code did not open; the source is unchanged.
    assert.equal(await page.locator(".webview-find-widget:visible").count(), 0, "the native webview find stayed closed");
    assert.equal(notes.getText(), SOURCE);

    // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S5
    // Match case narrows the matches; Escape closes the bar.
    await click("[data-find-case]");
    await settle("a narrower count", async () => Number((await count()).split(" of ")[1]) < total);
    await click("[data-find-case]");
    await page.keyboard.press("Escape");
    await settle("the bar to close", async () => !(await bar(await liveFrame(page)).isVisible()));

    // A match inside a folded section unfolds it and is brought into the window. Typed up to
    // "ge", the query matches "page" above the section; the last letter is the one that goes there.
    // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
    // @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
    await onLiveFrame(page, (live) => live.locator("h2", { hasText: "Details" }).locator("[data-okf-fold-toggle]").click());
    await settle("the section to fold", async () =>
      await (await liveFrame(page)).locator("h2", { hasText: "Details" }).getAttribute("data-okf-fold") === "closed");
    await page.keyboard.press(find);
    await page.keyboard.type("gem");
    await settle("the section to unfold", async () =>
      await (await liveFrame(page)).locator("h2", { hasText: "Details" }).getAttribute("data-okf-fold") === "open");
    assert.equal(await count(), "1 of 1");
    const matchBox = (): Promise<{ top: number; bottom: number; document: number; window: number }> =>
      onLiveFrame(page, (live) => live.evaluate(() => {
        const box = (Array.from(CSS.highlights.get("studio-find-current") ?? [])[0] as Range).getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, document: box.top + window.scrollY, window: window.innerHeight };
      }));
    // Read once the page has drawn past the settling pass of the unfolding: a scroll taken back by it
    // leaves the match far below the window.
    await onLiveFrame(page, (live) => live.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 500))));
    const match = await matchBox();
    assert.ok(match.document > 760, `the match is more than a window below the top: ${JSON.stringify(match)}`);
    assert.ok(match.top >= 0 && match.bottom <= match.window,
      `the match of the folded section is in the window: ${JSON.stringify(match)}`);

    // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S1
    // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S6
    // Replace all: the matched spans only, one undo step. The link label is replaced and its target
    // kept; a match split by markup is skipped (the math is no searchable text: KaTeX's output is
    // hidden from the find index).
    await fill("[data-find-input]", "studio");
    await click("[data-find-case]");
    await assertReplaceAllowed();
    await click("[data-find-toggle-replace]");
    await fill("[data-find-replace-input]", "atelier");
    await shoot("cream-replace");
    await click("[data-find-replace-all]");
    await settle("the document to change", () => notes.getText() !== SOURCE);
    const replaced = SOURCE
      .replace("and the studio keeps", "and the atelier keeps")
      .replace("the studio table cell", "the atelier table cell")
      .replace("[studio link]", "[atelier link]");
    assert.equal(notes.getText(), replaced);
    assert.match(notes.getText(), /\[atelier link\]\(https:\/\/example\.com\/studio\)/u, "the link target is kept");
    // The host answers after it applied the edit, so the note holds "Replacing..." until then.
    const readNote = async (): Promise<string> =>
      await (await liveFrame(page)).locator("[data-find-note]").textContent() ?? "";
    let note = "";
    await settle("the host's final replace answer in the find note", async () => {
      note = await readNote();
      return note !== "" && !/^Replacing/u.test(note);
    }).catch((error: unknown) => {
      throw new Error(`${String(error)} (note: ${JSON.stringify(note)}, document: ${JSON.stringify(notes.getText())})`);
    });
    assert.match(note, /cannot be replaced from the preview/u);
    assert.equal(note, "Replaced 3 matches; 1 match cannot be replaced from the preview");
    await vscode.window.showTextDocument(notes, vscode.ViewColumn.One);
    await waitForActiveSourceEditor(notes);
    await vscode.commands.executeCommand("undo");
    await settle("one undo step to restore the source", () => notes.getText() === SOURCE);
    await closePreview();
    await replaceThenNextMatch();

    // Dark.
    await openPreview("dark", DARK_THEME);
    await findFromBlockEditor();
    await focusPageWithoutEdit();
    await page.keyboard.press(find);
    await settle("the find bar", async () => await bar(await liveFrame(page)).isVisible());
    await settle("the find field to hold the focus", findFieldFocused);
    await page.keyboard.type("studio");
    await settle("the match count", async () => /^1 of \d+$/u.test(await count()));
    await assertReplaceAllowed();
    await click("[data-find-toggle-replace]");
    await fill("[data-find-replace-input]", "atelier");
    await shoot("dark-find");

    // Leave the window as found: the bar closed (nothing replaced), and edit mode off again when it
    // was not on before, so the next stress scenario starts as usual.
    await page.keyboard.press("Escape");
    await settle("the bar to close", async () => !(await bar(await liveFrame(page)).isVisible()));
    assert.equal(notes.getText(), SOURCE, "the replace typed in the dark preview was not applied");
    if (editModeBefore !== true) {
      const mode = await onLiveFrame(page, (live) => live.locator("html").getAttribute("data-sphinx-preview-edit-mode"));
      assert.equal(mode, "on", "edit mode is still on before it is turned off");
      await setEditMode("off");
    }
  } finally {
    disposeActivePreviewForTests();
    await pinStoredWorkspaceChoices();
    await workbench.update("colorTheme", originalTheme, vscode.ConfigurationTarget.Workspace);
    await vscode.window.showTextDocument(notes, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
    if (viewport !== null) await setViewport(page, viewport);
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
