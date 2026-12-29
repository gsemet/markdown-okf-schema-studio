/**
 * The side of the bullet, number and box of a list item, in Chromium on the built preview page: each
 * item follows the direction of its own text. A bullet has no element, so its side is read from the
 * painted pixels: ink in the strip on the side where the item starts, none in the other strip.
 * Skipped, with a message, when no Chromium can start here (the `visual` CI job requires it).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import type { Browser, Page } from "playwright-core";

import { planCheckboxToggle } from "../../src/core/edits/sourceEdits";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { analyzeFrontmatter } from "../../src/core/frontmatter/okfFrontmatter";
import { planContentPatch } from "../../src/core/preview/contentPatch";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { takeSnapshot } from "./chartPage";
import { buildPage, closePages, drawn, fileBrowser, openPage, TIMEOUT_MS } from "./chromiumPage";

const CONTENT = "#sphinx-myst-preview-content";

const LISTS = [
  "# Lists", "",
  "- English item one", "- مرحبا بالعالم", "- English item two", "- שלום עולם", "",
  "Numbered.", "",
  "1. first", "2. الثاني", "3. third", "",
  "Tasks.", "",
  "- [ ] open English task", "- [x] مهمة عربية", "",
  "Choices.", "",
  "- ( ) first option", "- (x) خيار عربي", "",
  "Nested.", "",
  "- English parent", "  - ابن عربي", "- أب عربي", "  - ابن آخر", "  - English child", "",
].join("\n");

/** The text of each item of {@link LISTS} and the side its bullet, number or box belongs on. */
const SIDES: readonly (readonly [string, "left" | "right"])[] = [
  ["English item one", "left"], ["مرحبا بالعالم", "right"], ["English item two", "left"], ["שלום עולם", "right"],
  ["first", "left"], ["الثاني", "right"], ["third", "left"],
  ["open English task", "left"], ["مهمة عربية", "right"],
  ["first option", "left"], ["خيار عربي", "right"],
  ["English parent", "left"], ["ابن عربي", "right"], ["أب عربي", "right"], ["ابن آخر", "right"], ["English child", "left"],
];

/** An item of the page, measured: its own first line, its box, its direction and the ink on each side. */
interface Item {
  readonly text: string;
  readonly direction: string;
  /** The border box of the item. */
  readonly left: number;
  readonly right: number;
  readonly textLeft: number;
  readonly textRight: number;
  readonly lineTop: number;
  readonly lineHeight: number;
  /** The font size of the item, 1em in pixels. */
  readonly em: number;
  /** The box or radio control of the item, when it has one. */
  readonly control?: { readonly left: number; readonly right: number };
  /** The content column, or the box of the block quote or list the item stands in. */
  readonly column: { readonly left: number; readonly right: number };
}

interface MeasuredItem extends Item {
  /** Painted pixels in the strip of `indent` on each side of the item, on its first line. */
  readonly inkLeft: number;
  readonly inkRight: number;
  /** Painted pixels beyond the right edge of the column, on that line. */
  readonly inkOutside: number;
}

/** What floats over the page (the toolbar) is not part of the lists. */
const hideFloating = (page: Page): Promise<void> => page.evaluate(() => {
  for (const element of document.querySelectorAll<HTMLElement>("body *")) {
    if (getComputedStyle(element).position === "fixed") element.style.visibility = "hidden";
  }
  window.scrollTo(0, 0);
});

/**
 * Every item of the lists under `root`, in document order. `column` is the selector of the box the
 * items must stay in, and `indent` the width of the indent of the lists, in em.
 */
