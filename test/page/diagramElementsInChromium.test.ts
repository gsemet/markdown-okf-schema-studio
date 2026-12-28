/**
 * The highlight of a comment on an element of a Mermaid flowchart (CR 696), on the real session and
 * the real page in Chromium, through the web host: where it stands against the drawn element, at three
 * zooms and with `:width:`, what opens its thread, and what is told when the element is not there.
 * The drawing is a picture, so the drawn element is measured in a copy of its SVG laid over it.
 * Skipped, with a message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { build } from "esbuild";
import type { Frame, Page } from "playwright-core";

import { type DiagramTarget } from "../../src/core/comments/diagramTarget";
import { serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import type { ExportSnapshot } from "../../src/core/export/exportSnapshot";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { callStudio, launchHost, openHostPage, shownFrame, startStudio } from "../host-web/hostPage";
import { TIMEOUT_MS } from "./chromiumPage";

const CHART = [
  "```mermaid",
  "flowchart LR",
  "  A[Request] --> B[Review]",
  "  B -->|yes| C[Merge]",
  "  subgraph Two more",
  "    D --> E",
  "  end",
  "```",
];
const WIDE = [
  "```{mermaid}",
  ":width: 320px",
  "",
  "flowchart TD",
  "  one[One] --> two[Two]",
  "```",
];

const at = (line: number, column: number): { line: number; column: number } => ({ line, column });
const BOX: DiagramTarget = { kind: "diagram", diagram: 1, element: "box", id: "B", start: at(2, 19), end: at(2, 26), text: "[Review]" };
const ARROW: DiagramTarget = { kind: "diagram", diagram: 1, element: "arrow", from: "B", to: "C", start: at(3, 5), end: at(3, 12), text: "-->|yes|" };
const SUBGRAPH: DiagramTarget = { kind: "diagram", diagram: 1, element: "subgraph", start: at(4, 12), end: at(4, 19), text: "Two more" };
const GONE: DiagramTarget = { kind: "diagram", diagram: 1, element: "box", id: "Z", start: at(2, 1), end: at(2, 6), text: "[Gone]" };
const SIZED: DiagramTarget = { kind: "diagram", diagram: 1, element: "box", id: "two", start: at(2, 20), end: at(2, 24), text: "[Two]" };

interface Thread { id: string; chart: readonly string[]; target: DiagramTarget; resolved?: boolean }

/** A document of one section per chart, each chart between the markers of its threads. */
function documentWith(threads: readonly Thread[]): string {
  const sections = [...new Set(threads.map((thread) => thread.chart))].map((chart, index) => {
    const own = threads.filter((thread) => thread.chart === chart);
    const blocks = own.map((thread) => serializeThreadBlock(thread.id, thread.resolved === true,
      [{ id: `c${thread.id.slice(1)}`, author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: "Who reviews here?" }],
      "\n", thread.target));
    return [`## Chart ${index + 1}`, "",
      ...own.map((thread) => `<!-- COMMENT:${thread.id}:start -->`), "", ...chart, "",
      ...own.map((thread) => `<!-- COMMENT:${thread.id}:end -->`).reverse(), "", ...blocks].join("\n");
  });
  return `# Review\n\n${sections.join("\n\n")}\n\nA closing paragraph.\n`;
}

const THREADS: readonly Thread[] = [
  { id: "t_00000001", chart: CHART, target: BOX },
  { id: "t_00000002", chart: CHART, target: ARROW, resolved: true },
  { id: "t_00000003", chart: CHART, target: SUBGRAPH },
  { id: "t_00000004", chart: CHART, target: BOX },
  { id: "t_00000005", chart: CHART, target: GONE },
  { id: "t_00000006", chart: WIDE, target: SIZED, resolved: true },
];
const DOCUMENT = documentWith(THREADS);

const HIGHLIGHT = "[data-okf-comment-element]";
const POPOVER = "[data-okf-comment-popover]";
const highlight = (id: string): string => `[data-okf-comment-element][data-okf-comment-thread="${id}"]`;
const badge = (id: string): string => `button[data-okf-comment-badge="${id}"]`;
const NOT_FOUND = "Target not found: the commented element is no longer in this diagram.";

interface Rect { left: number; top: number; width: number; height: number }

/**
 * Where the browser draws an element of the diagram of rank `rank` (the picture's SVG, laid over the
 * picture at its size), as the rectangle the highlight must have.
 */
