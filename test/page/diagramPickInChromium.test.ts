/**
 * Picking a box, an arrow or a subgraph of a drawn Mermaid flowchart (CR 698), on the real session and
 * the real page in Chromium, through the web host: where the outline stands, what a click does, the
 * comment and the "Set target" it leads to, and where nothing is offered. Skipped, with a message, when
 * no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { build } from "esbuild";
import type { Frame, Page } from "playwright-core";

import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { readFlowchart } from "../../src/core/comments/flowchartSource";
import { codeTargetAt } from "../../src/core/comments/codeTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import type { ExportSnapshot } from "../../src/core/export/exportSnapshot";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { appState, callStudio, launchHost, openHostPage, startStudio } from "../host-web/hostPage";
import { TIMEOUT_MS } from "./chromiumPage";

const CHART = [
  "```mermaid",
  "flowchart LR",
  "  A[Request] --> B[Review]",
  "  B -->|yes| C[Merge]",
  "  subgraph Two words",
  "    D --> E",
  "  end",
  "```",
];
const ALONE = ["```mermaid", "flowchart LR", "  subgraph Only words", "    f --> g", "  end", "```"];
const WIDE = ["```{mermaid}", ":width: 320px", "", "flowchart TD", "  one[One] --> two[Two]", "```"];
const PIE = ["```mermaid", "pie", "  \"Reviewed\" : 1", "```"];
const BROKEN = ["```mermaid", "flowchart LR", "  A[Request] --> B[Review]", "  linkStyle 7 stroke:red", "```"];

const thread = (id: string, target?: Parameters<typeof serializeThreadBlock>[4]): string => serializeThreadBlock(id, false,
  [{ id: `c${id.slice(1)}`, author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: "Who reviews here?" }], "\n", target);
const around = (id: string, chart: readonly string[], block: string): string[] =>
  [`<!-- COMMENT:${id}:start -->`, "", ...chart, "", `<!-- COMMENT:${id}:end -->`, "", block];

const PLAIN = ["# Review", "", "Plain words above.", "", "## One", "", ...CHART, "", "## Two", "", ...ALONE, "",
  "## Three", "", ...WIDE, "", "## Four", "", ...PIE, "", "A closing paragraph.", ""].join("\n");

const OUTLINE = "[data-okf-comment-pick-outline]";
const HOVER = "[data-okf-comment-pick-outline][data-okf-comment-pick-state=\"hover\"]";
const PICKED = "[data-okf-comment-pick-outline][data-okf-comment-pick-state=\"picked\"]";
const COMMENT = "button[data-okf-comment-create=\"element\"]";
const SET_TARGET = "[data-okf-comment-retarget=\"element\"]";
const BOX = "[data-okf-comment-compose]";
const POPOVER = "[data-okf-comment-popover]";
const HIGHLIGHT = "[data-okf-comment-element]";

interface Rect { left: number; top: number; width: number; height: number }
interface Point { x: number; y: number }

const settle = (frame: Frame): Promise<unknown> => frame.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)))));

const rectOf = (frame: Frame, selector: string): Promise<Rect> => frame.evaluate((wanted) => {
  const rect = document.querySelector(wanted)!.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}, selector);

/** An element as drawn; `middle`: a point on it; `rise`: how much an arrow climbs over 20 units around that point. */
type Drawn = Rect & { middle: Point; rise: number };

/** Where the browser draws an element of the diagram of rank `rank`. */
async function drawn(frame: Frame, rank: number, kind: string, name: string): Promise<Drawn> {
  await frame.evaluate((at) => document.querySelectorAll(".myst-diagram img")[at]!.scrollIntoView({ block: "center", inline: "start" }), rank);
  await settle(frame);
  const first = await measure(frame, rank, kind, name);
  // A zoomed drawing is wider than the window: bring the element into it.
  const outside = await frame.evaluate(({ x, y }) => x < 8 || y < 60 || x > window.innerWidth - 8 || y > window.innerHeight - 8, first.middle);
  if (!outside) return first;
  await frame.evaluate(({ at, x, y }) => {
    const left = x - window.innerWidth / 2;
    const top = y - window.innerHeight / 2;
    for (let held = document.querySelectorAll(".myst-diagram img")[at]!.parentElement; held; held = held.parentElement) {
      if (held.scrollWidth > held.clientWidth && getComputedStyle(held).overflowX !== "visible") { held.scrollLeft += left; break; }
    }
    window.scrollBy(0, top);
  }, { at: rank, ...first.middle });
  await settle(frame);
  return measure(frame, rank, kind, name);
}

async function measure(frame: Frame, rank: number, kind: string, name: string): Promise<Drawn> {
  const found = await frame.evaluate(({ at, element, wanted }) => {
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
    const line = element === "arrow" ? svg.querySelector<SVGPathElement>(`g.edge[data-id="${wanted}"] > path:not(.marker)`) : null;
    const nodes = element === "box"
      ? [svg.querySelector(`g.node[data-id="${wanted}"]`)]
      : element === "subgraph"
        ? [svg.querySelector(`g.cluster[data-id="${wanted}"]`)]
        : [line, svg.querySelector(`g.edgeLabel[data-id="${wanted}"]`)];
    const rects = nodes.map((node) => node?.getBoundingClientRect()).filter((rect) => rect && rect.width > 0);
    let middle = { x: 0, y: 0 };
    let rise = 0;
    if (line) {
      const half = line.getTotalLength() / 2;
      rise = line.getPointAtLength(half + 10).y - line.getPointAtLength(half - 10).y;
      const on = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()!);
      middle = { x: on.x, y: on.y };
    }
    host.remove();
    if (rects.length === 0) return undefined;
    const margin = element === "arrow" ? 6 : 0;
    const left = Math.min(...rects.map((rect) => rect!.left)) - margin;
    const top = Math.min(...rects.map((rect) => rect!.top)) - margin;
    const width = Math.max(...rects.map((rect) => rect!.right)) + margin - left;
    const height = Math.max(...rects.map((rect) => rect!.bottom)) + margin - top;
    if (element === "box") middle = { x: left + width / 2, y: top + height / 2 };
    // Inside the border of a subgraph, beside every box it holds.
    if (element === "subgraph") middle = { x: left + 3, y: top + 3 };
    return { left, top, width, height, middle, rise };
  }, { at: rank, element: kind, wanted: name });
  assert.ok(found, `the drawing holds ${kind} ${name}`);
  return found;
}

/** The place of a point of the frame in the page, where the mouse is. */
async function inPage(frame: Frame, point: Point): Promise<Point> {
  const box = (await (await frame.frameElement()).boundingBox())!;
  return { x: box.x + point.x, y: box.y + point.y };
}

async function hover(page: Page, frame: Frame, point: Point): Promise<void> {
  const at = await inPage(frame, point);
  await page.mouse.move(at.x, at.y);
  await settle(frame);
}

async function click(page: Page, frame: Frame, point: Point): Promise<void> {
  await hover(page, frame, point);
  const at = await inPage(frame, point);
  await page.mouse.click(at.x, at.y);
  await settle(frame);
}

const count = (frame: Frame, selector: string): Promise<number> => frame.locator(selector).count();

function sameRect(shown: Rect, expected: Rect, label: string): void {
  for (const side of ["left", "top", "width", "height"] as const) {
    assert.ok(Math.abs(shown[side] - expected[side]) <= 1.5, `${label} ${side}: outline ${shown[side]}, drawn ${expected[side]}`);
  }
}

const evidence = async (frame: Frame, name: string): Promise<void> => {
  const directory = process.env.STUDIO_EVIDENCE_DIR;
  if (!directory) return;
  fs.mkdirSync(directory, { recursive: true });
  await (await frame.frameElement()).screenshot({ path: path.join(directory, name) });
};

async function studio(page: Page, text: string, diagrams: number, files: Record<string, string> = {},
  urls: Record<string, string[]> = {}): Promise<Frame> {
  const frame = await startStudio(page, { text, mode: "readwrite", files: { "doc.md": text, ...files }, urls });
  await frame.waitForFunction((wanted) => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
    .filter((image) => image.complete && image.naturalWidth > 0).length === wanted, diagrams, { timeout: TIMEOUT_MS });
  // The page moves once more while the diagrams and their fonts take their place.
  const places = (): Promise<string> => frame.evaluate(() => JSON.stringify(Array.from(document.querySelectorAll(".myst-diagram img, [data-okf-comment-badge]"), (element) => element.getBoundingClientRect())));
  for (let step = 0, last = "", same = 0; step < 100 && same < 4; step += 1) {
    await frame.waitForTimeout(100);
    const now = await places();
    same = now === last ? same + 1 : 0;
    last = now;
  }
  return frame;
}