async function measure(page: Page, root: string = CONTENT, column: string = CONTENT, indent = 2): Promise<MeasuredItem[]> {
  await hideFloating(page);
  await drawn(page);
  const items = await page.evaluate(({ rootSelector, columnSelector }) => {
    const found: Item[] = [];
    for (const item of document.querySelectorAll<HTMLElement>(`${rootSelector} li`)) {
      const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => node.textContent!.trim() !== "" && node.parentElement!.closest("li") === item
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
      });
      const first = walker.nextNode();
      if (!first) continue;
      const range = document.createRange();
      range.selectNodeContents(first);
      const rects = [...range.getClientRects()];
      const line = rects[0]!;
      const onLine = rects.filter((rect) => Math.abs(rect.top - line.top) < 2);
      const box = item.getBoundingClientRect();
      const control = item.querySelector<HTMLElement>(":scope > p > input.myst-checkbox, :scope > p > .myst-radio")?.getBoundingClientRect();
      const holder = (item.closest(columnSelector) ?? document.querySelector(columnSelector))!;
      const holderBox = holder.getBoundingClientRect();
      const holderStyle = getComputedStyle(holder);
      // The column is the room for text; a quote or a list holds its bullets in its padding.
      const inset = (padding: string): number => holder.id === "sphinx-myst-preview-content" ? parseFloat(padding) : 0;
      found.push({
        text: first.textContent!.trim(),
        direction: getComputedStyle(item).direction,
        left: box.left, right: box.right,
        textLeft: Math.min(...onLine.map((rect) => rect.left)), textRight: Math.max(...onLine.map((rect) => rect.right)),
        lineTop: line.top, lineHeight: line.height,
        em: parseFloat(getComputedStyle(item).fontSize),
        ...(control ? { control: { left: control.left, right: control.right } } : {}),
        column: {
          left: holderBox.left + inset(holderStyle.paddingLeft),
          right: holderBox.right - inset(holderStyle.paddingRight),
        },
      });
    }
    return found;
  }, { rootSelector: root, columnSelector: column });
  const strips = items.flatMap((item) => {
    const band = { y: item.lineTop, height: item.lineHeight };
    const width = indent * item.em - 1;
    return [
      { x: item.left - indent * item.em, width, ...band },
      { x: item.right + 1, width, ...band },
      { x: item.column.right + 1, width: 2 * item.em, ...band },
    ];
  });
  const ink = await paintedPixels(page, strips);
  return items.map((item, index) => ({
    ...item, inkLeft: ink[3 * index]!, inkRight: ink[3 * index + 1]!, inkOutside: ink[3 * index + 2]!,
  }));
}

/** How many pixels of each rectangle of the page differ from the colour of the page. */
async function paintedPixels(page: Page, rects: readonly { x: number; y: number; width: number; height: number }[]): Promise<number[]> {
  const picture = (await page.screenshot({ fullPage: true })).toString("base64");
  const reader = await page.context().browser()!.newPage();
  try {
    return await reader.evaluate(async ({ data, wanted }) => {
      const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const paper = context.getImageData(1, bitmap.height - 2, 1, 1).data;
      return wanted.map((rect) => {
        const x = Math.max(0, Math.ceil(rect.x));
        const y = Math.max(0, Math.ceil(rect.y));
        const width = Math.min(bitmap.width - x, Math.floor(rect.width));
        const height = Math.floor(rect.height);
        if (width <= 0 || height <= 0) return 0;
        const pixels = context.getImageData(x, y, width, height).data;
        let count = 0;
        for (let at = 0; at < pixels.length; at += 4) {
          if ([0, 1, 2].some((channel) => Math.abs(pixels[at + channel]! - paper[channel]!) > 40)) count += 1;
        }
        return count;
      });
    }, { data: picture, wanted: [...rects] });
  } finally {
    await reader.close();
  }
}