const drawnElement = (frame: Frame, rank: number, kind: string, name: string): Promise<Rect | undefined> =>
  frame.evaluate(({ at, element, wanted }) => {
    const image = document.querySelectorAll<HTMLImageElement>(".myst-diagram img")[at]!;
    const source = decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1));
    const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
    const fonts = root.getAttribute("style") ?? "";
    const svg = document.importNode(root, true) as unknown as SVGSVGElement;
    for (const styled of Array.from(svg.querySelectorAll("style, script"))) styled.remove();
    for (const styled of [svg, ...Array.from(svg.querySelectorAll("[style]"))]) styled.removeAttribute("style");
    // The fonts of the text are declared in the root's style: the drawn element is measured with them.
    svg.style.cssText = fonts;
    const box = image.getBoundingClientRect();
    const host = document.body.appendChild(document.createElement("div"));
    host.style.setProperty("position", "fixed");
    host.style.setProperty("left", `${box.left}px`);
    host.style.setProperty("top", `${box.top}px`);
    svg.setAttribute("width", String(box.width));
    svg.setAttribute("height", String(box.height));
    host.attachShadow({ mode: "open" }).appendChild(svg);
    const found = element === "box"
      ? [svg.querySelector(`g.node[data-id="${wanted}"]`)]
      : element === "subgraph"
        ? [svg.querySelector(`g.cluster[data-id="${wanted}"]`)]
        : [svg.querySelector(`g.edge[data-id="${wanted}"] > path:not(.marker)`), svg.querySelector(`g.edgeLabel[data-id="${wanted}"]`)];
    const rects = found.map((node) => node?.getBoundingClientRect()).filter((rect) => rect && rect.width > 0);
    host.remove();
    if (rects.length === 0) return undefined;
    const margin = element === "arrow" ? 6 : 0;
    const left = Math.min(...rects.map((rect) => rect!.left)) - margin;
    const top = Math.min(...rects.map((rect) => rect!.top)) - margin;
    return { left, top, width: Math.max(...rects.map((rect) => rect!.right)) + margin - left,
      height: Math.max(...rects.map((rect) => rect!.bottom)) + margin - top };
  }, { at: rank, element: kind, wanted: name });

const rectOf = (frame: Frame, selector: string): Promise<Rect> => frame.evaluate((wanted) => {
  const rect = document.querySelector(wanted)!.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}, selector);

const settle = (frame: Frame): Promise<unknown> => frame.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 50)))));

/** The four highlights, each within 1.5 CSS pixels of its element as the browser draws it. */
async function onTheirElements(frame: Frame, when: string): Promise<void> {
  await settle(frame);
  const cases: ReadonlyArray<[string, number, string, string]> = [
    ["t_00000001", 0, "box", "B"], ["t_00000002", 0, "arrow", "L_B_C_0"],
    ["t_00000003", 0, "subgraph", "subGraph0"], ["t_00000006", 1, "box", "two"],
  ];
  for (const [id, rank, kind, name] of cases) {
    await frame.evaluate((selector) => document.querySelector(selector)!.scrollIntoView({ block: "center" }), highlight(id));
    await settle(frame);
    const drawn = await drawnElement(frame, rank, kind, name);
    assert.ok(drawn, `${when}: the drawing holds ${kind} ${name}`);
    const shown = await rectOf(frame, highlight(id));
    for (const side of ["left", "top", "width", "height"] as const) {
      assert.ok(Math.abs(shown[side] - drawn[side]) <= 1.5,
        `${when}: ${kind} ${name} ${side}: highlight ${shown[side]}, drawn ${drawn[side]}`);
    }
  }
}

/** The zoom button of the toolbar, which a narrow frame keeps out of sight. */
const zoom = (frame: Frame, way: "in" | "out"): Promise<void> => frame.dispatchEvent(`[data-sphinx-preview-zoom-${way}]`, "click");

/** A point of the first diagram picture that no highlight covers, from its top left corner. */
const besideHighlights = (frame: Frame): Promise<{ x: number; y: number }> => frame.evaluate(() => {
  const image = document.querySelector(".myst-diagram img")!;
  image.scrollIntoView({ block: "center" });
  const box = image.getBoundingClientRect();
  for (let y = 4; y < box.height; y += 8) {
    for (let x = 4; x < box.width; x += 8) {
      if (document.elementFromPoint(box.left + x, box.top + y) === image) return { x, y };
    }
  }
  throw new Error("the highlights cover the whole picture");
});