/** The document after the `changes`th change. */
async function changed(page: Page, frame: Frame, changes: number): Promise<string> {
  for (let step = 0; step < 100; step += 1) {
    const heard = (await appState(page)).changes;
    if (heard.length >= changes) {
      await settle(frame);
      return heard[heard.length - 1]!;
    }
    await frame.waitForTimeout(100);
  }
  assert.fail(`no change ${changes}: ${await frame.evaluate(() => document.body.innerText.slice(0, 2000))}`);
}

/** What the init script below keeps, in the application's page and in the Studio's frame. */
interface Probes {
  /** The messages the Studio's page posted. */
  __sent: Array<{ type: string; line?: number }>;
  /** The types of the messages of the Studio's page that never reach the Studio. */
  __silent: string[];
  /** The next "Set target" reaches the Studio with an id the document does not hold. */
  __tamper?: boolean;
  /** What a host message must carry for the page to take it. */
  __identity?: { documentId: string; revision: number; requestId: number };
}

/** Listens ahead of the Studio's own listeners: the script runs before the Studio is made. */
const probes = (page: Page): Promise<unknown> => page.addInitScript(() => {
  const held = window as unknown as Probes;
  held.__sent = [];
  held.__silent = [];
  window.addEventListener("message", (event) => {
    const data = event.data as {
      payload?: { type?: string; line?: number; target?: object };
      documentId?: unknown; revision?: number; requestId?: unknown;
    } | null;
    if (window.parent !== window) {
      if (typeof data?.documentId === "string" && typeof data.requestId === "number") {
        held.__identity = { documentId: data.documentId, revision: data.revision!, requestId: data.requestId };
      }
      return;
    }
    const said = data?.payload;
    if (typeof said?.type !== "string") return;
    held.__sent.push({ type: said.type, ...(said.line === undefined ? {} : { line: said.line }) });
    if (held.__silent.includes(said.type)) event.stopImmediatePropagation();
    else if (held.__tamper && said.type === "previewCommentRetarget") {
      held.__tamper = false;
      event.stopImmediatePropagation();
      window.dispatchEvent(new MessageEvent("message", {
        source: event.source, data: { ...data, payload: { ...said, target: { ...said.target, id: "Z" } } },
      }));
    }
  });
});

const silent = (page: Page, ...types: string[]): Promise<unknown> =>
  page.evaluate((wanted) => { (window as unknown as Probes).__silent = wanted; }, types);

/** The lines the Studio's page asked to reveal since the last call. */
const revealed = (page: Page): Promise<number[]> => page.evaluate(() =>
  (window as unknown as Probes).__sent.splice(0).filter((said) => said.type === "previewReveal").map((said) => said.line!));

/** A message of the host, posted to the page as the web panel posts them. */
async function hostSays(page: Page, frame: Frame, message: Record<string, unknown>): Promise<void> {
  const identity = await frame.evaluate(() => (window as unknown as Probes).__identity);
  assert.ok(identity, "the Studio told the page which document it shows");
  await page.evaluate((said) => document.querySelector<HTMLIFrameElement>("#studio iframe")!.contentWindow!.postMessage(said, "*"),
    { ...message, ...identity });
  await settle(frame);
}

/** Neither a hover nor a click at that point outlines an element or offers a comment on one. */
async function offersNothing(page: Page, frame: Frame, point: Point, when: string): Promise<void> {
  await hover(page, frame, point);
  assert.equal(await count(frame, HOVER), 0, `${when}: no outline`);
  await click(page, frame, point);
  assert.equal(await count(frame, `${HOVER}, ${COMMENT}, ${SET_TARGET}`), 0, `${when}: nothing offered`);
}

