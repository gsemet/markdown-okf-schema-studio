/**
 * Requirement test of the right margin of a code block in a real browser: whatever the horizontal
 * scroll position, nothing of a line is drawn within 1em of the block's right border, and at the end
 * of the scroll the longest line stops 1em before it. The page is the real preview (render pipeline,
 * shipped stylesheet, page runtime built from `src/`) in a 460 px pane, the code in the pinned KaTeX
 * typewriter face (`pinnedFont.ts`), with real scroll bars. One page per cell of the code block
 * settings (dark background, line numbers), in Margin and Auto width. "Drawn" is read from the
 * pixels: the rectangles of a range ignore what covers the text. Skipped, with a message, when no
 * Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job): a Chromium that
 * cannot start then fails the tests with the launch error.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { chromium, type Browser, type Page } from "playwright-core";

import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { launch } from "./chromiumPage";
import { pinTestFonts } from "./pinnedFont";
import { waitForWidthMode, watchPage, writePageFile } from "./pageWait";
import { colourAt, readPng, sameColour, type Colour } from "./pngPixels";
import { pageRuntimeScript } from "./runtimeHarness";
import { pageText } from "../../src/core/preview/pageParts";

const PANE = 460;
/** The inset of the Copy button from the block's top-right corner (`installCodeCopy`). */
const COPY_INSET = 6;
/** The font size of a code block in the default theme, in px: the margin it keeps (1em). */
const EM = 12.88;

/** The block kinds of SwRS-MDOKFSTUDIO-GFM-008 S6. `diff` is the dark or the light diff block of its cell. */
const KINDS = ["plain", "numbered", "diff", "emphasized", "filenamed", "captioned", "listed", "admonished"] as const;
type Kind = typeof KINDS[number];

const long = (kind: Kind, start = ""): string => `${start}${kind}_start ${"abcdefghi ".repeat(12)}${kind}_end`;

const MARKDOWN = [
  // Room above the first block, so that no block lies under the floating toolbar.
  "# Code", "", ...Array.from({ length: 6 }, (_, index) => `Paragraph ${index + 1}.\n`),
  "```text", long("plain"), "```", "",
  "```python", long("numbered"), "done", "```", "",
  "```diff", long("diff", "+"), long("diff", "-"), long("diff", " "), "```", "",
  "```{code-block} python", ":emphasize-lines: 1", "", long("emphasized"), "done", "```", "",
  // A name wider than the pane: above a line that scrolls, it too goes under the margin.
  "```{code-block} python", `:filename: ${"a very long module name ".repeat(4)}.py`, "", long("filenamed"), "done", "```", "",
  "```{code-block} text", ":caption: A caption", "", long("captioned"), "```", "",
  "1. An item of a list", "",
  "   ```text", `   ${long("listed")}`, "   ```", "",
  "````{note}", "```text", long("admonished"), "```", "````", "",
].join("\n");

interface Cell { readonly darkBackground: boolean; readonly lineNumbers: boolean }

/** The error of the last Chromium launch that failed, kept for the message of a required Chromium. */
let launchError: unknown;