/** Asserts that each item of `expected` has its marker on its side, inside its column. */
function assertSides(items: readonly MeasuredItem[], expected: readonly (readonly [string, "left" | "right"])[], indent = 2): void {
  assert.deepEqual(items.map((item) => item.text), expected.map(([text]) => text));
  items.forEach((item, index) => {
    const [text, side] = expected[index]!;
    const seen = `${text}: ${JSON.stringify(item)}`;
    assert.equal(item.direction, side === "right" ? "rtl" : "ltr", seen);
    assert.ok((side === "right" ? item.inkRight : item.inkLeft) > 3, `a marker on the ${side} of ${seen}`);
    assert.equal(side === "right" ? item.inkLeft : item.inkRight, 0, `nothing on the other side of ${seen}`);
    assert.equal(item.inkOutside, 0, `nothing beyond the column: ${seen}`);
    if (side === "right") assert.ok(item.right + indent * item.em <= item.column.right + 0.5, `room for the marker inside the column: ${seen}`);
    else assert.ok(item.left - indent * item.em >= item.column.left - 0.5, `room for the marker inside the column: ${seen}`);
  });
}

/** The built page of `markdown` in a tab of 900 px, or undefined after the test was skipped. */
async function shown(t: TestContext, markdown: string): Promise<{ browser: Browser; page: Page; pagePath: string } | undefined> {
  const pagePath = await buildPage(markdown);
  const browser = await fileBrowser(t);
  if (!browser) return undefined;
  const page = await openPage(browser, pagePath);
  await page.setViewportSize({ width: 900, height: 900 });
  await drawn(page);
  return { browser, page, pagePath };
}

/**
 * Turns the open page back into what was shown before the item took the direction of its text: the
 * first paragraph or heading of an item decides for itself, and no rule makes room on the other side.
 */