async function inHost(t: Parameters<typeof launchHost>[0], run: (page: Page) => Promise<void>): Promise<void> {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser, [], async (opened) => { await probes(opened); });
    try {
      await run(page);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

const zoom = (frame: Frame, way: "in" | "out"): Promise<void> => frame.dispatchEvent(`[data-sphinx-preview-zoom-${way}]`, "click");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
test("the element under the pointer is outlined where it is drawn, at three zooms and with :width:",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const frame = await studio(page, PLAIN, 4);
    const cases: ReadonlyArray<[number, string, string]> = [
      [0, "box", "B"], [0, "arrow", "L_B_C_0"], [0, "arrow", "L_A_B_0"], [0, "subgraph", "Two words"],
      [1, "subgraph", "Only words"], [2, "box", "two"],
    ];
    const outlined = async (when: string): Promise<void> => {
      for (const [rank, kind, name] of cases) {
        // A subgraph titled by words is drawn under a name of its own.
        const drawnName = kind === "subgraph" ? await frame.evaluate(({ at, title }) => {
          const image = document.querySelectorAll<HTMLImageElement>(".myst-diagram img")[at]!;
          const svg = new DOMParser().parseFromString(decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)), "image/svg+xml");
          const cluster = Array.from(svg.querySelectorAll("g.cluster")).find((node) => node.textContent!.includes(title))!;
          return cluster.getAttribute("data-id")!;
        }, { at: rank, title: name }) : name;
        const element = await drawn(frame, rank, kind, drawnName);
        await hover(page, frame, element.middle);
        assert.equal(await count(frame, HOVER), 1, `${when}: ${kind} ${name} is outlined`);
        assert.equal(await frame.getAttribute(HOVER, "data-okf-comment-pick-outline"), kind, `${when}: ${name}`);
        sameRect(await rectOf(frame, HOVER), element, `${when}: ${kind} ${name}`);
      }
    };
    await outlined("at 100%");
    await evidence(frame, "hover-outline.png");
    for (let step = 0; step < 3; step += 1) await zoom(frame, "out");
    await outlined("zoomed out");
    for (let step = 0; step < 13; step += 1) await zoom(frame, "in");
    await outlined("zoomed in");
    for (let step = 0; step < 10; step += 1) await zoom(frame, "out");

    // A diagram of another type takes no element.
    await frame.evaluate(() => document.querySelectorAll(".myst-diagram img")[3]!.scrollIntoView({ block: "center" }));
    await settle(frame);
    const other = await rectOf(frame, ".myst-diagram img[src]:not([data-none])");
    const pie = await frame.evaluate(() => {
      const rect = document.querySelectorAll(".myst-diagram img")[3]!.getBoundingClientRect();
      return { x: rect.left + 30, y: rect.top + 15 };
    });
    assert.ok(other);
    await click(page, frame, pie);
    assert.equal(await count(frame, `${OUTLINE}, ${COMMENT}`), 0, "a pie chart offers nothing");
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S12
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S9
test("a click picks the element, and Comment or the shortcut writes it", { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
  const frame = await studio(page, PLAIN, 4);
  const box = await drawn(frame, 0, "box", "B");
  await revealed(page);
  await click(page, frame, box.middle);
  assert.deepEqual(await revealed(page), [7], "the click reveals the line of the diagram's block");
  assert.equal(await frame.getAttribute(COMMENT, "aria-label"), "Add a comment on this element");
  assert.equal(await count(frame, PICKED), 1);
  assert.equal(await count(frame, SET_TARGET), 0);
  await evidence(frame, "picked-box.png");

  // Selected text takes its own button, and the pick goes.
  await frame.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(Array.from(document.querySelectorAll("p")).find((p) => p.textContent === "A closing paragraph.")!);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  });
  await settle(frame);
  assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0);
  assert.equal(await frame.getAttribute("button[data-okf-comment-create]", "aria-label"), "Add a comment on the selected text");

  // Escape, then a click elsewhere, drop a pick.
  await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
  assert.equal(await frame.getAttribute("button[data-okf-comment-create]", "aria-label"), "Add a comment on this element");
  assert.equal(await count(frame, "button[data-okf-comment-create]"), 1);
  await frame.press("body", "Escape");
  await settle(frame);
  assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "Escape drops the pick");
  await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
  await frame.click("h1");
  await settle(frame);
  assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "a click elsewhere drops the pick");

  // A drag over the drawing picks nothing.
  const start = await inPage(frame, (await drawn(frame, 0, "box", "B")).middle);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 12, start.y + 2, { steps: 4 });
  await page.mouse.up();
  await settle(frame);
  assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "a drag picks nothing");

  // Nor does a Shift click, which drops the pick as well.
  await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
  const shifted = (await drawn(frame, 0, "box", "C")).middle;
  await page.keyboard.down("Shift");
  await click(page, frame, shifted);
  await page.keyboard.up("Shift");
  assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "a Shift click picks nothing");
  await frame.evaluate(() => window.getSelection()!.removeAllRanges());
  await settle(frame);

  // The button: the box quotes the element, its outline stays, Save writes the box.
  await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
  await frame.click(COMMENT);
  await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
  assert.match(await frame.innerText(BOX), /B\[Review\]/u);
  assert.equal(await count(frame, COMMENT), 0);
  assert.equal(await count(frame, PICKED), 1, "the outline stays while the box is open");
  await evidence(frame, "box-open.png");
  await frame.fill(`${BOX} textarea`, "On the box");
  await frame.press(`${BOX} textarea`, "Control+Enter");
  let text = await changed(page, frame, 1);
  assert.match(text, /element="box" id="B"/u);
  await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
  await frame.waitForSelector(HIGHLIGHT, { timeout: TIMEOUT_MS });
  await settle(frame);
  assert.equal(await count(frame, OUTLINE), 0);

  // The shortcut, on the label of an arrow.
  const arrow = await drawn(frame, 0, "arrow", "L_B_C_0");
  await click(page, frame, arrow.middle);
  await frame.press("body", "Control+Alt+m");
  await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
  assert.match(await frame.innerText(BOX), /B -->\|yes\| C/u);
  await frame.fill(`${BOX} textarea`, "On the arrow");
  await frame.press(`${BOX} textarea`, "Control+Enter");
  text = await changed(page, frame, 2);
  assert.match(text, /element="arrow" from="B" to="C"/u);
  await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
  await settle(frame);

  // A subgraph without an id posts its own title, beside others and alone.
  for (const [rank, title, changes] of [[0, "Two words", 3], [1, "Only words", 4]] as const) {
    const element = await frame.evaluate(({ at }) => {
      const image = document.querySelectorAll<HTMLImageElement>(".myst-diagram img")[at]!;
      const svg = new DOMParser().parseFromString(decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)), "image/svg+xml");
      return svg.querySelector("g.cluster")!.getAttribute("data-id")!;
    }, { at: rank });
    await click(page, frame, (await drawn(frame, rank, "subgraph", element)).middle);
    await frame.click(COMMENT);
    await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
    assert.ok((await frame.innerText(BOX)).includes(`subgraph ${title}`));
    await frame.fill(`${BOX} textarea`, `On ${title}`);
    await frame.press(`${BOX} textarea`, "Control+Enter");
    text = await changed(page, frame, changes);
    assert.match(text, new RegExp(`element="subgraph"[^>]*>\\s*${title}`, "u"), title);
    await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
    await settle(frame);
  }

  // An element with a thread: no outline, and a click opens that thread only.
  const commented = await drawn(frame, 0, "box", "B");
  await hover(page, frame, commented.middle);
  assert.equal(await count(frame, OUTLINE), 0);
  await click(page, frame, commented.middle);
  await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
  assert.match(await frame.innerText(POPOVER), /On the box/u);
  assert.equal(await count(frame, `${COMMENT}, ${SET_TARGET}, ${PICKED}`), 0);

  // On the highlight of a subgraph, the box inside it is picked and the subgraph's thread stays shut.
  await frame.press("body", "Escape");
  await settle(frame);
  const inner = await drawn(frame, 0, "box", "D");
  await revealed(page);
  await click(page, frame, inner.middle);
  const line = await frame.evaluate(() => Number(document.querySelector(".myst-diagram")!
    .closest("[data-sphinx-source-line]")!.getAttribute("data-sphinx-source-line")));
  assert.deepEqual(await revealed(page), [line], "a click on a highlight that picks still reveals the block");
  assert.equal(await count(frame, POPOVER), 0, "the subgraph's thread stays shut");
  assert.equal(await count(frame, PICKED), 1);
  assert.equal(await frame.getAttribute(PICKED, "data-okf-comment-pick-outline"), "box");

  // With the popover of another thread open, that click offers Comment and Set target; an element
  // with a thread only opens its thread.
  await frame.press("body", "Escape");
  await settle(frame);
  await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
  await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
  await click(page, frame, (await drawn(frame, 0, "arrow", "L_B_C_0")).middle);
  assert.match(await frame.innerText(POPOVER), /On the arrow/u);
  assert.equal(await count(frame, `${COMMENT}, ${SET_TARGET}`), 0);
}));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-062#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S5
test("Set target moves the thread of the popover to the picked element, or says why not",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const whole = ["# Review", "", ...around("t_00000001", CHART, thread("t_00000001")), "", "Words to comment.", "",
      ...around("t_00000002", ["A paragraph with a thread."], thread("t_00000002")), ""].join("\n");
    const frame = await studio(page, whole, 1);
    const badge = "button[data-okf-comment-badge=\"t_00000001\"]";
    // The badge moves while the drawing is laid out: its own click opens the popover, wherever it stands.
    await frame.dispatchEvent(badge, "click");
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    await frame.fill("[data-okf-comment-reply-input]", "A reply being typed");
    await click(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    assert.equal(await count(frame, COMMENT), 1);
    assert.equal(await count(frame, `${SET_TARGET} button`), 1, "a thread on the whole diagram can be narrowed");
    await evidence(frame, "set-target.png");
    await frame.click(`${SET_TARGET} button`);
    let text = await changed(page, frame, 1);
    assert.match(text, /element="box" id="A"/u);
    await frame.waitForSelector(HIGHLIGHT, { timeout: TIMEOUT_MS });
    await settle(frame);
    assert.equal(await count(frame, `${SET_TARGET}, ${COMMENT}, ${PICKED}`), 0);
    assert.equal(await frame.inputValue("[data-okf-comment-reply-input]"), "A reply being typed");

    // The thread now names an element: it moves to another one.
    await click(page, frame, (await drawn(frame, 0, "box", "C")).middle);
    await frame.click(`${SET_TARGET} button`);
    text = await changed(page, frame, 2);
    assert.match(text, /element="box" id="C"/u);
    await settle(frame);

    // The document changes under the pick: the host refuses, and the reason shows beside the button.
    await click(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    // An editor that does not answer: the message never reaches the Studio, and the wait ends.
    await silent(page, "previewCommentRetarget");
    await frame.click(`${SET_TARGET} button`);
    assert.equal(await frame.getAttribute(`${SET_TARGET} button`, "disabled"), "true", "disabled while awaited");
    await frame.waitForSelector(`${SET_TARGET} [role="alert"]`, { timeout: TIMEOUT_MS });
    assert.match(await frame.innerText(`${SET_TARGET} [role="alert"]`), /No answer from the editor/u);
    assert.equal((await appState(page)).changes.length, 2, "nothing is written");
    await evidence(frame, "set-target-refused.png");
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S5
test("a box on an element keeps its text when the element is gone, and nothing is offered outside reading",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const broken = PLAIN.replace(PIE.join("\n"), BROKEN.join("\n"));
    const frame = await studio(page, broken, 3);
    await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
    await frame.click(COMMENT);
    await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
    await frame.fill(`${BOX} textarea`, "Kept words");
    assert.equal(await callStudio(page, "setText", broken.replace("B[Review]", "Q[Review]").replace("B -->|yes|", "Q -->|yes|")), "done");
    await frame.waitForTimeout(800);
    await frame.press(`${BOX} textarea`, "Control+Enter");
    await frame.waitForSelector(`${BOX} [role="alert"]`, { timeout: TIMEOUT_MS });
    assert.equal(await frame.inputValue(`${BOX} textarea`), "Kept words");
    assert.equal((await appState(page)).changes.length, 0, "nothing is written");
    await frame.press(`${BOX} textarea`, "Escape");
    await settle(frame);
    const discard = frame.locator("[data-okf-comment-discard-yes], button:has-text(\"Discard\")");
    if (await discard.count() > 0) await discard.first().click();
    await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
    await settle(frame);
    assert.equal(await count(frame, OUTLINE), 0, "the outline goes with the box");

    // Comments hidden.
    await frame.dispatchEvent("[data-sphinx-preview-comments-toggle]", "click");
    await settle(frame);
    const hidden = await drawn(frame, 0, "box", "A");
    await click(page, frame, hidden.middle);
    assert.equal(await count(frame, `${OUTLINE}, ${COMMENT}`), 0, "comments hidden");
    await frame.dispatchEvent("[data-sphinx-preview-comments-toggle]", "click");
    await settle(frame);
    await click(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    assert.equal(await count(frame, COMMENT), 1);

    // A read-only Studio takes the pick away and offers none.
    assert.equal(await callStudio(page, "setMode", "readonly"), "done");
    await settle(frame);
    assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "a read-only Studio drops the pick");
    await click(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    assert.equal(await count(frame, `${OUTLINE}, ${COMMENT}`), 0, "a read-only Studio offers none");
    assert.equal(await callStudio(page, "setMode", "readwrite"), "done");
    await settle(frame);
    await click(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    assert.equal(await count(frame, COMMENT), 1);

    // Edit mode takes the pick away and offers none.
    await frame.press("body", "e");
    await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
    await settle(frame);
    assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "edit mode drops the pick");
    await hover(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    assert.equal(await count(frame, OUTLINE), 0, "edit mode shows no outline");
    await click(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    await frame.waitForSelector("[data-sphinx-preview-block-editor]", { timeout: TIMEOUT_MS });
    assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "the click opens the block editor, and picks nothing");
  }));

/** Three threads on elements of one flowchart: the arrow's resolved, or (`turned`) the two others. */
function commented(turned: boolean): string {
  const source = CHART.slice(1, -1).join("\n");
  const rows = [["t_00000011", "[Review]", turned], ["t_00000012", "-->|yes|", !turned], ["t_00000013", "Two words", turned]] as const;
  const blocks = rows.map(([id, text, resolved]) => serializeThreadBlock(id, resolved,
    [{ id: `c${id.slice(1)}`, author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: `About ${text}` }], "\n",
    diagramTargetOf(readFlowchart(source)!.elements.find((one) => one.text === text)!, 1)));
  return ["# Review", "", ...rows.map(([id]) => `<!-- COMMENT:${id}:start -->`), "", ...CHART, "",
    ...rows.map(([id]) => `<!-- COMMENT:${id}:end -->`), "", ...blocks, ""].join("\n");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S2
for (const turned of [false, true]) {
  test(`a click on an element with a thread opens that thread and offers nothing: box and subgraph ${turned ? "resolved, arrow open" : "open, arrow resolved"}`,
    { timeout: 6 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const frame = await studio(page, commented(turned), 1);
    await frame.waitForSelector(HIGHLIGHT, { timeout: TIMEOUT_MS });
    await settle(frame);
    const cluster = await frame.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>(".myst-diagram img")!;
      const svg = new DOMParser().parseFromString(decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)), "image/svg+xml");
      return svg.querySelector("g.cluster")!.getAttribute("data-id")!;
    });
    // Every click but the first is made with the popover of another thread open, in an order in which
    // that popover does not cover the element.
    for (const [kind, name, text] of [["box", "B", "[Review]"], ["subgraph", cluster, "Two words"], ["arrow", "L_B_C_0", "-->|yes|"],
      ["box", "B", "[Review]"]] as const) {
      const element = await drawn(frame, 0, kind, name);
      await hover(page, frame, element.middle);
      assert.equal(await count(frame, OUTLINE), 0, `${kind}: no outline`);
      await click(page, frame, element.middle);
      await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
      assert.ok((await frame.innerText(POPOVER)).includes(`About ${text}`), `${kind}: its thread opens`);
      assert.equal(await count(frame, `${COMMENT}, ${SET_TARGET}, ${PICKED}`), 0, `${kind}: nothing else`);
    }
    // A box beside the others, inside the highlighted subgraph, has no thread: it is picked.
    await frame.press("body", "Escape");
    await settle(frame);
    await click(page, frame, (await drawn(frame, 0, "box", "D")).middle);
    assert.equal(await count(frame, POPOVER), 0);
    assert.equal(await count(frame, COMMENT), 1);

    // In edit mode a highlight still opens its thread.
    await frame.press("body", "Escape");
    await frame.press("body", "e");
    await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
    await settle(frame);
    await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    assert.ok((await frame.innerText(POPOVER)).includes("About [Review]"));
    assert.equal(await count(frame, `${OUTLINE}, ${COMMENT}, ${SET_TARGET}, [data-sphinx-preview-block-editor]`), 0);
  }));
}