/** Renders `markdown`, opens its preview page with the settings of `cell` and gives it to `body`. */
async function withPage(
  t: TestContext, markdown: string, cell: Cell, body: (page: Page) => Promise<void>,
): Promise<void> {
  let browser: Browser;
  try {
    // Headless Chromium hides scroll bars by default; the margin must hold with the bar the reader has.
    browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  } catch (error) {
    launchError = error;
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") {
      throw new Error(`Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start: ${
        launchError instanceof Error ? launchError.message : String(launchError)}`);
    }
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "code-margin-")));
  try {
    const workspace = path.join(root, "workspace");
    fs.mkdirSync(workspace, { recursive: true });
    const documentPath = path.join(workspace, "code.md");
    fs.writeFileSync(documentPath, markdown);
    fs.mkdirSync(path.join(root, "out", "bundle"), { recursive: true });
    fs.writeFileSync(path.join(root, "out", "bundle", "preview.js"), pageRuntimeScript());
    const rendered = await renderPreviewDocument({
      files: createNodeFileSystem(),
      document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
      workspaceRoot: workspace,
      requestId: 1,
      isWorkspaceTrusted: () => true,
      plantUmlEngine: "builtin",
    });
    const assets = fakeAssetResolver({ cspSource: "file:", url: (filePath) => pathToFileURL(filePath).href, extensionRoot: root });
    const bundle = { ...assets, bundleUri: (...segments: string[]) => (segments[0] === "preview.js" ? assets.bundleUri(...segments) : undefined) };
    const context = {
      activeSourceFile: documentPath,
      documentId: pathToFileURL(documentPath).toString(),
      revision: 1,
      requestId: 1,
      previewThemeMode: "current" as const,
      initialViewPreferences: {
        zoom: 100, widthMode: "margin" as const, toc: false, incomingChanges: true, comments: true, toolbarCollapsed: true,
      },
      "codeBlocks.darkBackground": cell.darkBackground,
      "codeBlocks.lineNumbers": cell.lineNumbers,
    };
    const built = await buildPreviewWebviewHtml(createNodeFileSystem(),
      rendered.html, workspace, bundle, context, workspace, undefined, undefined, [], "builtin",
    );
    const pagePath = path.join(root, "page.html");
    writePageFile(pagePath, pageText(built));
    const page = await browser.newPage({ viewport: { width: PANE, height: 900 } });
    await page.addInitScript(() => {
      (window as unknown as { acquireVsCodeApi: () => unknown }).acquireVsCodeApi = () => ({
        getState: () => ({}), setState: () => undefined, postMessage: () => undefined,
      });
    });
    watchPage(page);
    await page.goto(pathToFileURL(pagePath).href);
    await pinTestFonts(page);
    await waitForWidthMode(page, "margin");
    await settle(page);
    await body(page);
  } finally {
    await browser.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** Waits for the fonts and two frames, so that the layout passes of the page are done. */
const settle = (page: Page): Promise<void> => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});

interface Geometry {
  readonly kind: Kind;
  readonly em: number;
  /** The inner edges of the block's borders and its box, in viewport px. */
  readonly innerLeft: number;
  readonly innerRight: number;
  readonly box: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
  /** The rows of the file name and the code inside the scroll box. */
  readonly codeTop: number;
  readonly codeBottom: number;
  /** The right edge of the text, wherever it is. */
  readonly textRight: number;
  readonly scrollLeft: number;
  readonly clientWidth: number;
  readonly scrollWidth: number;
  /** What the scroll box adds under its content: the scroll bar and the top and bottom borders. */
  readonly frame: number;
  readonly borders: number;
  readonly wrapperWidth: number;
  readonly containerWidth: number;
  /** The left edge of the first line element from the inner edge of the left border. */
  readonly lineInset: number | null;
  readonly lines: ReadonlyArray<{ readonly top: number; readonly height: number; readonly diff: boolean }>;
  readonly lineHeight: number;
  readonly pageOverflow: number;
}