/** Turns the preview to its dark theme with the toolbar button, and waits for the new drawing. */
async function darkTheme(frame: Frame): Promise<void> {
  const source = (): Promise<string> => frame.evaluate(() => document.querySelector<HTMLImageElement>(".myst-diagram img")?.src ?? "");
  const before = await source();
  for (let step = 0; step < 4; step += 1) {
    if (await frame.getAttribute("html", "data-sphinx-preview-theme-mode") === "dark") break;
    await frame.dispatchEvent("[data-sphinx-preview-theme-toggle]", "click");
  }
  await frame.waitForFunction((old) => {
    const image = document.querySelector<HTMLImageElement>(".myst-diagram img");
    return image !== null && image.complete && image.src !== old;
  }, before, { timeout: TIMEOUT_MS });
}

const ready = async (frame: Frame): Promise<void> => {
  await frame.waitForFunction((selector) => document.querySelectorAll(selector).length === 4, HIGHLIGHT, { timeout: TIMEOUT_MS });
};

const picture = async (frame: Frame, name: string): Promise<void> => {
  const directory = process.env.STUDIO_EVIDENCE_DIR;
  if (!directory) return;
  fs.mkdirSync(directory, { recursive: true });
  await frame.locator(".myst-diagram").first().evaluate((diagram) => diagram.scrollIntoView({ block: "center" }));
  await settle(frame);
  await (await frame.frameElement()).screenshot({ path: path.join(directory, name) });
};

async function closePopover(frame: Frame): Promise<void> {
  await frame.press("body", "Escape");
  await frame.waitForSelector(POPOVER, { state: "detached", timeout: TIMEOUT_MS });
}

async function opened(frame: Frame, label: string): Promise<string> {
  await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS }).catch(() => assert.fail(`${label}: no popover`));
  return frame.innerText(POPOVER);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S7
test("the element of a thread is highlighted where it is drawn and opens the thread", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text: DOCUMENT, mode: "readwrite", files: { "doc.md": DOCUMENT } });
      await ready(frame);
      await onTheirElements(frame, "at 100%");
      await picture(frame, "highlights-light.png");

      assert.equal(await frame.getAttribute(highlight("t_00000002"), "data-okf-comment-resolved"), "true");
      // Resolved: a dotted frame around a box, a dashed line along an arrow.
      const styleOf = (selector: string, property: string): Promise<string> => frame.evaluate(
        ({ wanted, name }) => getComputedStyle(document.querySelector(wanted)!).getPropertyValue(name), { wanted: selector, name: property });
      assert.equal(await styleOf(highlight("t_00000006"), "border-top-style"), "dotted");
      assert.equal(await styleOf(highlight("t_00000001"), "border-top-style"), "solid");
      assert.match(await styleOf(`${highlight("t_00000002")} path`, "stroke-dasharray"), /^2(?:px)?, 3(?:px)?$/u);
      assert.equal(await frame.locator(highlight("t_00000004")).count(), 0, "one highlight for two threads on one element");
      assert.equal(await frame.locator(badge("t_00000004")).count(), 1);
      assert.equal(await frame.locator(badge("t_00000005")).count(), 1);
      assert.equal(await frame.locator("[data-okf-comment-orphan]").count(), 0, "a lost element orphans no thread");
      const layers = await frame.evaluate((selector) => Object.fromEntries(Array.from(document.querySelectorAll<HTMLElement>(selector))
        .map((box) => [box.getAttribute("data-okf-comment-thread"), Number(box.style.zIndex)])), HIGHLIGHT);
      assert.ok(layers.t_00000001! > layers.t_00000003!, "the smaller of two elements is on top");

      await frame.click(badge("t_00000005"));
      assert.match(await opened(frame, "badge of a lost element"), new RegExp(NOT_FOUND.replaceAll(".", "\\."), "u"));
      await closePopover(frame);

      // Reading mode: a click, then the keyboard, on a box and on an arrow.
      await frame.click(highlight("t_00000001"));
      assert.doesNotMatch(await opened(frame, "click on a box"), /Target not found/u);
      await closePopover(frame);
      await frame.focus(highlight("t_00000002"));
      await frame.press(highlight("t_00000002"), "Enter");
      await opened(frame, "Enter on an arrow");
      await closePopover(frame);
      await frame.focus(highlight("t_00000003"));
      await frame.press(highlight("t_00000003"), " ");
      await opened(frame, "Space on a subgraph");
      await closePopover(frame);

      const widthOfBox = async (): Promise<number> => (await rectOf(frame, highlight("t_00000001"))).width;
      const full = await widthOfBox();
      for (let step = 0; step < 3; step += 1) await zoom(frame, "out");
      await onTheirElements(frame, "zoomed out");
      assert.ok(await widthOfBox() < full - 5, "the highlight follows the zoom out");
      for (let step = 0; step < 13; step += 1) await zoom(frame, "in");
      await onTheirElements(frame, "zoomed in");
      // A picture keeps its own size at most: zoomed in, the highlight is as wide as at 100% again.
      assert.ok(Math.abs(await widthOfBox() - full) <= 1.5, "the highlight follows the zoom in");
      for (let step = 0; step < 10; step += 1) await zoom(frame, "out");

      // Edit mode: the highlight opens the thread, a press beside it still opens the block editor.
      await frame.press("body", "e");
      await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
      await settle(frame);
      await frame.click(highlight("t_00000001"));
      await opened(frame, "click on a box in edit mode");
      assert.equal(await frame.locator("[data-sphinx-preview-block-editor]").count(), 0);
      await closePopover(frame);
      await frame.focus(highlight("t_00000001"));
      await frame.press(highlight("t_00000001"), "Enter");
      await opened(frame, "Enter on a box in edit mode");
      await closePopover(frame);
      await frame.locator(".myst-diagram img").first().click({ position: await besideHighlights(frame) });
      await frame.waitForSelector("textarea", { timeout: TIMEOUT_MS });
      await frame.press("textarea", "Escape");
      await frame.waitForSelector("textarea", { state: "detached", timeout: TIMEOUT_MS });
      await ready(frame);
      await onTheirElements(frame, "after the block editor");

      // A new drawing: another theme, then another label.
      await darkTheme(frame);
      await ready(frame);
      await onTheirElements(frame, "after a theme change");
      await picture(frame, "highlights-dark.png");
      const edited = DOCUMENT.replace("A[Request]", "A[A much longer request than before]");
      assert.equal(await callStudio(page, "setText", edited), "done");
      await frame.waitForTimeout(500);
      await ready(frame);
      await onTheirElements(frame, "after an edit");

      // Comments hidden: no highlight shows.
      await frame.dispatchEvent("[data-sphinx-preview-comments-toggle]", "click");
      await settle(frame);
      assert.equal(await frame.locator(`${HIGHLIGHT}:visible`).count(), 0);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