/** Two subgraphs of one id: neither ties to one element of the source; the box in each does. */
const UNTIED = ["```mermaid", "flowchart LR", "  subgraph S", "    first", "  end", "  subgraph S", "    second", "  end", "```"];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("a failed diagram, a diagram file of another type, included content and an element of no source offer nothing",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const text = ["# Review", "", ...BROKEN, "", "```{mermaid} flow.mmd", "```", "", "```{include} part.md", "```", "",
      ...UNTIED, "", ...CHART, ""].join("\n");
    const frame = await studio(page, text, 4, {
      "flow.mmd": "pie\n  \"Reviewed\" : 1\n", "part.md": ["```{mermaid} other.mmd", "```", ""].join("\n"),
      "other.mmd": "flowchart LR\n  A[Request] --> B[Review]\n",
    });
    assert.equal(await count(frame, ".myst-diagram[data-diagram-file]"), 2, "one file is the document's, one the included content's");
    assert.equal(await count(frame, "[data-sphinx-preview-included] .myst-diagram img, .myst-diagram[data-sphinx-preview-included] img"), 1);

    const failed = await frame.evaluate(() => {
      const diagram = document.querySelector(".myst-diagram:not([data-render-state=\"rendered\"])")!;
      diagram.scrollIntoView({ block: "center" });
      const rect = diagram.getBoundingClientRect();
      return { state: diagram.getAttribute("data-render-state"), pictures: diagram.querySelectorAll("img").length,
        left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    });
    assert.deepEqual([failed.state, failed.pictures], ["error", 0], "the first diagram failed to draw");
    await settle(frame);
    for (const [across, down] of [[0.5, 0.5], [0.1, 0.2]] as const) {
      await offersNothing(page, frame, { x: failed.left + failed.width * across, y: failed.top + failed.height * down }, "failed diagram");
    }

    const pie = await rectOf(frame, ".myst-diagram[data-diagram-file] img");
    await offersNothing(page, frame, { x: pie.left + pie.width / 2, y: pie.top + pie.height / 2 }, "diagram file of another type");
    await offersNothing(page, frame, (await drawn(frame, 1, "box", "B")).middle, "a file named by included content");
    await offersNothing(page, frame, (await drawn(frame, 2, "subgraph", "S")).middle, "element of no source");

    // The same page does offer: the box of one of those subgraphs, and a box of a fence of the document.
    await click(page, frame, (await drawn(frame, 2, "box", "first")).middle);
    assert.equal(await count(frame, COMMENT), 1);
    await frame.press("body", "Escape");
    await click(page, frame, (await drawn(frame, 3, "box", "B")).middle);
    assert.equal(await count(frame, COMMENT), 1);
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("comments off by the setting, an open comment box, edit mode and a save in flight offer nothing",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const text = ["# Review", "", ...CHART, "", "A closing paragraph.", ""].join("\n");
    const frame = await studio(page, text, 1);
    const box = async (name: string): Promise<Point> => (await drawn(frame, 0, "box", name)).middle;
    const offers = async (when: string): Promise<void> => {
      await click(page, frame, await box("B"));
      assert.equal(await count(frame, COMMENT), 1, when);
      await frame.press("body", "Escape");
      await settle(frame);
    };
    const paragraph = frame.locator("p", { hasText: "A closing paragraph." });
    const editor = "[data-sphinx-preview-block-editor]";
    const editToggle = async (mode: "on" | "off"): Promise<void> => {
      await frame.dispatchEvent("[data-sphinx-preview-edit-toggle]", "click");
      await frame.waitForSelector(`[data-sphinx-preview-edit-toggle][data-edit-mode='${mode}']`, { timeout: TIMEOUT_MS });
      await settle(frame);
    };
    await offers("to begin with");

    // preview.showComments off, as the host says it: the web Studio has no setting of its own.
    await hostSays(page, frame, { type: "previewShowComments", showComments: false });
    assert.equal(await frame.getAttribute("html", "data-okf-show-comments"), "false");
    await offersNothing(page, frame, await box("B"), "comments turned off");
    await hostSays(page, frame, { type: "previewShowComments", showComments: true });
    await offers("comments turned on again");

    // A comment box already open: the outline stays on its element, and no other one is offered. The
    // box holds a text: a press outside a blank one closes it, as beside any passage.
    await click(page, frame, await box("B"));
    await frame.click(COMMENT);
    await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
    await hover(page, frame, await box("C"));
    assert.equal(await count(frame, HOVER), 0, "a blank comment box open: no outline");
    await frame.fill(`${BOX} textarea`, "Not saved yet");
    await offersNothing(page, frame, await box("C"), "a comment box open");
    assert.equal(await count(frame, BOX), 1);
    assert.equal(await count(frame, PICKED), 1);
    sameRect(await rectOf(frame, PICKED), await drawn(frame, 0, "box", "B"), "the box of the open comment");
    // The press on the other box asked whether to drop the text.
    await frame.locator(BOX).getByRole("button", { name: "Discard" }).click();
    await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });

    // Edit mode, with a block editor open, then with blocks selected. Neither lasts into reading mode.
    await editToggle("on");
    await paragraph.click();
    await frame.waitForSelector(editor, { timeout: TIMEOUT_MS });
    await hover(page, frame, await box("B"));
    assert.equal(await count(frame, `${HOVER}, ${COMMENT}`), 0, "a block editor open");
    await frame.press(`${editor} textarea`, "Escape");
    await frame.waitForSelector(editor, { state: "detached", timeout: TIMEOUT_MS });
    await paragraph.click({ modifiers: ["Shift"] });
    await frame.waitForSelector("[data-sphinx-preview-block-selected]", { timeout: TIMEOUT_MS });
    await hover(page, frame, await box("B"));
    await frame.press("body", "Control+Alt+m");
    assert.equal(await count(frame, `${HOVER}, ${COMMENT}, ${BOX}`), 0, "blocks selected");
    await editToggle("off");
    assert.equal(await count(frame, `[data-sphinx-preview-block-selected], ${editor}`), 0);
    await offers("back in reading mode");

    // A save in flight: reading mode again while the editor does not answer the save of a block.
    await editToggle("on");
    await paragraph.click();
    await frame.waitForSelector(editor, { timeout: TIMEOUT_MS });
    await silent(page, "previewEditSave");
    await frame.fill(`${editor} textarea`, "A closing paragraph, changed.");
    await editToggle("off");
    assert.ok(await page.evaluate(() => (window as unknown as Probes).__sent.some((said) => said.type === "previewEditSave")));
    assert.equal((await appState(page)).changes.length, 0, "the save never reached the Studio");
    await offersNothing(page, frame, await box("B"), "a save in flight");
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("the old side of a comparison card offers nothing", { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
  const text = ["# Review", "", ...CHART, ""].join("\n");
  const frame = await studio(page, text, 1);
  await frame.dispatchEvent("[data-sphinx-preview-sbs-toggle]", "click");
  // The web Studio has no commit to compare with, and says so: the card comes from a message of the test.
  await frame.waitForSelector("[data-okf-sbs-unavailable]", { timeout: TIMEOUT_MS });
  const shown = await frame.evaluate(() => {
    const content = document.querySelector("#sphinx-myst-preview-content")!;
    const copy = content.cloneNode(true) as Element;
    copy.querySelector("[data-okf-sbs-unavailable]")?.remove();
    const block = content.querySelector(".myst-diagram")!.closest("[data-line]")!;
    return { html: copy.innerHTML, line: Number(block.getAttribute("data-line")), end: Number(block.getAttribute("data-end-line")) };
  });
  const span = { start: shown.line, end: Math.max(shown.line, shown.end), baseStart: shown.line, baseEnd: Math.max(shown.line, shown.end) };
  await hostSays(page, frame, { type: "previewBaselineDiff", html: shown.html, hunks: [span], available: true });
  await frame.waitForSelector("[data-okf-sbs-side=\"base\"] .myst-diagram img", { timeout: TIMEOUT_MS });
  await settle(frame);
  assert.equal(await frame.evaluate(() => document.querySelector(".myst-diagram img")!.closest("[data-okf-sbs-side]")
    ?.getAttribute("data-okf-sbs-side")), "base", "the first picture of the page is the old one");
  await offersNothing(page, frame, (await drawn(frame, 0, "box", "B")).middle, "old side");

  await frame.dispatchEvent("[data-sphinx-preview-sbs-toggle]", "click");
  await frame.waitForSelector("[data-okf-sbs-card]", { state: "detached", timeout: TIMEOUT_MS });
  await settle(frame);
  await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
  assert.equal(await count(frame, COMMENT), 1, "without the card the diagram is offered");
}));