/** Brings block `index` into the pane, scrolls it to `end` or to its start, and reads its geometry. */
async function geometry(page: Page, index: number, end: boolean): Promise<Geometry> {
  await page.evaluate(({ at, toEnd }) => {
    const pre = document.querySelectorAll("#sphinx-myst-preview-content pre")[at]!;
    pre.scrollIntoView({ block: "center" });
    pre.scrollLeft = toEnd ? pre.scrollWidth : 0;
  }, { at: index, toEnd: end });
  await settle(page);
  return page.evaluate((at) => {
    const pre = document.querySelectorAll<HTMLElement>("#sphinx-myst-preview-content pre")[at]!;
    const code = pre.querySelector("code")!;
    const box = pre.getBoundingClientRect();
    const style = getComputedStyle(pre);
    const innerLeft = box.left + pre.clientLeft;
    let textRight = 0;
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) textRight = Math.max(textRight, rect.right);
    }
    const lines = [...code.querySelectorAll(".myst-code-line")];
    const wrapper = pre.parentElement!.tagName === "FIGURE" ? pre.parentElement! : pre;
    const container = wrapper.parentElement!;
    const containerStyle = getComputedStyle(container);
    const codeBox = code.getBoundingClientRect();
    const name = pre.querySelector(".myst-code-filename");
    return {
      kind: /([a-z]+)_start/u.exec(code.textContent ?? "")![1] as "plain",
      em: parseFloat(style.fontSize),
      innerLeft,
      innerRight: innerLeft + pre.clientWidth,
      box: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
      codeTop: (name ?? code).getBoundingClientRect().top,
      codeBottom: Math.min(codeBox.bottom, box.top + pre.clientTop + pre.clientHeight),
      textRight,
      scrollLeft: pre.scrollLeft,
      clientWidth: pre.clientWidth,
      scrollWidth: pre.scrollWidth,
      frame: pre.offsetHeight - pre.clientHeight,
      borders: parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth),
      wrapperWidth: wrapper.getBoundingClientRect().width,
      containerWidth: container.clientWidth - parseFloat(containerStyle.paddingLeft) - parseFloat(containerStyle.paddingRight),
      lineInset: lines.length > 0 ? lines[0]!.getBoundingClientRect().left - innerLeft + pre.scrollLeft : null,
      lines: lines.map((line) => ({
        top: line.getBoundingClientRect().top,
        height: line.getBoundingClientRect().height,
        diff: /myst-diff-line-(addition|deletion)/u.test(line.className),
      })),
      lineHeight: parseFloat(style.lineHeight),
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, index);
}

const show = ({ red, green, blue }: Colour): string => `${red},${green},${blue}`;

/**
 * The pixels of the margin of a block, its right 1em over the rows of the code: nothing but flat
 * backgrounds is drawn there. Outside a diff block they are the block's own background (read in its
 * top padding); in a diff block, whose line backgrounds reach the border, those of its line.
 */
async function marginProblems(page: Page, block: Geometry): Promise<string[]> {
  const left = Math.ceil(block.innerRight - block.em + 0.5);
  const probe = left - 3;
  const top = Math.ceil(block.codeTop);
  const clip = { x: probe, y: top, width: Math.floor(block.innerRight) - probe, height: Math.floor(block.codeBottom) - top };
  await page.mouse.move(0, 0);
  const pixels = readPng(await page.screenshot({ clip }));
  const problems: string[] = [];
  for (let y = 0; y < pixels.height; y += 1) {
    const first = colourAt(pixels, left - probe, y);
    for (let x = left - probe + 1; x < pixels.width; x += 1) {
      if (!sameColour(colourAt(pixels, x, y), first)) {
        problems.push(`text or an edge within 1em of the border, row ${y + top}: ${show(colourAt(pixels, x, y))} against ${show(first)}`);
        return problems;
      }
    }
  }
  if (block.kind === "diff") {
    for (const line of block.lines.filter((candidate) => candidate.diff)) {
      // The first row of a line box is above the ink of its glyphs.
      const y = Math.ceil(line.top) - top;
      const inLine = colourAt(pixels, 0, y);
      const inMargin = colourAt(pixels, left - probe + 1, y);
      if (!sameColour(inLine, inMargin, 2)) problems.push(`the margin cuts a diff line: ${show(inMargin)} against ${show(inLine)}`);
    }
  } else {
    const padding = readPng(await page.screenshot({ clip: { x: left, y: Math.ceil(block.box.top) + 3, width: 2, height: 2 } }));
    const own = colourAt(padding, 0, 0);
    for (let y = 0; y < pixels.height; y += 1) {
      if (sameColour(colourAt(pixels, left - probe, y), own, 2)) continue;
      problems.push(`the margin is not the block's background, row ${y + top}: ${show(colourAt(pixels, left - probe, y))} against ${show(own)}`);
      break;
    }
  }
  return problems;
}

/** The Copy button over the hovered block, against the block's top-right corner. */
async function copyButtonProblems(page: Page, block: Geometry): Promise<string[]> {
  await page.mouse.move((block.box.left + block.box.right) / 2, (block.codeTop + block.codeBottom) / 2);
  const button = page.locator("[data-sphinx-preview-code-copy]");
  await button.waitFor({ state: "visible" });
  const bounds = (await button.boundingBox())!;
  await page.mouse.move(0, 0);
  const right = block.box.right - (bounds.x + bounds.width);
  const top = bounds.y - block.box.top;
  return Math.abs(right - COPY_INSET) <= 1 && Math.abs(top - COPY_INSET) <= 1 ? []
    : [`the Copy button is ${right.toFixed(1)} px from the right and ${top.toFixed(1)} px from the top`];
}

