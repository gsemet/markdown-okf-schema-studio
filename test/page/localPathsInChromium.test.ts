/**
 * What is copied or dragged out of the preview holds no local path (CR-719), in Chromium on the built
 * page: the copy and the raw copy, a real mouse drag of text and of a local image, and the handles,
 * which still move their item. The page sits in a temporary folder; no failure message prints a path.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { htmlToMarkdown } from "../../src/core/paste/htmlToMarkdown";
import { buildPage, drawn, hintOver, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { boundary, hostSays, posted } from "./textGripsPage";

const CONTENT = "#sphinx-myst-preview-content";
const PICTURE = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\"><rect width=\"40\" height=\"40\"/></svg>\n";
const FILES = { "pic.svg": PICTURE, "linked.svg": PICTURE, "flow.puml": "@startuml\nAlice -> Bob: hi\n@enduml\n" };
const SOURCE = "Some **bold** words.\n\n| Name | Value |\n| ---- | ----- |\n| one  | first |\n| two  | second |\n\n"
  + "- alpha\n- beta\n\n![Local picture](pic.svg)\n\n[![Linked picture](linked.svg)](https://example.com/page)\n\n"
  + "```{plantuml} flow.puml\n```\n\nA [web link](https://example.com/web) and a [local link](other.md).\n\nClosing line.\n";

interface Taken {
  prevented: boolean;
  text: string;
  html: string;
}

/** The folder of the built page, as any spelling of an address of it writes it: its own name. */
let folder = "";

/** True when `value` names the folder of the page, plain or URL-encoded, with either slash. */
function namesFolder(value: string): boolean {
  const lower = value.toLowerCase();
  return lower.includes(path.basename(folder).toLowerCase());
}

/** The HTML that left the page: no folder of the document and no `data-*` attribute. */
function assertClean(html: string, label: string): void {
  assert.ok(html !== "", `${label}: there is HTML`);
  assert.ok(!namesFolder(html), `${label}: the HTML names the folder of the document`);
  assert.ok(!/<[^<>]*\sdata-[\w:-]+(?=[\s=/>])/u.test(html), `${label}: the HTML holds a data-* attribute`);
}

async function onPage(t: TestContext, run: (page: Page) => Promise<void>): Promise<void> {
  const pagePath = await buildPage(SOURCE, undefined, undefined, FILES);
  folder = path.dirname(pagePath);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const errors: string[] = [];
    const page = await openPage(browser, pagePath, async (tab) => { tab.on("pageerror", (error) => errors.push(error.message)); });
    // The content moves while the toolbar shows its load hint and while a picture loads.
    await page.waitForFunction(() => [...document.images].every((image) => image.complete), undefined, { timeout: TIMEOUT_MS });
    await hintOver(page);
    await run(page);
    await drawn(page);
    assert.equal(errors.length, 0, "the page raised no error");
  } finally {
    await browser.close();
  }
}