const FLOW = "flowchart LR\n  A[Request] --> B[Review]\n  subgraph Two\n    C[Check] --> D[Done]\n  end\n";

/** `flow.mmd` in the document, with a thread on its box B and one on its group. */
function filed(): string {
  const rows = [["t_00000021", "[Review]"], ["t_00000022", "Two"]] as const;
  const blocks = rows.map(([id, words]) => serializeThreadBlock(id, false,
    [{ id: `c${id.slice(1)}`, author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: `About ${words}` }], "\n",
    diagramTargetOf(readFlowchart(FLOW)!.elements.find((one) => one.text === words)!, 1)));
  return ["# Review", "", ...rows.map(([id]) => `<!-- COMMENT:${id}:start -->`), "", "```{mermaid} flow.mmd", "```", "",
    ...rows.map(([id]) => `<!-- COMMENT:${id}:end -->`), "", ...blocks, "", "A closing paragraph.", ""].join("\n");
}

/** The clicks on the drawing of `filed()`, and how many times each one opened the file. */
function fileClicks(page: Page, frame: Frame) {
  const opens = async (): Promise<number> => (await appState(page)).opens.length;
  const press = async (point: Point, key?: "Control" | "Meta"): Promise<number> => {
    const before = await opens();
    if (key) await page.keyboard.down(key);
    await click(page, frame, point);
    if (key) await page.keyboard.up(key);
    await frame.waitForTimeout(200);
    return await opens() - before;
  };
  const at = async (name: string): Promise<Point> => (await drawn(frame, 0, "box", name)).middle;
  /** A point of the drawing beside every element. */
  const beside = async (): Promise<Point> => {
    await at("A");
    const image = await rectOf(frame, ".myst-diagram img");
    return { x: image.left + 2, y: image.top + 2 };
  };
  const closed = async (): Promise<void> => {
    await frame.press("body", "Escape");
    await settle(frame);
  };
  const popover = async (words: string, when: string): Promise<void> => {
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    assert.ok((await frame.innerText(POPOVER)).includes(`About ${words}`), `${when}: the thread on ${words} opens`);
    await closed();
  };
  return { press, at, beside, closed, popover };
}