/**
 * `text` with its threads about the whole diagram: each target element goes, and as many blank lines
 * follow its thread block, so that every source line below keeps its number.
 */
const withoutTargets = (text: string): string => text.replace(/(<target [\s\S]*?<\/target>\n)([\s\S]*?-->)/gu,
  (_all, target: string, rest: string) => `${rest}${"\n".repeat(target.split("\n").length - 1)}`);

/** The ids Mermaid gives a drawing differ from one page to the next: they are taken out. */
const sameIds = (text: string): string => text.replace(/(?:drawing|mermaid)-\d+/gu, "drawing");

/**
 * What a copy of the whole content puts on the clipboard: the copy event of the selection, answered by
 * the page's own listener. The event is made here, a key press reaches no clipboard without a window.
 */
const copied = (frame: Frame): Promise<{ markdown: string; html: string }> => frame.evaluate(() => {
  const content = document.querySelector("#sphinx-myst-preview-content")!;
  const range = document.createRange();
  range.selectNodeContents(content);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
  const data = new DataTransfer();
  content.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
  return { markdown: data.getData("text/plain"), html: data.getData("text/html") };
});

/** The file "Export to HTML" writes: the page's own snapshot of the content, built as the host builds it. */
async function exported(frame: Frame): Promise<string> {
  const taken = await build({
    stdin: { contents: 'import { takeExportSnapshot } from "./src/page/modules/exportSnapshot"; globalThis.__snapshot = () => takeExportSnapshot(document, window);', resolveDir: path.resolve(__dirname, "../.."), loader: "ts" },
    bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
  });
  const snapshot = await frame.evaluate(`${taken.outputFiles[0]!.text}\n__snapshot()`) as ExportSnapshot;
  return buildHtmlExport(snapshot, { stem: "review", maxContentWidth: 0, imageData: () => undefined }).html;
}

