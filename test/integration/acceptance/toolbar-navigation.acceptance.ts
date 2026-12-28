/**
 * Acceptance of the toolbar and navigation use cases of the preview in a trusted window: the toolbar
 * a reader collapses, the sections they fold, the headings the sticky band and the table of contents
 * keep in sight, the links they follow, the block of the cursor and the exported page. The pane is
 * about half of the window, so a wider pane is a wider window.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Frame, Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import {
  fromReadingLine, pressToolbar, readingBlockLine, stickyBand, tocEntries, startsBelowBand, toolbarLayout,
} from "../../shared/previewPageFacts";
import { webviewFrames } from "../../shared/webviewFrames";
import { closeAllEditors, openSidePreview, setViewport, waitFor } from "../realInput/harness";
import { CONTENT, inPreview, runPaths, showsText, typeAt, untilPreview } from "./previewWalk";
import { prepareWorkbench, waitForShownPreview, waitForState, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "toolbar-navigation";
const GUIDE = "navigation-guide.md";
const COLLAPSE = "[data-sphinx-preview-toolbar-collapse]";
const ROWS = "[data-sphinx-preview-toolbar-more]";
const TOC = "data-sphinx-preview-toc-toggle";
const BACK = "data-sphinx-preview-back";
const TRAIL = "navigation-trail.md";
const OTTER = "navigation-otter.md";
const EXPORTED = "navigation-export.md";
const REPORTS = path.resolve(__dirname, "../../../../out/reports/acceptance");
/** Window widths: beside its text editor the preview pane is about half of one. */
const WIDE = 2000;
const HALF = 1400;

const paneOf = (page: Page, width: number): Promise<void> => setViewport(page, { width, height: 900 });
const paneWidth = (page: Page): Promise<number> => inPreview(page, (frame) => frame.evaluate(() => window.innerWidth));
const press = (page: Page, attribute: string): Promise<void> => inPreview(page, (frame) => pressToolbar(frame, attribute));
const click = (page: Page, selector: string): Promise<void> => inPreview(page, (frame) => frame.locator(selector).click());
const untilRoot = (page: Page, attribute: string, value: string): Promise<string | null> => untilPreview(
  page, `${attribute}="${value}"`, (frame) => frame.locator("html").getAttribute(attribute), (read) => read === value,
);
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 700));
const rowsHidden = (page: Page): Promise<boolean> => untilPreview(
  page, "rows 2 to 4 hidden", (frame) => frame.locator(ROWS).evaluate((rows) => rows.hasAttribute("hidden")), (hidden) => hidden,
);

/** The stored choice of an earlier path may have left the toolbar either way: the chevron is pressed only when needed. */
async function toolbarTo(page: Page, state: "expanded" | "collapsed"): Promise<void> {
  const shown = await inPreview(page, (frame) => frame.locator("html").getAttribute("data-sphinx-preview-toolbar-state"));
  if (shown !== state) await click(page, COLLAPSE);
  await untilRoot(page, "data-sphinx-preview-toolbar-state", state);
}

/** The same for the table of contents, whose choice is stored for the workspace too. */
async function tocTo(page: Page, state: "open" | "closed"): Promise<void> {
  const shown = await inPreview(page, (frame) => frame.locator("html").getAttribute("data-sphinx-preview-toc"));
  if (shown !== state) await press(page, TOC);
  await untilRoot(page, "data-sphinx-preview-toc", state);
}

/** True once a preview page shows the load hint: the rows of the toolbar unrolled for a moment. */
function untilHintUnrolls(page: Page): Promise<void> {
  return waitFor("the load hint to unroll the rows", async () => {
    for (const frame of webviewFrames(page.frames())) {
      try {
        if (await frame.locator("html[data-sphinx-preview-toolbar-hint]").count() > 0
          && await frame.locator(ROWS).isVisible()) return true;
      } catch {
        // A frame that goes away while it is read is not the new page.
      }
    }
    return false;
  }, 30_000);
}

/** Scrolls the preview with the wheel until the paragraph `text` starts near the top. */
async function readAt(page: Page, text: string, under = "Opening words of the guide."): Promise<void> {
  await inPreview(page, (frame) => frame.getByText(under).hover());
  await page.mouse.wheel(0, await inPreview(page, (frame) =>
    frame.getByText(text).evaluate((element) => element.getBoundingClientRect().top)) - 40);
}