async function filedStudio(page: Page): Promise<Frame> {
  const frame = await studio(page, filed(), 1, { "flow.mmd": FLOW });
  await frame.waitForSelector(HIGHLIGHT, { timeout: TIMEOUT_MS });
  await settle(frame);
  return frame;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-036#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-036#S3
test("on the drawing of a .mmd file a click picks or opens a thread and keeps the file closed, Ctrl or Cmd click opens it",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const frame = await filedStudio(page);
    const { press, at, beside, closed, popover } = fileClicks(page, frame);
    assert.equal(await count(frame, `${HIGHLIGHT}[data-okf-comment-element="box"]`), 1);
    assert.equal(await count(frame, "[data-okf-comment-badge]"), 0);

    await hover(page, frame, await at("A"));
    assert.equal(await count(frame, HOVER), 1, "the element under the pointer is outlined");
    await revealed(page);
    assert.equal(await press(await at("A")), 0, "a pick keeps the file closed");
    assert.equal(await count(frame, COMMENT), 1);
    assert.deepEqual(await revealed(page), [6], "and reveals the line of the block");
    await closed();
    assert.equal(await press(await at("B")), 0, "an element with a thread");
    await popover("[Review]", "plain click");
    assert.equal(await press(await beside()), 1, "beside every element the file opens");

    for (const key of ["Control", "Meta"] as const) {
      for (const [name, point] of [["no thread", await at("A")], ["highlight", await at("B")], ["beside", await beside()]] as const) {
        assert.equal(await press(point, key), 1, `${key} click, ${name}: the file opens`);
        assert.equal(await count(frame, `${POPOVER}, ${COMMENT}`), 0, `${key} click, ${name}: nothing else`);
      }
    }

    await hostSays(page, frame, { type: "previewShowComments", showComments: false });
    for (const [name, point] of [["no thread", await at("A")], ["with a thread", await at("B")], ["beside", await beside()]] as const) {
      assert.equal(await press(point), 1, `comments off, ${name}: the file opens`);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-036#S3
test("where no comment is offered on a .mmd file, a highlight opens its thread and the rest of the drawing opens the file",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const frame = await filedStudio(page);
    const { press, at, beside, popover } = fileClicks(page, frame);
    const offersNone = async (when: string): Promise<void> => {
      assert.equal(await press(await at("A")), 1, `${when}: an element without a thread opens the file`);
      assert.equal(await count(frame, COMMENT), 0, when);
      assert.equal(await press(await beside()), 1, `${when}: beside every element`);
      assert.equal(await press(await at("B"), "Control"), 1, `${when}: Ctrl click on a highlight`);
      assert.equal(await press(await at("B"), "Meta"), 1, `${when}: Cmd click on a highlight`);
      assert.equal(await count(frame, POPOVER), 0, when);
      assert.equal(await press(await at("B")), 0, `${when}: a highlight keeps the file closed`);
      await popover("[Review]", when);
      // A box without a thread inside the highlighted group is on the highlight of the group.
      assert.equal(await press(await at("C")), 0, when);
      await popover("Two", when);
    };
    const editor = "[data-sphinx-preview-block-editor]";
    const editToggle = async (mode: "on" | "off"): Promise<void> => {
      await frame.dispatchEvent("[data-sphinx-preview-edit-toggle]", "click");
      await frame.waitForSelector(`[data-sphinx-preview-edit-toggle][data-edit-mode='${mode}']`, { timeout: TIMEOUT_MS });
      await settle(frame);
    };
    const paragraph = frame.locator("p", { hasText: "A closing paragraph." });

    // A comment box open, on a paragraph away from the drawing; it holds a text, so it stays.
    await paragraph.selectText();
    await frame.press("body", "Control+Alt+m");
    await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
    await frame.fill(`${BOX} textarea`, "Not saved yet");
    await offersNone("a comment box open");
    await frame.locator(BOX).getByRole("button", { name: "Discard" }).click();
    await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });

    await editToggle("on");
    await paragraph.click();
    await frame.waitForSelector(editor, { timeout: TIMEOUT_MS });
    await silent(page, "previewEditSave");
    await frame.fill(`${editor} textarea`, "A closing paragraph, changed.");
    await editToggle("off");
    await offersNone("a save in flight");
    await silent(page);

    assert.equal(await callStudio(page, "setMode", "readonly"), "done");
    await settle(frame);
    await frame.waitForSelector(HIGHLIGHT, { timeout: TIMEOUT_MS });
    await offersNone("a preview that cannot write");

    assert.equal(await callStudio(page, "setMode", "readwrite"), "done");
    await settle(frame);
    await editToggle("on");
    assert.equal(await press(await at("A"), "Control"), 1, "edit mode: Ctrl click on the drawing opens the file");
    assert.equal(await press(await at("B"), "Control"), 1, "edit mode: Ctrl click on a highlight opens the file");
    assert.equal(await press(await at("B")), 0, "edit mode: a highlight opens its thread");
    await popover("[Review]", "edit mode");
    assert.equal(await press(await at("A")), 0, "edit mode: a plain click keeps the file closed");
    await frame.waitForSelector(editor, { timeout: TIMEOUT_MS });
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S5
test("a .mmd file of 501 arrows, a failed one and a file of another kind offer nothing; 500 arrows offer, in no copy or export",
  { timeout: 12 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const names = ["limit.mmd", "over.mmd", "broken.mmd", "flow.drawio"];
    const text = ["# Review", "", ...names.flatMap((name) => [`![One](${name})`, ""]), "A closing paragraph.", ""].join("\n");
    const frame = await studio(page, text, 3, {
      // 500 arrows, the most a diagram offers elements for: messages, which are the cheapest to draw.
      "limit.mmd": `sequenceDiagram\n${"  A->>B: m\n".repeat(500)}`,
      "over.mmd": `flowchart LR\n  ${many("a", 3)} --> ${many("b", 167)}\n`,
      "broken.mmd": `${BROKEN.slice(1, -1).join("\n")}\n`,
      "flow.drawio": '<mxfile><diagram id="a" name="P"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
        + '<mxCell id="2" value="Box" vertex="1" parent="1"><mxGeometry width="160" height="80" as="geometry"/></mxCell>'
        + "</root></mxGraphModel></diagram></mxfile>",
    });
    // A file link gets its title from the host once it is in view: no overlay is what is compared.
    const bare = (value: string): string => value.replace(/ title="[^"]*"/gu, "");
    const before = { copy: bare(await copied(frame)), file: bare(await exported(frame)) };
    await frame.evaluate(() => window.getSelection()!.removeAllRanges());

    for (const [rank, name] of [[1, "501 arrows"], [2, "another kind"]] as const) {
      await frame.evaluate((at) => document.querySelectorAll(".myst-diagram img")[at]!.scrollIntoView({ block: "center" }), rank);
      await settle(frame);
      const image = await frame.evaluate((at) => {
        const rect = document.querySelectorAll(".myst-diagram img")[at]!.getBoundingClientRect();
        return { left: rect.left, top: rect.top, width: rect.width };
      }, rank);
      await offersNothing(page, frame, { x: image.left + image.width / 2, y: image.top + 8 }, name);
    }
    const failed = await frame.evaluate(() => {
      const diagram = document.querySelector<HTMLElement>(".myst-diagram[data-diagram-file$=\"broken.mmd\"]")!;
      diagram.scrollIntoView({ block: "center" });
      const rect = diagram.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    await settle(frame);
    await offersNothing(page, frame, failed, "a file whose diagram fails to draw");

    await frame.evaluate(() => document.querySelector(".myst-diagram img")!.scrollIntoView({ block: "start" }));
    await settle(frame);
    const image = await rectOf(frame, ".myst-diagram img");
    // The box of the first participant stands at the top left of a sequence.
    const participant = { x: image.left + 125, y: image.top + 42 };
    await hover(page, frame, participant);
    assert.equal(await count(frame, HOVER), 2, "500 arrows offer their elements: both drawings of the participant");
    await click(page, frame, participant);
    assert.equal(await count(frame, COMMENT), 1);
    assert.equal(bare(await exported(frame)), before.file);
    assert.equal(bare(await copied(frame)), before.copy);
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S1
test("a file that is not read keeps its rank: its thread says so below the message, and the next diagram is the second",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const aim = diagramTargetOf(readFlowchart(FLOW)!.elements.find((one) => one.text === "[Review]")!, 1);
    const text = ["# Review", "", "<!-- COMMENT:t_00000031:start -->", "", "- ```{mermaid} gone.mmd", "  ```", "",
      "  ```mermaid", ...FLOW.trimEnd().split("\n").map((line) => `  ${line}`), "  ```", "",
      "<!-- COMMENT:t_00000031:end -->", "", thread("t_00000031", aim), ""].join("\n");
    const frame = await studio(page, text, 1);
    const badge = "button[data-okf-comment-badge=\"t_00000031\"]";
    await frame.waitForSelector(badge, { timeout: TIMEOUT_MS });
    assert.equal(await count(frame, HIGHLIGHT), 0, "the fence is not the diagram of rank 1");
    assert.ok(await frame.evaluate((selector) => {
      const refused = document.querySelector("[data-diagram-refused]")!;
      const mark = document.querySelector(selector)!.getBoundingClientRect();
      return mark.top >= refused.getBoundingClientRect().top
        && mark.top < document.querySelector(".myst-diagram img")!.getBoundingClientRect().top;
    }, badge), "the badge stands below the message");
    await frame.dispatchEvent(badge, "click");
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    assert.match(await frame.innerText(POPOVER), /Target not found/u);

    await click(page, frame, (await drawn(frame, 0, "box", "C")).middle);
    await frame.waitForSelector(SET_TARGET, { timeout: TIMEOUT_MS });
    await frame.locator(SET_TARGET).click();
    assert.match(await changed(page, frame, 1), /<target kind="diagram" diagram="2" element="box" id="C"/u);
  }));

/** The boxes of `CHART`. */
const BOXES = ["E", "D", "C", "B", "A"];

/** Markers of thread `id` around `inside`, then its block with its own words. */
const noted = (id: string, inside: readonly string[], target?: Parameters<typeof serializeThreadBlock>[4]): string[] =>
  [markerText(id, "start"), "", ...inside, "", markerText(id, "end"), "",
    serializeThreadBlock(id, false, [{ id: `c${id.slice(1)}`, author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: `About ${id}` }],
      "\n", target), ""];

/** Selects the text of the code block that holds `wanted`. */
async function selectCode(frame: Frame, wanted: string): Promise<void> {
  await frame.evaluate((text) => {
    const code = Array.from(document.querySelectorAll("#sphinx-myst-preview-content pre"))
      .find((pre) => !pre.closest(".myst-diagram-source") && pre.textContent!.includes(text))!;
    code.scrollIntoView({ block: "center" });
    const walker = document.createTreeWalker(code.querySelector("code") ?? code, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
    const range = document.createRange();
    range.setStart(texts[0]!, 0);
    range.setEnd(texts[0]!, texts[0]!.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }, wanted);
  await settle(frame);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S5
test("Set target is offered to no code, picture or text thread nor outside the markers, and a refusal shows beside it",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const code = ["```py", "first = 1", "```"];
    const inner = ["::::{note}", "```mermaid", "flowchart LR", "  in[Inside] --> out[Outside]", "```", "", "```py", "second = 2", "```", "::::"];
    const text = ["# Review", "",
      ...noted("t_00000021", [...code, "", ...CHART], codeTargetAt("first = 1", 1, 0, 5)),
      ...noted("t_00000022", ["![A](a.png)"], { kind: "image", image: 1, src: "a.png", frames: [{ x: 1, y: 1, width: 9, height: 9 }] }),
      `Some ${markerText("t_00000023", "start")}plain words${markerText("t_00000023", "end")} here.`, "",
      serializeThreadBlock("t_00000023", false, [{ id: "c_00000023", author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: "About t_00000023" }], "\n"), "",
      ...noted("t_00000024", WIDE),
      // A diagram thread: its target is the box "in" of the diagram of the note.
      ...noted("t_00000025", inner,
        diagramTargetOf(readFlowchart("flowchart LR\n  in[Inside] --> out[Outside]")!.elements.find((one) => one.text === "[Inside]")!, 1)),
    ].join("\n");
    const frame = await studio(page, text, 3);
    const retarget = "[data-okf-comment-retarget]";
    const open = async (id: string): Promise<void> => {
      await frame.press("body", "Escape");
      await settle(frame);
      await frame.locator(`[data-okf-comment-badge="${id}"], [data-okf-comment-thread="${id}"]`).first().dispatchEvent("click");
      await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
      assert.ok((await frame.innerText(POPOVER)).includes(`About ${id}`), `the popover of ${id}`);
    };
    // The diagrams as drawn: 0 inside the code thread's markers, 1 the whole-diagram thread's, 2 in the note.
    // The popover lies over part of the page: the first of the boxes it leaves in sight is clicked.
    const picked = async (rank: number, ...names: string[]): Promise<void> => {
      for (const name of names) {
        const { middle } = await drawn(frame, rank, "box", name);
        if (await frame.evaluate((at) => document.elementFromPoint(at.x, at.y)?.closest(".myst-diagram") === null, middle)) continue;
        await click(page, frame, middle);
        assert.equal(await count(frame, COMMENT), 1, `${name} is picked`);
        return;
      }
      assert.fail(`the popover covers ${names.join(", ")} of diagram ${rank}`);
    };
    for (const [id, kind] of [["t_00000021", "code"], ["t_00000022", "picture"], ["t_00000023", "text"]] as const) {
      await open(id);
      await picked(0, ...BOXES);
      assert.equal(await count(frame, retarget), 0, `a ${kind} thread takes no element`);
    }

    // A code thread's own selection does offer "Set target": the selection below is one that counts.
    await open("t_00000021");
    await selectCode(frame, "first = 1");
    assert.equal(await count(frame, retarget), 1);

    // A thread around a note that also holds code takes an element of it, and no passage of its code.
    await open("t_00000025");
    await selectCode(frame, "second = 2");
    assert.equal(await count(frame, "button[data-okf-comment-create]"), 1, "the selection is one a comment can be made on");
    assert.equal(await count(frame, retarget), 0, "no code passage for a diagram thread");
    await frame.evaluate(() => window.getSelection()!.removeAllRanges());
    await open("t_00000025");
    await picked(2, "out", "in");
    assert.equal(await count(frame, SET_TARGET), 1);

    // A diagram outside the markers of the thread.
    await open("t_00000024");
    await picked(0, ...BOXES);
    assert.equal(await count(frame, retarget), 0, "a diagram outside the markers");

    // Inside them it is offered, and the refusal of the Studio shows beside the button.
    await open("t_00000024");
    await picked(1, "two", "one");
    await page.evaluate(() => { (window as unknown as Probes).__tamper = true; });
    await frame.click(`${SET_TARGET} button`);
    await frame.waitForSelector(`${SET_TARGET} [role="alert"]`, { timeout: TIMEOUT_MS });
    assert.equal(await frame.innerText(`${SET_TARGET} [role="alert"]`), "The document changed meanwhile. Try again.");
    assert.equal((await appState(page)).changes.length, 0, "nothing is written");
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
test("an arrow is reached 6 CSS pixels from its line at every zoom, and the innermost subgraph wins",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const nested = ["```mermaid", "flowchart LR", "  subgraph outer [Outer words]", "    subgraph inner [Inner words]",
      "      x --> y", "    end", "    z", "  end", "```"];
    const straight = ["```mermaid", "flowchart LR", "  A[Request] --> B[Review]", "```"];
    const frame = await studio(page, ["# Review", "", ...straight, "", ...nested, ""].join("\n"), 2);
    // The mouse moves by whole pixels of the page: the frame stands on one.
    const origin = (await (await frame.frameElement()).boundingBox())!;
    assert.ok(Number.isInteger(origin.y), `the frame stands at ${origin.y}`);
    const kindShown = async (point: Point): Promise<string | null> => {
      await hover(page, frame, point);
      return await count(frame, HOVER) === 0 ? null : frame.getAttribute(HOVER, "data-okf-comment-pick-outline");
    };
    const reached = async (when: string): Promise<void> => {
      const arrow = await drawn(frame, 0, "arrow", "L_A_B_0");
      assert.ok(Math.abs(arrow.rise) < 0.1, `${when}: the line is level`);
      const { x, y } = arrow.middle;
      const at = { x: Math.round(x), y };
      // Whole pixels between 4.9 and 5.9 from the line (within reach), and between 6.1 and 7.1 (beyond it).
      for (const [side, hit, miss] of [["below", Math.floor(y + 5.9), Math.ceil(y + 6.1)], ["above", Math.ceil(y - 5.9), Math.floor(y - 6.1)]] as const) {
        assert.equal(await kindShown({ ...at, y: hit }), "arrow", `${when}: ${side}, ${Math.abs(hit - y)} px`);
        assert.equal(await kindShown({ ...at, y: miss }), null, `${when}: ${side}, ${Math.abs(miss - y)} px`);
      }
    };
    await reached("at 100%");
    for (let step = 0; step < 3; step += 1) await zoom(frame, "out");
    await reached("zoomed out");
    for (let step = 0; step < 9; step += 1) await zoom(frame, "in");
    await reached("zoomed in");
    for (let step = 0; step < 6; step += 1) await zoom(frame, "out");

    // Just inside the border of each subgraph, where no box stands.
    for (const name of ["inner", "outer"]) {
      const subgraph = await drawn(frame, 1, "subgraph", name);
      assert.equal(await kindShown(subgraph.middle), "subgraph", name);
      sameRect(await rectOf(frame, HOVER), subgraph, `subgraph ${name}`);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S5
test("a text typed in the box of an element comes back on its element after the page is loaded again",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const frame = await studio(page, PLAIN, 4, { "far.png": "png" }, { "far.png": ["https://far.test/far.png"] });
    await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
    await frame.click(COMMENT);
    await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
    await frame.fill(`${BOX} textarea`, "Typed before the reload");
    await frame.evaluate(() => { (window as unknown as { __loaded: boolean }).__loaded = true; });
    // An image of an origin the policy of the page does not allow yet: the web Studio loads the page again.
    assert.equal(await callStudio(page, "setText", `${PLAIN}\n![Far](far.png)\n`), "done");
    await frame.waitForFunction(() => (window as unknown as { __loaded?: boolean }).__loaded === undefined
      && document.querySelector("[data-okf-comment-compose] textarea") !== null, undefined, { timeout: TIMEOUT_MS });
    await frame.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
      .filter((image) => image.complete && image.naturalWidth > 0).length === 4, undefined, { timeout: TIMEOUT_MS });
    await frame.waitForSelector(PICKED, { timeout: TIMEOUT_MS });
    await settle(frame);
    assert.equal(await frame.inputValue(`${BOX} textarea`), "Typed before the reload");
    assert.equal(await frame.getAttribute(PICKED, "data-okf-comment-pick-outline"), "box");
    // Where the element is drawn first: reading it scrolls it into view.
    const kept = await drawn(frame, 0, "box", "B");
    sameRect(await rectOf(frame, PICKED), kept, "the outline after the reload");
    await frame.press(`${BOX} textarea`, "Control+Enter");
    assert.match(await changed(page, frame, 1), /element="box" id="B"/u);
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S5
test("Set target stays beside its element on scroll while its answer is awaited and while a refusal shows",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const below = Array.from({ length: 40 }, (_, index) => [`Line ${index + 1} below the diagram.`, ""]).flat();
    const text = ["# Review", "", ...around("t_00000001", CHART, thread("t_00000001")), "", ...below].join("\n");
    const frame = await studio(page, text, 1);
    await frame.dispatchEvent("button[data-okf-comment-badge=\"t_00000001\"]", "click");
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    await click(page, frame, (await drawn(frame, 0, "box", "A")).middle);
    await silent(page, "previewCommentRetarget");
    await frame.click(`${SET_TARGET} button`);
    await frame.press("body", "Escape");
    await settle(frame);
    assert.equal(await count(frame, `${COMMENT}, ${PICKED}`), 0, "the pick is dropped");
    const follows = async (by: number, when: string): Promise<void> => {
      const before = await rectOf(frame, SET_TARGET);
      const moved = await frame.evaluate((dy) => {
        const from = window.scrollY;
        window.scrollBy(0, dy);
        return window.scrollY - from;
      }, by);
      await settle(frame);
      assert.equal(moved, by, `${when}: the page scrolls`);
      const after = await rectOf(frame, SET_TARGET);
      assert.ok(Math.abs(after.top - (before.top - by)) <= 1.5, `${when}: ${before.top} then ${after.top} after ${by} px`);
    };
    assert.equal(await frame.getAttribute(`${SET_TARGET} button`, "disabled"), "true");
    await follows(40, "awaited");
    await frame.waitForSelector(`${SET_TARGET} [role="alert"]`, { timeout: TIMEOUT_MS });
    await follows(-40, "refused");
  }));

/** A copy of the whole content: the copy event of the selection, answered by the page's own listener. */
const copied = (frame: Frame): Promise<string> => frame.evaluate(() => {
  const content = document.querySelector("#sphinx-myst-preview-content")!;
  const range = document.createRange();
  range.selectNodeContents(content);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
  const data = new DataTransfer();
  content.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
  return `${data.getData("text/plain")}\n${data.getData("text/html")}`.replace(/(?:drawing|mermaid)-\d+/gu, "drawing");
});

async function exported(frame: Frame): Promise<string> {
  const taken = await build({
    stdin: { contents: 'import { takeExportSnapshot } from "./src/page/modules/exportSnapshot"; globalThis.__snapshot = () => takeExportSnapshot(document, window);', resolveDir: path.resolve(__dirname, "../.."), loader: "ts" },
    bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
  });
  const snapshot = await frame.evaluate(`${taken.outputFiles[0]!.text}\n__snapshot()`) as ExportSnapshot;
  return buildHtmlExport(snapshot, { stem: "review", maxContentWidth: 0, imageData: () => undefined }).html
    .replace(/(?:drawing|mermaid)-\d+/gu, "drawing");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S5
test("a pick is in no copy and no export, and a diagram never entered is not read",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const frame = await studio(page, PLAIN, 4);
    await frame.evaluate(() => {
      (window as unknown as { __layouts: number }).__layouts = 0;
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (init) {
        (window as unknown as { __layouts: number }).__layouts += 1;
        return attach.call(this, init);
      };
    });
    const layouts = (): Promise<number> => frame.evaluate(() => (window as unknown as { __layouts: number }).__layouts);
    assert.equal(await layouts(), 0);
    const before = { copy: await copied(frame), file: await exported(frame) };
    await frame.evaluate(() => window.getSelection()!.removeAllRanges());
    const element = await drawn(frame, 0, "box", "B");
    // `drawn` lays a copy of its own, which the count takes out.
    await frame.evaluate(() => { (window as unknown as { __layouts: number }).__layouts = 0; });
    await click(page, frame, element.middle);
    assert.equal(await layouts(), 1, "only the entered diagram is read");
    assert.equal(await count(frame, PICKED), 1);
    assert.equal(await exported(frame), before.file);
    assert.equal(await copied(frame), before.copy);
  }));

// 501 links in one statement, one more than the elements of a flowchart are listed for.
const many = (name: string, total: number): string => Array.from({ length: total }, (_unused, index) => `${name}${index}`).join(" & ");
const LARGE = ["```mermaid", "flowchart LR", `  ${many("a", 3)} --> ${many("b", 167)}`, "```"];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
test("a flowchart of 501 arrows is drawn, offers no element, is not read and takes a comment as a whole",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, async (page) => {
    const text = ["# Review", "", "Before the chart.", "", ...LARGE, "", "After the chart.", ""].join("\n");
    const frame = await studio(page, text, 1);
    assert.equal(await frame.evaluate(() => {
      const source = document.querySelector<HTMLImageElement>(".myst-diagram img")!.src;
      const svg = new DOMParser().parseFromString(decodeURIComponent(source.slice(source.indexOf(",") + 1)), "image/svg+xml");
      return svg.querySelectorAll("g.edge[data-id]").length;
    }), 501, "Mermaid draws every arrow");
    await frame.evaluate(() => {
      (window as unknown as { __layouts: number }).__layouts = 0;
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (init) {
        (window as unknown as { __layouts: number }).__layouts += 1;
        return attach.call(this, init);
      };
      document.querySelector(".myst-diagram img")!.scrollIntoView({ block: "center" });
    });
    await settle(frame);
    const image = await rectOf(frame, ".myst-diagram img");
    const middle = { x: image.left + image.width / 2,
      y: Math.min(image.top + image.height / 2, await frame.evaluate(() => window.innerHeight / 2)) };
    await offersNothing(page, frame, middle, "a large flowchart");
    assert.equal(await frame.evaluate(() => (window as unknown as { __layouts: number }).__layouts), 0,
      "its drawing is not laid out to read its elements");

    // A selection that runs over the diagram comments it as a whole: the thread is written around it.
    await frame.evaluate(() => {
      const [before, after] = ["Before the chart.", "After the chart."].map((words) =>
        Array.from(document.querySelectorAll("p")).find((paragraph) => paragraph.textContent === words)!);
      const range = document.createRange();
      range.setStart(before!.firstChild!, 0);
      range.setEnd(after!.firstChild!, "After".length);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    });
    await settle(frame);
    await frame.click("button[data-okf-comment-create]");
    await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
    await frame.fill(`${BOX} textarea`, "On the whole chart");
    await frame.press(`${BOX} textarea`, "Control+Enter");
    const written = await changed(page, frame, 1);
    assert.match(written, /<!-- COMMENT:(t_\w+):start -->[\s\S]*?```mermaid\nflowchart LR\n[\s\S]*?\n```\n[\s\S]*?<!-- COMMENT:\1:end -->/u);
    assert.match(written, /On the whole chart/u);
    await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
    assert.doesNotMatch(written, /element="/u);
  }));