/** What the page holds: the diagrams and the text of the content. */
const contentOf = (frame: Frame): Promise<string> => frame.evaluate(() => {
  const copy = document.querySelector("#sphinx-myst-preview-content")!.cloneNode(true) as Element;
  for (const added of Array.from(copy.querySelectorAll("button[data-okf-comment-badge], button[data-okf-comment-badge] *"))) added.remove();
  return Array.from(copy.querySelectorAll(".myst-diagram"), (diagram) => diagram.innerHTML.replace(/drawing-\d+|mermaid-\d+/gu, "drawing"))
    .join("\n") + copy.textContent!.replace(/\s+/gu, " ");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S4
test("a highlight changes neither the drawing nor the content, and a page with no diagram target reads no drawing",
  { timeout: 6 * TIMEOUT_MS }, async (t) => {
    const browser = await launchHost(t);
    if (!browser) return;
    try {
      const whole = withoutTargets(DOCUMENT);
      assert.ok(!whole.includes("<target"), "the comparison document holds no target");
      const shown: Record<string, { content: string; layouts: number; markdown: string; html: string; file: string }> = {};
      for (const [label, text] of [["targeted", DOCUMENT], ["whole", whole]] as const) {
        const counted = async (page: Page): Promise<void> => {
          await page.addInitScript(() => {
            (window as unknown as { __layouts: number }).__layouts = 0;
            const attach = Element.prototype.attachShadow;
            Element.prototype.attachShadow = function (init) {
              (window as unknown as { __layouts: number }).__layouts += 1;
              return attach.call(this, init);
            };
          });
        };
        const { context, page } = await openHostPage(browser, [], counted);
        try {
          const frame = await startStudio(page, { text, mode: "readwrite", files: { "doc.md": text } });
          await frame.waitForFunction(() => document.querySelectorAll(".myst-diagram img").length === 2, undefined, { timeout: TIMEOUT_MS });
          if (label === "targeted") await ready(frame);
          await settle(frame);
          const layouts = await (await shownFrame(page)).evaluate(() => (window as unknown as { __layouts: number }).__layouts);
          const content = await contentOf(frame);
          const file = sameIds(await exported(frame));
          const copy = await copied(frame);
          shown[label] = { content, layouts, file, markdown: copy.markdown, html: sameIds(copy.html) };
        } finally {
          await context.close();
        }
      }
      assert.equal(shown.targeted!.content, shown.whole!.content);
      // The Markdown copy is the source under the selection: the thread blocks in it keep their targets.
      assert.match(shown.whole!.markdown, /A\[Request\] --> B\[Review\]/u);
      assert.equal(withoutTargets(shown.targeted!.markdown), shown.whole!.markdown);
      assert.match(shown.whole!.html, /myst-diagram/u);
      assert.equal(shown.targeted!.html, shown.whole!.html);
      assert.match(shown.whole!.file, /myst-diagram/u);
      assert.equal(shown.targeted!.file, shown.whole!.file);
      assert.equal(shown.whole!.layouts, 0);
      assert.equal(shown.targeted!.layouts, 2, "each targeted drawing is laid out once");
    } finally {
      await browser.close();
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S2
test("a diagram that fails to draw keeps its thread, told as not found", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const text = documentWith([{ id: "t_00000001", chart: ["```mermaid", "flowchart LR", "  A[Request] --> B[Review]", "  linkStyle 7 stroke:red", "```"], target: BOX }]);
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text, mode: "readwrite", files: { "doc.md": text } });
      await frame.waitForSelector(badge("t_00000001"), { timeout: TIMEOUT_MS });
      assert.equal(await frame.locator(HIGHLIGHT).count(), 0);
      await frame.click(badge("t_00000001"));
      assert.ok((await opened(frame, "badge of a failed drawing")).includes(NOT_FOUND));
      assert.equal(await frame.locator("[data-okf-comment-orphan]").count(), 0);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S3
test("an element the drawing does not hold gets the badge and the line, not a highlight", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const text = documentWith([{ id: "t_00000001", chart: CHART, target: BOX }]);
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text, mode: "readwrite", files: { "doc.md": text } });
      await frame.waitForSelector(highlight("t_00000001"), { timeout: TIMEOUT_MS });
      // The same drawing, with the node of the box under another name.
      await frame.evaluate(() => {
        const image = document.querySelector<HTMLImageElement>(".myst-diagram img")!;
        image.src = image.src.replaceAll(encodeURIComponent('data-id="B"'), encodeURIComponent('data-id="Other"'));
      });
      await frame.waitForSelector(badge("t_00000001"), { timeout: TIMEOUT_MS });
      assert.equal(await frame.locator(HIGHLIGHT).count(), 0);
      await frame.click(badge("t_00000001"));
      assert.ok((await opened(frame, "badge of a missing element")).includes(NOT_FOUND));
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