/** Every block at scroll start and scrolled to its end; the pane never scrolls sideways. */
async function checkBlocks(page: Page, cell: Cell, mode: "margin" | "auto"): Promise<string[]> {
  const problems: string[] = [];
  const count = await page.locator("#sphinx-myst-preview-content pre").count();
  assert.equal(count, KINDS.length, "every fence renders one code block");
  const seen = new Set<Kind>();
  for (let index = 0; index < count; index += 1) {
    for (const end of [false, true]) {
      const block = await geometry(page, index, end);
      seen.add(block.kind);
      const fail = (message: string): void => {
        problems.push(`${mode} ${block.kind} ${end ? "at the end" : "at the start"}: ${message}`);
      };
      assert.ok(Math.abs(block.em - EM) < 0.01, `the font size of a code block is ${block.em} px`);
      assert.ok(block.scrollWidth > block.clientWidth, `${mode} ${block.kind}: the long line does not scroll the block`);
      (await marginProblems(page, block)).forEach(fail);
      if (end) {
        const gap = block.innerRight - block.textRight;
        if (Math.abs(gap - block.em) > 1) fail(`the longest line stops ${gap.toFixed(2)} px before the border, not ${block.em}`);
        if (Math.abs(block.scrollLeft - (block.scrollWidth - block.clientWidth)) > 1) fail("the block is not at its end");
      }
      if (block.pageOverflow > 0) fail(`the page scrolls sideways by ${block.pageOverflow} px`);
      block.lines.forEach((line, at) => {
        if (Math.abs(line.height - block.lineHeight) > 1) fail(`line ${at + 1} is ${line.height} px high: it wraps`);
      });
      // The scroll bar sits on the bottom border.
      if (!(block.frame - block.borders >= 5)) fail(`no scroll bar on the bottom border (${block.frame} px frame, ${block.borders} px borders)`);
      if (end) continue;
      if (mode === "margin" && Math.abs(block.wrapperWidth - block.containerWidth) > 0.5) {
        fail(`the block is ${block.wrapperWidth} px wide in a ${block.containerWidth} px column`);
      }
      // The first line, which holds the number, keeps its inset: 1em, none in a diff block (its lines
      // carry their own).
      if (block.lineInset !== null) {
        const inset = block.kind === "diff" ? 0 : EM;
        if (Math.abs(block.lineInset - inset) > 0.1) fail(`the first line is ${block.lineInset} px inside the border, not ${inset}`);
      }
      (await copyButtonProblems(page, block)).forEach(fail);
    }
  }
  assert.deepEqual([...seen].sort(), [...KINDS].sort(), "every kind of block is measured");
  const settings = await page.evaluate(() => ({
    dark: document.documentElement.getAttribute("data-okf-code-dark-background") !== "false",
    numbers: document.documentElement.getAttribute("data-okf-code-line-numbers") !== "false",
  }));
  assert.deepEqual(settings, { dark: cell.darkBackground, numbers: cell.lineNumbers }, "the settings of the cell");
  return problems;
}