const band = (page: Page, lines: number) => untilPreview(
  page, `a band of ${lines} lines`, (frame) => frame.evaluate(stickyBand), (shown) => shown.lines.length === lines,
);

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-010#S1
async function collapsesTheToolbar(page: Page): Promise<void> {
  await paneOf(page, HALF);
  await withFixturePreview(GROUP, [GUIDE], async (document) => {
    await showsText(page, "Opening words of the guide.");
    await toolbarTo(page, "expanded");
    await settle();
    assert.deepEqual(await inPreview(page, (frame) => frame.evaluate(toolbarLayout)),
      { rows: [4, 4, 4, 4], untitled: 0, outside: 0, overlapping: 0 });

    await click(page, COLLAPSE);
    await untilRoot(page, "data-sphinx-preview-toolbar-state", "collapsed");
    await rowsHidden(page);

    await closeAllEditors();
    // Watched before the preview opens: the rows are unrolled for less than a second.
    const unrolled = untilHintUnrolls(page);
    await openSidePreview(document);
    await unrolled;
    await waitForShownPreview(document);
    await rowsHidden(page);
    await untilRoot(page, "data-sphinx-preview-toolbar-state", "collapsed");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-011#S1
async function keepsASectionFolded(page: Page): Promise<void> {
  await paneOf(page, HALF);
  await withFixturePreview(GROUP, [GUIDE], async (document) => {
    await showsText(page, "Mountain note 16:");
    const chevron = () => inPreview(page, (frame) =>
      frame.locator(`${CONTENT} h2`, { hasText: "Rivers" }).locator("[data-okf-fold-toggle]").click());
    const seen = (text: string) => inPreview(page, (frame) => frame.getByText(text).first().isVisible());
    const folded = async (when: string): Promise<void> => {
      await untilPreview(page, `${when}: the section to be hidden`,
        (frame) => frame.getByText("River note 1:").isVisible(), (visible) => !visible);
      for (const inside of ["Salmon note 1:", "A level five heading"]) assert.equal(await seen(inside), false, `${when}: ${inside}`);
      assert.ok(await seen("Forest note 1:"), `${when}: the next section of the same level is shown`);
    };
    await chevron();
    await folded("after the press");

    try {
      await typeAt(page, document, document.lineCount);
      await page.keyboard.type("A line typed at the end.");
      await showsText(page, "A line typed at the end.");
      await folded("after the edit");
      await press(page, "data-sphinx-preview-refresh");
      await settle();
      await waitForShownPreview(document);
      await showsText(page, "A line typed at the end.");
      await folded("after the refresh");

      await chevron();
      await untilPreview(page, "the section to be shown",
        (frame) => frame.getByText("River note 1:").isVisible(), (visible) => visible);
      assert.ok(await seen("Salmon note 1:"));
    } finally {
      await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
      await vscode.commands.executeCommand("workbench.action.files.revert");
    }
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-013#S1
async function keepsTheSectionInTheBand(page: Page): Promise<void> {
  await paneOf(page, HALF);
  await withFixturePreview(GROUP, [GUIDE], async () => {
    await showsText(page, "Mountain note 16:");
    assert.deepEqual(await inPreview(page, (frame) => frame.evaluate(stickyBand)),
      { lines: [], shadow: false, textUnder: false });
    await readAt(page, "Spawning note 4:");
    await band(page, 3);
    await settle();
    assert.deepEqual(await inPreview(page, (frame) => frame.evaluate(stickyBand)), {
      lines: ["## Rivers", "### Salmon", "#### Spawning"], shadow: true, textUnder: true,
    });
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-013#S2
async function changesTheDepthOfTheBand(page: Page): Promise<void> {
  await paneOf(page, HALF);
  const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.preview");
  try {
    await withFixturePreview(GROUP, [GUIDE], async () => {
      await showsText(page, "Mountain note 16:");
      await readAt(page, "Salmon note 3:");
      assert.deepEqual((await band(page, 3)).lines, ["# Field guide", "## Rivers", "### Salmon"]);

      await settings.update("stickyHeadingDepth", 1, vscode.ConfigurationTarget.Global);
      assert.deepEqual((await band(page, 1)).lines, ["### Salmon"]);
    });
  } finally {
    await settings.update("stickyHeadingDepth", undefined, vscode.ConfigurationTarget.Global);
  }
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-014#S1
async function jumpsFromTheTableOfContents(page: Page): Promise<void> {
  await paneOf(page, WIDE);
  await withFixturePreview(GROUP, [GUIDE], async () => {
    await showsText(page, "Mountain note 16:");
    assert.ok(await paneWidth(page) >= 760, "the pane has room for the column");
    await tocTo(page, "closed");
    await tocTo(page, "open");
    try {
      const toc = () => inPreview(page, (frame) => frame.evaluate(tocEntries));
      const listed = await untilPreview(page, "the column and its entries", (frame) => frame.evaluate(tocEntries),
        (read) => read.visible && read.entries.length > 0);
      assert.deepEqual(listed.entries, ["Field guide", "Rivers", "Salmon", "Spawning", "Forests", "Mountains"]);

      await click(page, "[data-sphinx-preview-toc-entry] button:text-is('Forests')");
      await untilPreview(page, "the heading at the reading line", (frame) => frame.evaluate(fromReadingLine, "Forests"),
        (distance) => Math.abs(distance) <= 4);
      await settle();
      assert.equal((await toc()).current, "Forests");
    } finally {
      await tocTo(page, "closed");
    }
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-014#S2
async function showsARailInANarrowPane(page: Page): Promise<void> {
  await paneOf(page, HALF);
  await withFixturePreview(GROUP, [GUIDE], async () => {
    await showsText(page, "Mountain note 16:");
    assert.ok(await paneWidth(page) < 760, "the pane is narrow");
    await tocTo(page, "closed");
    await tocTo(page, "open");
    try {
      await untilPreview(page, "a rail with one tick per heading", (frame) =>
        frame.locator("[data-sphinx-preview-toc-rail] [data-sphinx-preview-toc-tick]").count(), (ticks) => ticks === 6);
      assert.ok(await inPreview(page, (frame) => frame.locator("[data-sphinx-preview-toc-rail]").isVisible()));
      assert.equal(await inPreview(page, (frame) => frame.locator("nav[data-sphinx-preview-toc]").isVisible()), false,
        "no column");
    } finally {
      await tocTo(page, "closed");
    }
  });
}

const contentLink = (frame: Frame, name: string) => frame.locator(`${CONTENT} a`, { hasText: name });
/** The 1-based line of the document that holds `text`. */
const lineOf = (document: vscode.TextDocument, text: string): number =>
  document.getText().split("\n").findIndex((line) => line.includes(text)) + 1;

/** Undoes what a path typed: closing the editors reverts the active one only. */
async function revert(document: vscode.TextDocument): Promise<void> {
  await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
  await vscode.commands.executeCommand("workbench.action.files.revert");
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-015#S1
async function keepsTheTextAndReturns(page: Page): Promise<void> {
  await paneOf(page, HALF);
  await withFixturePreview(GROUP, [TRAIL, OTTER], async (document) => {
    await showsText(page, "Mill note 20:");
    try {
      await readAt(page, "Mill note 20:", "The way to the");
      await settle();
      await press(page, "data-sphinx-preview-edit-toggle");
      await untilRoot(page, "data-sphinx-preview-edit-mode", "on");
      await settle();
      await inPreview(page, (frame) => frame.locator(`${CONTENT} p`, { hasText: "Mill note 24:" }).click());
      await inPreview(page, async (frame) => {
        const editor = frame.locator("[data-sphinx-preview-block-editor] textarea");
        await editor.press("End");
        await editor.pressSequentially(" Seen.");
      });
      const reading = await inPreview(page, (frame) => frame.evaluate(readingBlockLine));
      assert.ok(reading > lineOf(document, "## The mill"), "the reader is down in the document");

      // At once: the editor is still open and unsaved when the link is clicked.
      await inPreview(page, (frame) => contentLink(frame, "otter").click({ modifiers: ["ControlOrMeta"] }));
      await showsText(page, "Otters swim in the mill race");
      assert.match(document.getText(), /Mill note 24: .* Seen\./u, "the typed text is in the document");
      await untilPreview(page, "Back to be enabled", (frame) => frame.locator(`[${BACK}]`).isEnabled(), Boolean);

      await press(page, BACK);
      await showsText(page, "Mill note 24:");
      await waitForState(`line ${reading} to be selected`, () => vscode.window.visibleTextEditors.map((editor) =>
        [path.basename(editor.document.uri.fsPath), editor.selection.active.line + 1] as const),
      (editors) => editors.some(([name, line]) => name === TRAIL && line === reading));
    } finally {
      await revert(document);
    }
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-016#S1
async function namesAndOpensALinkedFile(page: Page): Promise<void> {
  await paneOf(page, HALF);
  await withFixturePreview(GROUP, [TRAIL, OTTER], async () => {
    await showsText(page, "The way to the");
    const title = () => inPreview(page, (frame) => contentLink(frame, "otter").getAttribute("title"));
    // The path is told from the workspace folder, which holds the folder of the fixture.
    assert.equal((await title())?.endsWith(OTTER) ?? false, false, "out of view, the target is not asked for");
    await readAt(page, "Mill note 22:", "The way to the");
    await untilPreview(page, "the tooltip to be the path",
      (frame) => contentLink(frame, "otter").getAttribute("title"), (read) => read?.endsWith(`/${OTTER}`) === true);

    await inPreview(page, (frame) => contentLink(frame, "otter").click());
    await showsText(page, "Otters swim in the mill race");
    await waitFor("the file to be open", () => vscode.window.tabGroups.all.some((group) => group.tabs.some((tab) =>
      tab.isActive && tab.input instanceof vscode.TabInputText && tab.input.uri.fsPath.endsWith(OTTER))));
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-016#S2
async function jumpsToALinkedHeading(page: Page): Promise<void> {
  await paneOf(page, HALF);
  await withFixturePreview(GROUP, [TRAIL, OTTER], async () => {
    await showsText(page, "Pond note 20:");
    await inPreview(page, (frame) => contentLink(frame, "pond").click());
    const atTheLine = () => untilPreview(page, "the heading at the reading line",
      (frame) => frame.evaluate(fromReadingLine, "The pond"), (distance) => Math.abs(distance) <= 4);
    await atTheLine();
    await untilPreview(page, "the band", (frame) => frame.evaluate(stickyBand), (shown) => shown.lines.length > 0);
    await settle();
    assert.equal((await inPreview(page, (frame) => frame.evaluate(stickyBand))).lines[0], "# Trail notes");
    assert.ok(await inPreview(page, (frame) =>
      frame.locator(`${CONTENT} h2`, { hasText: "The pond" }).evaluate(startsBelowBand)), "below the band");
    await atTheLine();
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-017#S2
async function outlinesTheBlockOfTheCursor(page: Page): Promise<void> {
  await paneOf(page, HALF);
  const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.preview");
  try {
    await settings.update("markEditorSelection", true, vscode.ConfigurationTarget.Global);
    await withFixturePreview(GROUP, [GUIDE], async (document) => {
      await showsText(page, "River note 3:");
      try {
        for (const note of ["River note 2:", "River note 3:"]) {
          await typeAt(page, document, lineOf(document, note));
          await page.keyboard.type("Marked. ");
          await untilPreview(page, `${note} to be outlined, alone`, (frame) =>
            frame.locator("[data-sphinx-preview-current]").evaluateAll((blocks) => blocks.map((block) =>
              ({ text: block.textContent ?? "", outline: getComputedStyle(block).outlineStyle }))),
          (blocks) => blocks.length === 1 && blocks[0]!.text.includes(note) && blocks[0]!.outline !== "none");
        }
      } finally {
        await revert(document);
      }
    });
  } finally {
    await settings.update("markEditorSelection", undefined, vscode.ConfigurationTarget.Global);
  }
}

/** Presses the theme toggle until the page is in the wanted mode: the stored choice starts anywhere. */
async function themeTo(page: Page, mode: string): Promise<void> {
  const shown = () => inPreview(page, (frame) => frame.locator("html").getAttribute("data-sphinx-preview-theme-mode"));
  for (let presses = 0; presses < 4 && await shown() !== mode; presses += 1) {
    const before = await shown();
    await press(page, "data-sphinx-preview-theme-toggle");
    await waitFor("the next theme mode", async () => await shown() !== before);
  }
  await untilRoot(page, "data-sphinx-preview-theme-mode", mode);
}

/** The path VS Code's own save dialog proposes is kept: it is beside the document. */
async function acceptSaveDialog(page: Page, name: string): Promise<void> {
  const input = page.locator(".quick-input-widget input.input").first();
  await input.waitFor({ state: "visible" });
  await waitFor(`the save dialog to propose ${name}`, async () => (await input.inputValue()).endsWith(name));
  await input.press("Enter");
}

/** The addresses the exported file names outside itself: all but `#id`, `data:` and the XML namespaces. */
function addressesOutside(html: string): string[] {
  const inside = html.replace(/base64,[A-Za-z0-9+/=]+/gu, "base64,");
  const attribute = /\s(?:src|srcset|href|xlink:href|poster|data|background|action|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/giu;
  const named = [...inside.matchAll(/<[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/giu)].flatMap(([tag]) =>
    [...tag.matchAll(attribute)].map((match) => match[1] ?? match[2] ?? match[3] ?? ""));
  const styled = [...inside.matchAll(/(?:url\(|@import\s)\s*["']?([^"')\s;]*)/giu)].map((match) => match[1]!);
  const absolute = (inside.match(/[a-z][a-z\d+.-]*:\/\/[^\s"'<>)]*/giu) ?? [])
    .filter((address) => !address.startsWith("http://www.w3.org/"));
  return [...named, ...styled].filter((address) => !/^(?:#|data:)/iu.test(address)).concat(absolute);
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-018#S1
async function exportsThePageAsRead(page: Page): Promise<void> {
  await paneOf(page, HALF);
  const files = vscode.workspace.getConfiguration("files");
  try {
    // VS Code's own save dialog, inside the window, not the system one.
    await files.update("simpleDialog.enable", true, vscode.ConfigurationTarget.Global);
    await withFixturePreview(GROUP, [EXPORTED, "navigation-mark.svg"], async (document) => {
      await showsText(page, "Each count was made at dawn");
      await inPreview(page, (frame) => frame.locator(`${CONTENT} mark[data-okf-comment-thread]`).waitFor());
      await themeTo(page, "dark");
      await press(page, "data-sphinx-preview-width-toggle");
      await settle();
      await inPreview(page, (frame) =>
        frame.locator(`${CONTENT} h2`, { hasText: "Method" }).locator("[data-okf-fold-toggle]").click());
      await untilPreview(page, "the section to be folded",
        (frame) => frame.getByText("Each count was made").isVisible(), (visible) => !visible);
      const width = await inPreview(page, (frame) => frame.locator("html").getAttribute("data-sphinx-preview-width"));
      assert.ok(width, "a width mode is chosen");

      const written = path.join(path.dirname(document.uri.fsPath), "navigation-export.html");
      await press(page, "data-sphinx-preview-export");
      await acceptSaveDialog(page, "navigation-export.html");
      await waitFor("the file to be written",
        () => fs.existsSync(written) && fs.readFileSync(written, "utf8").includes("</html>"), 30_000);
      const exported = fs.readFileSync(written, "utf8");
      // Kept for the job's upload: the fixture folder is removed after the path.
      fs.mkdirSync(REPORTS, { recursive: true });
      fs.writeFileSync(path.join(REPORTS, "preview-018-export.html"), exported);

      const root = /<html\b[^>]*>/u.exec(exported)?.[0] ?? "";
      assert.match(root, /data-sphinx-preview-theme-mode="dark"/u);
      assert.ok(root.includes(`data-sphinx-preview-width="${width}"`), `the width: ${root}`);
      assert.match(exported, /<style data-studio-export-preview>/u);
      assert.match(exported, /<img[^>]+src="data:image\/svg\+xml;base64,/u);
      assert.doesNotMatch(exported, /<script/iu);
      assert.deepEqual(addressesOutside(exported), [], "no address outside the file");
      const body = exported.slice(exported.indexOf("<body"));
      assert.match(body, /twelve herons/u);
      assert.doesNotMatch(/<p\b([^>]*)>Each count was made/u.exec(body)?.[1] ?? "no paragraph",
        /hidden|no paragraph/u, "the folded section is open");
      assert.doesNotMatch(body, /Count them again|data-okf-comment/u, "no comment");
      assert.doesNotMatch(body, /<(button|input|textarea|select)\b|\scontenteditable=/u, "no control");
      // Encoded images aside, so that no run of their letters passes for a name.
      const readable = exported.replace(/base64,[A-Za-z0-9+/=]+/gu, "").replaceAll("\\", "/").toLowerCase();
      const home = os.homedir().replaceAll("\\", "/").toLowerCase();
      assert.ok(!readable.includes(home), "the exported file holds no home folder");
      assert.ok(!readable.split(/[^\p{L}\p{N}]+/u).includes(os.userInfo().username.toLowerCase()), "nor a user name");
    });
  } finally {
    await files.update("simpleDialog.enable", undefined, vscode.ConfigurationTarget.Global);
  }
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await runPaths(page, [
      ["preview-010-s1-toolbar", collapsesTheToolbar],
      ["preview-011-s1-fold", keepsASectionFolded],
      ["preview-013-s1-band", keepsTheSectionInTheBand],
      ["preview-013-s2-depth", changesTheDepthOfTheBand],
      ["preview-014-s1-toc", jumpsFromTheTableOfContents],
      ["preview-014-s2-rail", showsARailInANarrowPane],
      ["preview-015-s1-link", keepsTheTextAndReturns],
      ["preview-016-s1-tooltip", namesAndOpensALinkedFile],
      ["preview-016-s2-heading", jumpsToALinkedHeading],
      ["preview-017-s2-outline", outlinesTheBlockOfTheCursor],
      ["preview-018-s1-export", exportsThePageAsRead],
    ]);
  } finally {
    await setViewport(page, { width: 1400, height: 900 });
    await browser.close();
  }
}