const asBefore = (page: Page): Promise<void> => page.evaluate(() => {
  for (const sheet of document.styleSheets) {
    for (let index = sheet.cssRules.length - 1; index >= 0; index -= 1) {
      if ((sheet.cssRules[index] as CSSStyleRule).selectorText?.includes(":dir(")) sheet.deleteRule(index);
    }
  }
  for (const first of document.querySelectorAll("li > :is(p, h1, h2, h3, h4, h5, h6):first-child")) first.setAttribute("dir", "auto");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S4
// @tests_req SwRS-MDOKFSTUDIO-GFM-001#S3
test("each item of bulleted, numbered, task, radio and nested lists has its marker on the side where its text starts", async (t) => {
  const open = await shown(t, LISTS);
  if (!open) return;
  try {
    const items = await measure(open.page);
    assertSides(items, SIDES);
    const named = new Map(items.map((item) => [item.text, item]));
    const at = (text: string): MeasuredItem => named.get(text)!;
    const column = at("English item one").column;
    const near = (actual: number, wanted: number, what: string): void => assert.ok(Math.abs(actual - wanted) < 0.6, `${what}: ${actual} / ${wanted}`);
    const em = at("English item one").em;
    near(at("مرحبا بالعالم").right, column.right - 2 * em, "a top-level Arabic item ends 2em before the edge");
    near(at("ابن عربي").right, column.right - 2 * em, "an Arabic item in an English one ends where a top-level one does");
    near(at("ابن آخر").right, at("أب عربي").right - 2 * em, "an Arabic item in an Arabic one ends 2em further in");
    near(at("English child").left, at("ابن عربي").left, "an English item starts at the same place in either parent");
    near(at("English child").right, column.right - 4 * em, "an English item in an Arabic one leaves room for the parent's bullet");

    // The box and the radio control stand beside the text, inside the column, with a gap.
    for (const [text, side] of [["open English task", "left"], ["مهمة عربية", "right"], ["first option", "left"], ["خيار عربي", "right"]] as const) {
      const item = at(text);
      const control = item.control!;
      const gap = side === "right" ? control.left - item.textRight : item.textLeft - control.right;
      assert.ok(gap > 2, `a gap between the control and the text of ${text}: ${gap}`);
      assert.ok(control.left >= column.left && control.right <= column.right, `the control of ${text} is inside the column`);
    }

    // The numbers keep their order, in one list; a marker on the right reads ". 2".
    const session = await open.page.context().newCDPSession(open.page);
    const { nodes } = await session.send("Accessibility.getFullAXTree") as unknown as { nodes: { role?: { value: string }; name?: { value: string } }[] };
    assert.deepEqual(nodes.filter((node) => node.role?.value === "ListMarker" && /\d/u.test(node.name!.value))
      .map((node) => node.name!.value.replace(/\D/gu, "")), ["1", "2", "3"]);
  } finally {
    await closePages(open.browser);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S4
test("the box of an Arabic task changes its own line, and a refusal beside it does not move its bullet side", async (t) => {
  const open = await shown(t, LISTS);
  if (!open) return;
  try {
    const { page } = open;
    const box = page.locator(`${CONTENT} li`, { hasText: "مهمة عربية" }).locator("input.myst-checkbox");
    await box.click();
    const sent = await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .find((message) => message.type === "previewCheckboxToggle"), undefined, { timeout: TIMEOUT_MS });
    const toggle = await sent.jsonValue() as unknown as { line: number; column: number; checked: boolean; editId: string; documentId: string; revision: number; requestId: number };
    const plan = planCheckboxToggle(LISTS, toggle.line, toggle.column, toggle.checked);
    assert.ok("edit" in plan, JSON.stringify(plan));
    const edited = LISTS.slice(0, plan.edit.start) + plan.edit.text + LISTS.slice(plan.edit.end);
    assert.deepEqual(edited.split("\n").filter((line, index) => line !== LISTS.split("\n")[index]), ["- [ ] مهمة عربية"]);

    await page.evaluate((message) => window.dispatchEvent(new MessageEvent("message", { data: {
      type: "previewCheckboxResult", documentId: message.documentId, revision: message.revision, requestId: message.requestId,
      editId: message.editId, error: "The document changed.",
    } })), toggle);
    await page.waitForSelector(`${CONTENT} .myst-checkbox-refusal`, { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal(await page.locator(`${CONTENT} li`, { hasText: "مهمة عربية" }).evaluate((item) => getComputedStyle(item).direction), "rtl");
  } finally {
    await closePages(open.browser);
  }
});

test("left-to-right items stay where they were, and a document of English lists looks the same", async (t) => {
  const open = await shown(t, LISTS);
  if (!open) return;
  try {
    const places = (items: readonly MeasuredItem[]) => items.filter((item) => item.direction === "ltr")
      .map(({ text, left, textLeft, lineTop, inkLeft }) => ({ text, left, textLeft, lineTop, inkLeft }));
    const now = places(await measure(open.page));
    await asBefore(open.page);
    const before = await measure(open.page);
    assert.ok(before.find((item) => item.text === "مرحبا بالعالم")!.inkLeft > 3, "as before, an Arabic bullet was on the left");
    const beforeTexts = new Map(before.map((item) => [item.text, item]));
    assert.deepEqual(now, now.map((item) => {
      const { text, left, textLeft, lineTop, inkLeft } = beforeTexts.get(item.text)!;
      return { text, left, textLeft, lineTop, inkLeft };
    }));
  } finally {
    await closePages(open.browser);
  }
  const english = await shown(t, LISTS.split("\n").filter((line) => !/[֐-ۿ]/u.test(line)).join("\n"));
  if (!english) return;
  try {
    await measure(english.page);
    const now = await english.page.screenshot({ fullPage: true });
    await asBefore(english.page);
    await drawn(english.page);
    assert.ok(now.equals(await english.page.screenshot({ fullPage: true })), "the same picture");
  } finally {
    await closePages(english.browser);
  }
});

const ITEM_KINDS = [
  "- فقرة أولى", "", "  A second paragraph in English.", "",
  "- ## عنوان", "",
  "- **مهم** جدا", "",
  "- npm مرحبا", "",
  "- `code` مرحبا", "",
  "- 12345", "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S2
// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S4
test("an item takes the direction of its first paragraph or heading, and its later paragraphs keep their own", async (t) => {
  const open = await shown(t, ITEM_KINDS);
  if (!open) return;
  try {
    assertSides(await measure(open.page), [["فقرة أولى", "right"], ["عنوان", "right"], ["مهم", "right"], ["npm مرحبا", "left"], ["code", "left"], ["12345", "left"]]);
    const blocks = await open.page.locator(`${CONTENT} li > :is(p, h2)`).evaluateAll((elements) => elements
      .map((element) => [element.getAttribute("dir"), getComputedStyle(element).direction]));
    assert.deepEqual(blocks, [[null, "rtl"], ["auto", "ltr"], [null, "rtl"], [null, "rtl"], [null, "ltr"], [null, "ltr"], [null, "ltr"]]);
  } finally {
    await closePages(open.browser);
  }
});

// The preview keeps no dir of raw HTML, so this list is left-to-right and each item follows its text.
const QUOTED = [
  "> - English quoted", "> - عنصر مقتبس", "",
  "<ul dir=\"rtl\">", "<li>عنصر خام</li>", "<li>raw English item</li>", "</ul>", "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S4
test("a list in a block quote and a raw right-to-left list keep every bullet inside their box", async (t) => {
  const open = await shown(t, QUOTED);
  if (!open) return;
  try {
    const items = await measure(open.page, CONTENT, `${CONTENT} :is(blockquote, ul.okf-html-block)`);
    assertSides(items, [["English quoted", "left"], ["عنصر مقتبس", "right"], ["عنصر خام", "right"], ["raw English item", "left"]]);
  } finally {
    await closePages(open.browser);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S4
test("an exported HTML file has the bullets, numbers and boxes on the same sides as the preview", async (t) => {
  const open = await shown(t, LISTS);
  if (!open) return;
  try {
    const { html } = buildHtmlExport(await takeSnapshot(open.page), { stem: "lists", maxContentWidth: 0, imageData: () => undefined });
    const file = path.join(path.dirname(open.pagePath), "export.html");
    fs.writeFileSync(file, html);
    const exported = await open.browser.newPage({ viewport: { width: 900, height: 900 } });
    await exported.goto(pathToFileURL(file).href);
    assertSides(await measure(exported), SIDES);
  } finally {
    await closePages(open.browser);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S4
test("the bullets stay on the side of their text after edit mode and after an item is changed to Arabic", async (t) => {
  const source = "# Edited\n\n- English item one\n- English item two\n- عنصر\n";
  const open = await shown(t, source);
  if (!open) return;
  try {
    const { page, pagePath } = open;
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await page.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']", { timeout: TIMEOUT_MS });
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await page.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='off']", { timeout: TIMEOUT_MS });
    assertSides(await measure(page), [["English item one", "left"], ["English item two", "left"], ["عنصر", "right"]]);

    const oldHtml = fs.readFileSync(pagePath, "utf8");
    const nextPath = await buildPage(source.replace("English item two", "عنصر ثان"), undefined, pagePath);
    const patch = planContentPatch(oldHtml, fs.readFileSync(nextPath, "utf8"))!;
    assert.ok(patch, "the new text renders as a content patch");
    await page.evaluate((contentHtml) => {
      const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
        .find((message) => message.type === "previewReady")!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
      } }));
    }, patch.contentHtml);
    await page.waitForFunction(() => document.getElementById("sphinx-myst-preview-content")!.textContent!.includes("عنصر ثان"),
      undefined, { timeout: TIMEOUT_MS });
    assertSides(await measure(page), [["English item one", "left"], ["عنصر ثان", "right"], ["عنصر", "right"]]);
  } finally {
    await closePages(open.browser);
  }
});

/** A right-to-left item, and one nested in it, holding blocks that are not text of the item. */
const BLOCKS = [
  "- عنصر", "",
  "  ```js", "  // مرحبا", "  print(\"hello\");", "  ```", "",
  "  | one | two |", "  | --- | --- |", "  | 1 | 2 |", "",
  "  $$", "  a = b + 1.", "  $$", "",
  "  ````{note}", "  A note (here).", "", "  ```js", "  noted();", "  ```", "  ````", "",
  "  ```mermaid", "  flowchart LR", "    A --> B", "  ```", "",
  "  ![picture](missing.png)", "",
  "  <div>Raw block (here).</div>", "",
  "  <div>כתוב (כאן).</div>", "",
  "  - ابن", "",
  "    ```js", "    nested();", "    ```", "",
].join("\n");

/** Whether `last` is painted right of `first` in the first element of `selector`, as left-to-right text is. */
const paintedInOrder = (page: Page, selector: string, first: string, last: string): Promise<boolean> =>
  page.locator(selector).first().evaluate((element, [from, to]) => {
    const leftOf = (character: string): number => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const at = node.textContent!.indexOf(character);
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + 1);
        return range.getBoundingClientRect().left;
      }
      throw new Error(`no ${character} in ${element.textContent}`);
    };
    return leftOf(to) > leftOf(from);
  }, [first, last] as const);

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S5
test("the other blocks of a right-to-left item stay left-to-right and on the left", async (t) => {
  const open = await shown(t, BLOCKS);
  if (!open) return;
  try {
    const { page } = open;
    const item = `${CONTENT} > ul > li`;
    const blocks = await page.locator(`${item} > :not(p, ul)`).evaluateAll((elements) => elements.map((element) => ({
      tag: element.tagName.toLowerCase(),
      direction: getComputedStyle(element).direction,
      offset: Math.round(element.getBoundingClientRect().left - element.parentElement!.getBoundingClientRect().left),
      turned: [...element.querySelectorAll("*")].filter((inner) => getComputedStyle(inner).direction === "rtl").length,
    })));
    assert.deepEqual(blocks, ["pre", "table", "div", "aside", "figure", "img", "div", "div"].map((tag, index) => ({
      // The last block is raw HTML holding Hebrew text of its own: it follows that text.
      tag, direction: index === 7 ? "rtl" : "ltr", offset: 0, turned: 0,
    })));
    assert.equal(await page.locator(`${item} li > pre`).evaluate((code) => getComputedStyle(code).direction), "ltr");
    assert.ok(await paintedInOrder(page, `${item} > pre`, "p", ";"), "the semicolon stays at the end of the code");
    assert.ok(await paintedInOrder(page, `${item} > table`, "o", "t"), "the columns keep their order");
  } finally {
    await closePages(open.browser);
  }
});

/** An item holding a figure and an image of each alignment; the centred ones first, clear of the floats. */
const alignedItem = (text: string): string[] => [`- ${text}`, "", ...["center", "left", "right"].flatMap((align) => [
  "  ```{figure} missing.png", `  :align: ${align}`, "", "  A caption.", "  ```", "",
  "  ```{image} missing.png", `  :align: ${align}`, "  ```", "",
])];

// The heading clears the floats of the first item.
const ALIGNED = [...alignedItem("عنصر"), "## Between", "", ...alignedItem("English")].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S5
test("an aligned figure or picture of a right-to-left item keeps the margins it has in a left-to-right one", async (t) => {
  const open = await shown(t, ALIGNED);
  if (!open) return;
  try {
    const margins = await open.page.locator(`${CONTENT} > ul > li`).evaluateAll((items) => items.map((item) => ({
      direction: getComputedStyle(item).direction,
      aligned: [...item.querySelectorAll<HTMLElement>(":scope > [class*='align-']")].map((element) => {
        const style = getComputedStyle(element);
        const inEm = (value: string): number => Math.round(parseFloat(value) / parseFloat(style.fontSize) * 100) / 100;
        return {
          tag: element.tagName.toLowerCase(), align: element.className.match(/align-(\w+)/u)![1]!,
          left: inEm(style.marginLeft), right: inEm(style.marginRight),
        };
      }),
    })));
    assert.deepEqual(margins.map((item) => item.direction), ["rtl", "ltr"]);
    const [arabic, english] = margins.map((item) => item.aligned);
    assert.deepEqual(arabic!.map(({ tag, align }) => `${tag} ${align}`),
      ["figure center", "img center", "figure left", "img left", "figure right", "img right"]);
    // A centred picture shares the free room, which differs between the two items: its two margins stay equal.
    const comparable = ({ tag, align, left, right }: (typeof english & object)[number]) =>
      ({ tag, align, ...(align === "center" ? { centred: left === right } : { left, right }) });
    assert.deepEqual(arabic!.map(comparable), english!.map(comparable));
    assert.deepEqual(arabic!.filter(({ align }) => align === "left").map(({ right }) => right), [1.4, 1.4]);
    assert.deepEqual(arabic!.filter(({ align }) => align === "right").map(({ left }) => left), [1.4, 1.4]);
  } finally {
    await closePages(open.browser);
  }
});

const INLINE = "مرحبا `print(\"a\");` و $x+1.$ هنا\n\n> مرحبا\n>\n> ```\n> quoted();\n> ```\n";

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S5
test("inline code, a formula and a code block read left to right inside right-to-left text", async (t) => {
  const open = await shown(t, INLINE);
  if (!open) return;
  try {
    const { page } = open;
    assert.equal(await page.locator(`${CONTENT} > p`).evaluate((text) => getComputedStyle(text).direction), "rtl");
    assert.ok(await paintedInOrder(page, `${CONTENT} > p > code`, "p", ";"), "the semicolon stays at the end of the inline code");
    assert.ok(await paintedInOrder(page, `${CONTENT} .math-inline`, "x", "."), "the dot stays at the end of the formula");
    assert.ok(await paintedInOrder(page, `${CONTENT} blockquote pre`, "q", ";"), "a code block of a right-to-left quote");
  } finally {
    await closePages(open.browser);
  }
});

const TOC = "[TOC]\n\n## مقدمة\n\n## English section\n\n### قسم فرعي\n";

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S4
test("an Arabic entry of a table of contents in the page has its bullet on the right", async (t) => {
  const open = await shown(t, TOC);
  if (!open) return;
  try {
    const items = await measure(open.page, `${CONTENT} nav.okf-toc`, CONTENT, 1.4);
    assertSides(items, [["مقدمة", "right"], ["English section", "left"], ["قسم فرعي", "right"]], 1.4);
    // The indent of an entry of the other direction is that of this list, 1.4em, not the 2em of other lists.
    const indents = await open.page.locator(`${CONTENT} nav.okf-toc li:dir(rtl)`).evaluateAll((entries) => entries
      .map((entry) => parseFloat(getComputedStyle(entry).marginRight) / parseFloat(getComputedStyle(entry).fontSize)));
    assert.equal(indents.length, 2);
    for (const indent of indents) assert.ok(Math.abs(indent - 1.4) < 0.01, `an indent of 1.4em: ${indent}`);
  } finally {
    await closePages(open.browser);
  }
});

test("a list of the properties table with an Arabic value looks as it did", async (t) => {
  const source = "---\ntags:\n  - مرحبا\n  - english\n---\n\n# Title\n";
  const properties = analyzeFrontmatter({ schemaFiles: nodeSchemaFiles, filePath: "/nowhere/a.md", sourceText: source, strictAdditionalProperties: false });
  const pagePath = await buildPage(source, properties);
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    const list = page.locator(`${CONTENT} .okf-list-preview`);
    assert.equal(await list.locator("li").first().textContent(), "مرحبا");
    await hideFloating(page);
    await drawn(page);
    const now = await list.screenshot();
    await asBefore(page);
    await drawn(page);
    assert.ok(now.equals(await list.screenshot()), "the same picture");
  } finally {
    await closePages(browser);
  }
});