/** Selects from the start of the first element that matches `from` to the end of the one that matches `to`. */
async function select(page: Page, from: string, to: string = from): Promise<void> {
  await page.evaluate(([first, last]) => {
    const start = document.querySelector(first!)!;
    const end = document.querySelector(last!)!;
    const range = document.createRange();
    range.setStart(start, 0);
    range.setEnd(end, end.childNodes.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }, [from, to]);
}

/** Runs the browser's copy (what the menu's Copy does) and returns what the copy event held. */
function copy(page: Page): Promise<Taken> {
  return page.evaluate(() => {
    let taken = { prevented: false, text: "", html: "" };
    // On the window: the page's own listener, on the document, has run.
    window.addEventListener("copy", (event) => {
      taken = {
        prevented: event.defaultPrevented,
        text: event.clipboardData!.getData("text/plain"),
        html: event.clipboardData!.getData("text/html"),
      };
    }, { once: true });
    document.execCommand("copy");
    return taken;
  });
}

const selectedText = (page: Page): Promise<string> => page.evaluate(() => window.getSelection()!.toString());

/** The attributes the page needs for itself, which only what leaves it loses. */
const liveAttributes = (page: Page): Promise<{ sourceFile: boolean; base: boolean; image: boolean }> =>
  page.evaluate(() => ({
    sourceFile: document.querySelector("[data-sphinx-source-file$=\"doc.md\"]") !== null,
    base: document.querySelector("[data-plantuml-base$=\"flow.puml\"]") !== null,
    image: (document.querySelector<HTMLImageElement>("img[alt=\"Local picture\"]")?.getAttribute("src") ?? "").endsWith("pic.svg"),
  }));

const assertLivePageKept = async (page: Page): Promise<void> => assert.deepEqual(await liveAttributes(page),
  { sourceFile: true, base: true, image: true }, "the live page keeps its attributes");

/** A copy the page takes: the shown text and the cleaned HTML. */
async function takenCopy(page: Page, label: string): Promise<Taken> {
  const shown = await selectedText(page);
  const taken = await copy(page);
  assert.equal(taken.prevented, true, `${label}: the page takes the copy`);
  assert.equal(taken.text.replaceAll("\r\n", "\n"), shown, `${label}: text/plain is the shown text`);
  assertClean(taken.html, label);
  return taken;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-060#S3
test("a raw copy of everything holds no local path and no data-* attribute, and the live page keeps them",
  { timeout: 120_000 }, (t) => onPage(t, async (page) => {
    await assertLivePageKept(page);
    await hostSays(page, { type: "previewSourceText", text: SOURCE });
    await select(page, CONTENT);
    const taken = await copy(page);
    assert.equal(taken.prevented, true);
    assert.equal(taken.text.replaceAll("\r\n", "\n"), SOURCE);
    assertClean(taken.html, "raw copy");
    for (const kept of ["<strong>bold</strong>", "<table", "<li", "alt=\"Local picture\"", "href=\"https://example.com/page\""]) {
      assert.ok(taken.html.includes(kept), `the HTML keeps ${kept}`);
    }

    // Pasted back into the block editor: the same Markdown, and the local image as its alternative text.
    const markdown = htmlToMarkdown(taken.html);
    assert.ok(!namesFolder(markdown), "the pasted Markdown names the folder of the document");
    for (const kept of ["Some **bold** words.", "| Name | Value |", "| one | first |", "- alpha\n- beta", "Local picture"]) {
      assert.ok(markdown.includes(kept), `the pasted Markdown holds ${kept}`);
    }
    assert.ok(!markdown.includes("[Local picture]"), "a local image is not pasted as a link");
    await assertLivePageKept(page);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-060#S3
test("a copy before the source text arrived gives the shown text and the cleaned HTML",
  { timeout: 120_000 }, (t) => onPage(t, async (page) => {
    await select(page, CONTENT);
    await takenCopy(page, "no source text");
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S3
test("a copy of a selection in chrome only, and with a block selection, gives the shown text and no chrome in the HTML",
  { timeout: 120_000 }, (t) => onPage(t, async (page) => {
    await hostSays(page, { type: "previewSourceText", text: SOURCE });
    // A review chip is chrome: the raw copy has no Markdown for it.
    await page.evaluate((root) => {
      const chip = document.createElement("span");
      chip.className = "okf-chip";
      chip.setAttribute("data-sphinx-source-file", "kept-off-the-clipboard");
      const word = document.createElement("b");
      word.textContent = "chip words";
      word.setAttribute("data-okf-probe", "x");
      chip.append(word);
      document.querySelector(root)!.append(chip);
    }, CONTENT);
    // The whole chip, then a range deeper in it: its contents alone would not say they are chrome.
    for (const target of [".okf-chip", ".okf-chip b"]) {
      await select(page, `${CONTENT} ${target}`);
      const chrome = await copy(page);
      assert.deepEqual([chrome.prevented, chrome.text, chrome.html], [true, "chip words", ""], target);
    }

    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await page.click(`${CONTENT} p[data-line]`, { modifiers: ["Shift"], timeout: TIMEOUT_MS });
    await page.waitForSelector("[data-sphinx-preview-block-selected]", { timeout: TIMEOUT_MS });
    await select(page, `${CONTENT} table`);
    await takenCopy(page, "block selection");
    await assertLivePageKept(page);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S3
test("a copy from the old side of a card gives the shown text and HTML without the old side",
  { timeout: 120_000 }, (t) => onPage(t, async (page) => {
    await hostSays(page, { type: "previewSourceText", text: SOURCE });
    await page.dispatchEvent("[data-sphinx-preview-sbs-toggle]", "click");
    await hostSays(page, {
      type: "previewBaselineDiff",
      html: "<p data-line=\"1\" data-end-line=\"1\">Words of the last commit only</p>",
      hunks: [{ baseStart: 1, baseEnd: 1, start: 1, end: 1 }],
      available: true,
    });
    await page.waitForSelector("[data-okf-sbs-side=base]", { timeout: TIMEOUT_MS });
    await select(page, "[data-okf-sbs-side=base]", `${CONTENT} table`);
    assert.ok((await selectedText(page)).includes("last commit only"), "the selection starts in the old side");
    const across = await takenCopy(page, "edge in the old side");
    assert.ok(!across.html.includes("last commit only"), "the HTML holds the old side");
    assert.ok(across.html.includes("<table"), "the HTML keeps what is after the old side");

    await select(page, "[data-okf-sbs-side=base] p");
    const inside = await copy(page);
    assert.deepEqual([inside.prevented, inside.text, inside.html], [true, "Words of the last commit only", ""]);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S2
test("a copy in a text control stays the browser's own", { timeout: 120_000 }, (t) => onPage(t, async (page) => {
  await hostSays(page, { type: "previewSourceText", text: SOURCE });
  await page.evaluate((root) => {
    const field = document.createElement("input");
    field.value = "a field value";
    document.querySelector(root)!.append(field);
    field.focus();
    field.select();
  }, CONTENT);
  assert.equal((await copy(page)).prevented, false);
}));

interface Dropped {
  html: string;
  uris: string;
  text: string;
}

interface Point {
  x: number;
  y: number;
}

/** A real mouse drag. The small first move starts the drag before the pointer travels. */
async function mouseDrag(page: Page, from: Point, to: Point): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 6, from.y + 8, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

/**
 * Drags with the real mouse from `from` onto a drop zone added outside the content, with `key` held
 * when given, and returns what arrives.
 */
async function dragOut(page: Page, from: Point, key?: "Control"): Promise<Dropped> {
  await page.evaluate(() => {
    let zone = document.getElementById("test-drop-zone");
    if (!zone) {
      zone = document.createElement("div");
      zone.id = "test-drop-zone";
      zone.style.cssText = "position:fixed;right:0;bottom:0;width:120px;height:80px;z-index:2147483647;user-select:none";
      zone.addEventListener("dragover", (event) => event.preventDefault());
      zone.addEventListener("drop", (event) => {
        event.preventDefault();
        const data = event.dataTransfer!;
        Object.assign(window, {
          __dropped: { html: data.getData("text/html"), uris: data.getData("text/uri-list"), text: data.getData("text/plain") },
        });
      });
      document.body.append(zone);
    }
    Object.assign(window, { __dropped: undefined });
  });
  const zone = (await page.locator("#test-drop-zone").boundingBox())!;
  if (key) await page.keyboard.down(key);
  await mouseDrag(page, from, { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 });
  if (key) await page.keyboard.up(key);
  const dropped = await page.waitForFunction(() => (window as unknown as { __dropped?: unknown }).__dropped,
    undefined, { timeout: TIMEOUT_MS });
  return (await dropped.jsonValue()) as Dropped;
}

async function centreOf(page: Page, selector: string): Promise<Point> {
  const target = page.locator(selector);
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-141#S1
test("a drag of selected text drops the cleaned HTML", { timeout: 120_000 }, (t) => onPage(t, async (page) => {
  // Several blocks: a browser then writes each of them with its attributes.
  await select(page, `${CONTENT} > p:first-of-type`, `${CONTENT} table`);
  const shown = await selectedText(page);
  const dropped = await dragOut(page, await boundary(page, `${CONTENT} > p:first-of-type`, 2));
  assertClean(dropped.html, "drag of text");
  assert.ok(dropped.html.includes("<strong>bold</strong>"), "the HTML keeps the formatting");
  assert.equal(dropped.text.replaceAll("\r\n", "\n"), shown);
  await assertLivePageKept(page);
}));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-141#S2
test("a drag of a local image, alone or in a link, drops no address of it", { timeout: 120_000 }, (t) => onPage(t, async (page) => {
  for (const alt of ["Local picture", "Linked picture"]) {
    await page.evaluate(() => window.getSelection()!.removeAllRanges());
    // A plain drag on a picture that takes review frames draws one: the browser drags it with a modifier.
    const dropped = await dragOut(page, await centreOf(page, `img[alt="${alt}"]`), "Control");
    assertClean(dropped.html, alt);
    assert.ok(dropped.html.includes(`alt="${alt}"`), `${alt}: the HTML keeps the alternative text`);
    assert.ok(!namesFolder(dropped.uris), `${alt}: text/uri-list names the folder of the document`);
    assert.equal(dropped.uris, "", `${alt}: no address is dropped`);
    assert.ok(!namesFolder(dropped.text), `${alt}: text/plain names the folder of the document`);
  }
  await assertLivePageKept(page);
}));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-141#S3
test("a drag of the link of a diagram file drops no path of the file", { timeout: 120_000 }, (t) => onPage(t, async (page) => {
  const dropped = await dragOut(page, await centreOf(page, "a.myst-diagram-file"));
  assertClean(dropped.html, "drag of a diagram link");
  assert.ok(dropped.html.includes("Alice"), "the HTML keeps what the link shows");
  assert.ok(!namesFolder(dropped.uris), "text/uri-list names the folder of the document");
  assert.equal(dropped.uris, "", "the address of the page is not dropped");
  assert.ok(!namesFolder(dropped.text), "text/plain names the folder of the document");
  await assertLivePageKept(page);
}));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-141#S5
test("a drag of a text link keeps a web address and drops no address inside the page", { timeout: 120_000 },
  (t) => onPage(t, async (page) => {
    const local = await dragOut(page, await centreOf(page, `${CONTENT} a:text-is("local link")`));
    assertClean(local.html, "drag of a local link");
    assert.ok(!namesFolder(local.uris), "text/uri-list names the folder of the document");
    assert.equal(local.uris, "", "the address of the page is not dropped");
    assert.equal(local.text, "local link");

    const web = await dragOut(page, await centreOf(page, `${CONTENT} a:text-is("web link")`));
    assertClean(web.html, "drag of a web link");
    assert.deepEqual([web.uris, web.text], ["https://example.com/web", "https://example.com/web"]);
    await assertLivePageKept(page);
  }));

// The page here is a file; in VS Code an address of the page or of a resource has one of these forms. A
// resource's is what `webview.asWebviewUri` builds: `https://<scheme>+<authority>.vscode-resource.vscode-cdn.net<path>`.
const WEBVIEW_ADDRESSES: ReadonlyArray<readonly [name: string, address: string]> = [
  ["desktop page", "vscode-webview://0a1b2c3d/index.html?id=4e5f#"],
  ["web page", "https://0a1b2c3d.vscode-cdn.net/stable/4e5f/out/vs/workbench/contrib/webview/browser/pre/fake.html#"],
  ["local resource", "https://file%2B.vscode-resource.vscode-cdn.net/c%3A/invented/folder/other.md"],
  ["remote resource", "https://vscode-remote%2Bssh-002dremote-002bbox.vscode-resource.vscode-cdn.net/invented/other.md"],
];
const KEPT_ADDRESSES: ReadonlyArray<readonly [name: string, address: string]> = [
  ["mail", "mailto:someone@example.com"],
  ["secure web", "https://example.com/vscode/other.md"],
];

// @tests_req SwRS-MDOKFSTUDIO-EDIT-141#S5
test("a drag of a link to an address of the editor's webview drops none; a mail or web link keeps its own",
  { timeout: 180_000 }, (t) => onPage(t, async (page) => {
    await page.evaluate(([root, links]) => {
      for (const [name, address] of links) {
        const line = document.createElement("p");
        const link = document.createElement("a");
        link.setAttribute("href", address!);
        link.textContent = `${name} link`;
        line.append(link);
        document.querySelector(root)!.append(line);
      }
    }, [CONTENT, [...WEBVIEW_ADDRESSES, ...KEPT_ADDRESSES]] as const);
    const drop = async (name: string): Promise<Dropped> =>
      dragOut(page, await centreOf(page, `${CONTENT} a:text-is("${name} link")`));

    for (const [name] of WEBVIEW_ADDRESSES) {
      const dropped = await drop(name);
      assert.deepEqual([dropped.uris, dropped.text], ["", `${name} link`], name);
    }
    for (const [name, address] of KEPT_ADDRESSES) {
      const dropped = await drop(name);
      assert.deepEqual([dropped.uris, dropped.text], [address, address], name);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-141#S4
test("the row, column and list item handles still move their item, and a click still opens a block",
  { timeout: 180_000 }, (t) => onPage(t, async (page) => {
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    // Where each drag ends, as fractions of the box of its target.
    const moves: ReadonlyArray<readonly [name: string, over: string, handle: string, target: string, at: Point]> = [
      ["row", `${CONTENT} tbody tr:first-child td:first-child`, "[data-okf-row-handle]",
        `${CONTENT} tbody tr:last-child td:first-child`, { x: 0.5, y: 0.8 }],
      ["column", `${CONTENT} thead th:first-child`, "[data-okf-col-handle]", `${CONTENT} thead th:last-child`, { x: 0.8, y: 0.5 }],
      ["list item", `${CONTENT} li:first-child`, "[data-okf-list-handle-layer] .okf-list-item-handle",
        `${CONTENT} li:last-child`, { x: 0.5, y: 0.8 }],
    ];
    for (const [name, over, handle, target, at] of moves) {
      // A fresh page: a move waits for the host, which never answers here.
      await page.reload();
      await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
        .some((message) => message.type === "previewReady"), undefined, { timeout: TIMEOUT_MS });
      await hintOver(page);
      if (await page.getAttribute("html", "data-sphinx-preview-edit-mode") !== "on") {
        await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
      }
      await page.hover(over, { timeout: TIMEOUT_MS });
      // The handles follow their table or list in a frame: the pointer goes where the handle then is.
      await drawn(page);
      await page.locator(`${handle}:visible`).first().hover({ timeout: TIMEOUT_MS });
      await drawn(page);
      const grip = await centreOf(page, `${handle}:visible >> nth=0`);
      const box = (await page.locator(target).boundingBox())!;
      await mouseDrag(page, grip, { x: box.x + box.width * at.x, y: box.y + box.height * at.y });
      await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
        .some((message) => message.type === "previewEditOpen"), undefined, { timeout: TIMEOUT_MS })
        .catch(() => assert.fail(`the ${name} handle moved nothing`));
      assert.equal((await posted(page, "previewEditOpen")).length, 1, `${name}: one move`);
    }

    await page.reload();
    await hintOver(page);
    if (await page.getAttribute("html", "data-sphinx-preview-edit-mode") !== "on") {
      await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    }
    await select(page, `${CONTENT} > p:first-of-type`);
    await copy(page);
    await dragOut(page, await boundary(page, `${CONTENT} > p:first-of-type`, 2));
    await assertLivePageKept(page);
    await page.evaluate(() => window.getSelection()!.removeAllRanges());
    await page.click(`${CONTENT} > p:last-of-type`, { timeout: TIMEOUT_MS });
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((message) => message.type === "previewEditOpen"), undefined, { timeout: TIMEOUT_MS })
      .catch(() => assert.fail("a click on a block opens no editor"));
  }));