for (const darkBackground of [true, false]) {
  for (const lineNumbers of [true, false]) {
    const name = `dark background ${darkBackground ? "on" : "off"}, line numbers ${lineNumbers ? "on" : "off"}`;
    // @tests_req SwRS-MDOKFSTUDIO-GFM-008#S6
    test(`a long code line keeps a right margin (${name})`, async (t) => {
      const cell = { darkBackground, lineNumbers };
      await withPage(t, MARKDOWN, cell, async (page) => {
        const problems = await checkBlocks(page, cell, "margin");
        await page.evaluate(() => document.querySelector<HTMLElement>("[data-sphinx-preview-width-toggle]")!.click());
        await page.waitForFunction(() => document.documentElement.getAttribute("data-sphinx-preview-width") === "auto");
        await settle(page);
        problems.push(...await checkBlocks(page, cell, "auto"));
        assert.equal(problems.length, 0, `${problems.length} problems\n${problems.join("\n")}`);
      });
    });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-008#S4
test("a line exactly as wide as the room between the margins does not scroll, one character more does", async (t) => {
  const markdown = "```text\nexact_start abcdefghi abcdefghi abcdefghi\n```\n";
  await withPage(t, markdown, { darkBackground: true, lineNumbers: true }, async (page) => {
    const measured = await page.evaluate(() => {
      const pre = document.querySelector<HTMLElement>("#sphinx-myst-preview-content pre")!;
      const text = pre.querySelector("code")!.firstChild as Text;
      const range = document.createRange();
      range.setStart(text, 0);
      range.setEnd(text, text.data.trimEnd().length);
      const line = range.getBoundingClientRect().width;
      const em = parseFloat(getComputedStyle(pre).fontSize);
      // The block just wide enough: its margins around the line.
      pre.style.boxSizing = "content-box";
      pre.style.width = `${Math.ceil(line)}px`;
      const read = () => ({
        room: pre.clientWidth - 2 * em, scrollWidth: pre.scrollWidth, clientWidth: pre.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      });
      const exact = read();
      text.data = `${text.data.trimEnd()}x\n`;
      range.setStart(text, 0);
      range.setEnd(text, text.data.length - 1);
      return { line, em, exact, longer: range.getBoundingClientRect().width, more: read() };
    });
    const { line, em, exact, longer, more } = measured;
    assert.ok(Math.abs(exact.room - line) <= 1, `the room is ${exact.room} px for a ${line} px line`);
    assert.equal(exact.scrollWidth, exact.clientWidth, "an exact fit has no scroll bar");
    assert.ok(exact.pageOverflow <= 0, "the page does not scroll sideways");
    assert.ok(longer > more.room && longer < more.room + em, `one more character ends within the right margin (${longer} px)`);
    assert.ok(more.scrollWidth > more.clientWidth, `it scrolls (${more.scrollWidth} px in ${more.clientWidth} px)`);
  });
});

// A container with its own translucent background, around a code block whose colour is translucent too
// (the fallbacks of the theme colours, as a VS Code theme may set): the margin shows what the block does.
// @tests_req SwRS-MDOKFSTUDIO-GFM-008#S6
test("the right margin has the block's background inside a tinted container", async (t) => {
  const fence = ["```text", "plain_start", "```"];
  const markdown = [
    "# Code", "", ...Array.from({ length: 6 }, (_, index) => `Paragraph ${index + 1}.\n`),
    "````{list-table}", "* - first row", `* - ${fence[0]}`, ...fence.slice(1).map((line) => `    ${line}`), "````", "",
    "`````{note}", "> quoted", ">", ...fence.map((line) => `> ${line}`), "`````", "",
    "<div>", "", ...fence, "", "</div>", "",
    ...fence, "",
  ].join("\n");
  await withPage(t, markdown, { darkBackground: false, lineNumbers: false }, async (page) => {
    assert.equal(await page.locator("#sphinx-myst-preview-content pre").count(), 4, "every fence renders one code block");
    const problems: string[] = [];
    const check = async (index: number, where: string): Promise<void> => {
      problems.push(...(await marginProblems(page, await geometry(page, index, false))).map((problem) => `${where}: ${problem}`));
    };
    await check(0, "in an even table row");
    await check(1, "in a quote in a note");
    for (const side of ["base", "current"]) {
      // The card of the side-by-side view, as the page makes it, around the last block.
      await page.evaluate((name) => {
        const pre = document.querySelectorAll("#sphinx-myst-preview-content pre")[3]!;
        const card = document.createElement("div");
        card.setAttribute("data-okf-sbs-card", "");
        card.setAttribute("data-okf-sbs-single", "");
        const pane = document.createElement("div");
        pane.setAttribute("data-okf-sbs-side", name);
        (pre.closest("[data-okf-sbs-card]") ?? pre).before(card);
        card.append(pane);
        pane.append(pre);
      }, side);
      await check(3, `in the ${side} pane of the side-by-side view`);
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-sphinx-preview-edit-mode", "on"));
    await settle(page);
    assert.equal(await page.locator(".okf-html-block[data-okf-tag] pre").count(), 1, "the block is in an HTML frame");
    await check(2, "in the frame of an HTML block in edit mode");
    assert.deepEqual(problems, []);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-008#S6
test("a file name does not widen its code block", async (t) => {
  const markdown = "```{code-block} text\n:filename: a.py\n\nx\n```\n";
  await withPage(t, markdown, { darkBackground: true, lineNumbers: true }, async (page) => {
    const widened = await page.evaluate(() => {
      const content = document.querySelector<HTMLElement>("#sphinx-myst-preview-content")!;
      const source = content.querySelector("pre")!;
      const contexts: Record<string, (pre: Element) => Element> = {
        "table cell": (pre) => {
          const table = document.createElement("table");
          const row = table.insertRow();
          row.insertCell().textContent = "A";
          row.insertCell().append(pre);
          return table;
        },
        "flex item": (pre) => {
          const flex = document.createElement("div");
          flex.style.display = "flex";
          flex.appendChild(document.createElement("div")).append(pre);
          return flex;
        },
        "shrink to fit": (pre) => {
          const box = document.createElement("div");
          box.style.display = "inline-block";
          box.append(pre);
          return box;
        },
      };
      const found: string[] = [];
      for (const [context, wrap] of Object.entries(contexts)) {
        for (const name of ["a_module_name_of_some_len.py", "a module name with spaces in it.py"]) {
          for (const line of ["x = 1", "abcdefghi abcdefghi abcdefghi abcde"]) {
            const pre = source.cloneNode(true) as HTMLElement;
            pre.querySelector(".myst-code-filename")!.textContent = name;
            pre.querySelector("code")!.textContent = `${line}\n`;
            const host = wrap(pre);
            content.append(host);
            const width = pre.getBoundingClientRect().width;
            // The block layout, which a code block had before it kept its margin.
            pre.style.display = "block";
            const before = pre.getBoundingClientRect().width;
            if (Math.abs(width - before) > 0.5) found.push(`${context}, "${name}" over "${line}": ${width} px, not ${before}`);
            host.remove();
          }
        }
      }
      return found;
    });
    assert.deepEqual(widened, []);
  });
});

test("a page file reads as UTF-8 when its first non-ASCII byte comes late", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "page-file-")));
  try {
    const pagePath = path.join(root, "page.html");
    // More ASCII than any first read of a file brings: the guess of an encoding sees ASCII only.
    writePageFile(pagePath, `<html><head><!--${"a".repeat(600_000)}--></head><body>\u00e9</body></html>`);
    const page = await browser.newPage();
    await page.goto(pathToFileURL(pagePath).href);
    assert.deepEqual(await page.evaluate(() => [document.characterSet, document.body.textContent]), ["UTF-8", "\u00e9"]);
  } finally {
    await browser.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a wait for the page script that times out says what the page held", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "page-wait-")));
  try {
    const pagePath = path.join(root, "page.html");
    // The policy blocks the script that would set the width mode; the other one fails.
    writePageFile(pagePath, `<html><head><meta http-equiv="Content-Security-Policy" content="script-src 'nonce-a'">`
      + `<script>document.documentElement.setAttribute("data-sphinx-preview-width", "margin")</script>`
      + `<script nonce="a">throw new Error("broken page script")</script></head>`
      + `<body><div class="myst-diagram" data-render-state="pending"></div></body></html>`);
    const page = await browser.newPage();
    watchPage(page);
    await page.goto(pathToFileURL(pagePath).href);
    await assert.rejects(waitForWidthMode(page, "margin", 1_000), (error: Error) => {
      assert.match(error.message, /Timeout 1000ms exceeded/u);
      for (const held of [
        /"readyState":"complete"/u, /"characterSet":"UTF-8"/u, /"widthAttribute":null/u, /"figures":\["myst-diagram: pending"\]/u,
        /console error: [^"]*Content Security Policy/u, /error: broken page script/u,
      ]) assert.match(error.message, held);
      return true;
    });
  } finally {
    await browser.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
