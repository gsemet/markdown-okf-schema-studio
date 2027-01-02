/**
 * The field that edits the text of a box or of an arrow of a Mermaid diagram (CR 753), on the real
 * session and the real page in Chromium, through the web host: where a double-click opens it, what
 * Enter, Escape and a press outside do, and where no field opens. Skipped, with a message, when no
 * Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { Frame, Page } from "playwright-core";

import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { STALE_REQUEST } from "../../src/core/protocol/staleRequest";
import { appState, callStudio, launchHost, openHostPage, startStudio } from "../host-web/hostPage";
import { luminanceOf } from "../shared/diagramPictures";
import { TIMEOUT_MS } from "./chromiumPage";

const lines = (...all: string[]): string => all.join("\n");
const fenced = (source: string): string => `\`\`\`mermaid\n${source}\n\`\`\``;

const FLOW = lines("flowchart TD", "  subgraph G [Group]", "    A[Alpha] -->|go| B", "  end", "  B --> C");
const SEQUENCE = lines("sequenceDiagram", "  participant A as Alice", "  A->>B: Hello<br/>there");
const MMD = lines("flowchart LR", "  M[Stored] --> N", "");
const PIE = lines("pie", "  \"Reviewed\" : 1");
const CLASSES = lines("classDiagram", "  class Animal {", "    <<interface>>", "    +int age", "    +run()", "  }");
const ENTITIES = lines("erDiagram", "  CAR {", "    string plate", "    int seats", "  }");

const elementOf = (source: string, wanted: (element: { element: string; id?: string }) => boolean) => {
  const found = readDiagram(source)!.elements.find(wanted);
  assert.ok(found, source);
  return found;
};
const nameOf = (source: string, wanted: (element: { element: string; id?: string }) => boolean): string =>
  elementOf(source, wanted).name;

const COMMENT_BODY = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-30T10:00:00.000Z", body: "Why Alpha?" };
const DOCUMENT = lines("# Review", "",
  "<!-- COMMENT:t_9c8d7e60:start -->", "", fenced(FLOW), "", "<!-- COMMENT:t_9c8d7e60:end -->", "",
  fenced(SEQUENCE), "", "```{mermaid} flow.mmd", "```", "", fenced(PIE), "", fenced(CLASSES), "", fenced(ENTITIES), "",
  "A closing paragraph.", "",
  serializeThreadBlock("t_9c8d7e60", false, [COMMENT_BODY], "\n",
    diagramTargetOf(elementOf(FLOW, (one) => one.id === "A"), 1)), "");

const BOX_A = "g.node[data-id=\"A\"]";
const BOX_B = "g.node[data-id=\"B\"]";
const BOX_C = "g.node[data-id=\"C\"]";
const GROUP = "g.cluster[data-id=\"G\"]";
const LABELLED = `g.edgeLabel[data-id="${nameOf(FLOW, (one) => one.element === "arrow")}"]`;
const UNLABELLED = `g.edge[data-id="${readDiagram(FLOW)!.elements.filter((one) => one.element === "arrow")[1]!.name}"] > path:not(.marker)`;
const ALICE = "g.participant > g.actor-top[data-id=\"A\"]";
const MESSAGE = `g.message[data-id="${nameOf(SEQUENCE, (one) => one.element === "arrow")}"] > text`;
const STORED = "g.node[data-id=\"M\"]";
const SLICE = "path.pieCircle";

const FIELD = "[data-okf-diagram-text-field]";
const INPUT = `${FIELD} textarea`;
const REASON = "[data-okf-diagram-text-reason]:not([hidden])";
const HOVER = "[data-okf-comment-pick-outline][data-okf-comment-pick-state=\"hover\"]";
const COMMENT = "button[data-okf-comment-create=\"element\"]";
const EDIT = "button[data-okf-diagram-edit]";
const TOOLTIP = "[data-okf-diagram-tooltip]";
const BOX = "[data-okf-comment-compose]";
const POPOVER = "[data-okf-comment-popover]";
const REPLY = "[data-okf-comment-reply-input]";

/** The load hint of the toolbar, and the rows that roll up after it: they move the page. */
const TOOLBAR_MOVES = "[data-sphinx-preview-toolbar-hint], [data-sphinx-preview-toolbar-animating]";

interface Point { x: number; y: number }
/** The renders the page has not received yet, while a test holds them back. */
interface Held { __held?: MessageEvent[] }
type Identity = { documentId: string; revision: number; requestId: number };

const settle = (frame: Frame): Promise<unknown> => frame.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)))));

/** The middle of what `selector` draws in the diagram of rank `rank`, in the frame's window. */
async function middle(frame: Frame, rank: number, selector: string): Promise<Point> {
  const found = await frame.evaluate(({ at, wanted }) => {
    const image = document.querySelectorAll<HTMLImageElement>(".myst-diagram img")[at]!;
    const source = decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1));
    const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
    const fonts = root.getAttribute("style") ?? "";
    const svg = document.importNode(root, true) as unknown as SVGSVGElement;
    for (const styled of Array.from(svg.querySelectorAll("style, script"))) styled.remove();
    for (const styled of [svg, ...Array.from(svg.querySelectorAll("[style]"))]) styled.removeAttribute("style");
    svg.style.cssText = fonts;
    const box = image.getBoundingClientRect();
    const host = document.body.appendChild(document.createElement("div"));
    host.style.setProperty("position", "fixed");
    host.style.setProperty("left", `${box.left}px`);
    host.style.setProperty("top", `${box.top}px`);
    svg.setAttribute("width", String(box.width));
    svg.setAttribute("height", String(box.height));
    host.attachShadow({ mode: "open" }).appendChild(svg);
    const node = svg.querySelector(wanted);
    const rect = node?.getBoundingClientRect();
    const line = node instanceof SVGGeometryElement && wanted.includes("path")
      ? node.getPointAtLength(node.getTotalLength() / 2).matrixTransform(node.getScreenCTM()!) : undefined;
    // Inside the border of a group, beside what it holds.
    const point = !rect ? undefined : wanted.startsWith("g.cluster") ? { x: rect.left + 3, y: rect.top + 3 }
      : line ? { x: line.x, y: line.y } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    host.remove();
    return point;
  }, { at: rank, wanted: selector });
  assert.ok(found, `the drawing holds ${selector}`);
  return found;
}

/** The point, its diagram brought into the window. */
async function at(frame: Frame, rank: number, selector: string): Promise<Point> {
  await frame.evaluate((index) => document.querySelectorAll(".myst-diagram img")[index]!.scrollIntoView({ block: "center" }), rank);
  await settle(frame);
  return middle(frame, rank, selector);
}

async function inPage(frame: Frame, point: Point): Promise<Point> {
  const box = (await (await frame.frameElement()).boundingBox())!;
  return { x: box.x + point.x, y: box.y + point.y };
}

async function hover(page: Page, frame: Frame, point: Point): Promise<void> {
  const where = await inPage(frame, point);
  await page.mouse.move(where.x, where.y);
  await settle(frame);
}

async function click(page: Page, frame: Frame, point: Point, clickCount = 1): Promise<void> {
  await hover(page, frame, point);
  await page.mouse.down({ clickCount });
  await page.mouse.up({ clickCount });
  await settle(frame);
}

async function doubleClick(page: Page, frame: Frame, point: Point): Promise<void> {
  await click(page, frame, point, 1);
  await click(page, frame, point, 2);
}

const count = (frame: Frame, selector: string): Promise<number> => frame.locator(selector).count();

/** Waits until the diagrams stand where they stay. */
async function still(frame: Frame, images = 6): Promise<void> {
  await frame.waitForFunction((all) => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
    .filter((image) => image.complete && image.naturalWidth > 0).length === all, images, { timeout: TIMEOUT_MS });
  const places = (): Promise<string> => frame.evaluate(() => JSON.stringify(
    Array.from(document.querySelectorAll(".myst-diagram img"), (element) => element.getBoundingClientRect())));
  for (let step = 0, last = "", same = 0; step < 100 && same < 4; step += 1) {
    await frame.waitForTimeout(100);
    const now = await places();
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

async function inStudio(t: Parameters<typeof launchHost>[0], mode: "readwrite" | "readonly",
  run: (page: Page, frame: Frame) => Promise<void>,
  shown: { text: string; images: number; theme?: "light" | "dark" } = { text: DOCUMENT, images: 6 }): Promise<void> {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser, [], async (tab) => {
      await tab.addInitScript(() => {
        // What a host message must carry for the page to take it.
        window.addEventListener("message", (event) => {
          const data = event.data as { documentId?: unknown; requestId?: unknown } | null;
          if (window.parent !== window && typeof data?.documentId === "string" && typeof data.requestId === "number") {
            (window as unknown as { __identity: unknown }).__identity = data;
          }
        });
        // Before the listener of the page: a render waits here while a test holds them back.
        window.addEventListener("message", (event) => {
          const held = (window as Held).__held;
          if (!held || (event.data as { type?: unknown } | null)?.type !== "previewContentPatch") return;
          event.stopImmediatePropagation();
          held.push(event);
        });
      });
    });
    try {
      const frame = await startStudio(page, { text: shown.text, mode, theme: shown.theme ?? "light", files: { "doc.md": shown.text, "flow.mmd": MMD } });
      // The hint starts two frames after the load.
      await settle(frame);
      await frame.waitForFunction((moves) => !document.querySelector(moves), TOOLBAR_MOVES, { timeout: TIMEOUT_MS });
      await still(frame, shown.images);
      await run(page, frame);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

/** The host turns the review comments of the settings on or off. */
async function showComments(page: Page, frame: Frame, shown: boolean): Promise<void> {
  const identity = await frame.evaluate(() => {
    const { documentId, revision, requestId } = (window as unknown as { __identity: Identity }).__identity;
    return { documentId, revision, requestId };
  });
  await page.evaluate((said) => document.querySelector<HTMLIFrameElement>("#studio iframe")!.contentWindow!.postMessage(said, "*"),
    { type: "previewShowComments", showComments: shown, ...identity });
  await settle(frame);
}

const holdRenders = (frame: Frame): Promise<void> => frame.evaluate(() => { (window as Held).__held = []; });
const heldRenders = (frame: Frame): Promise<number> => frame.evaluate(() => (window as Held).__held?.length ?? 0);
const releaseRenders = (frame: Frame): Promise<void> => frame.evaluate(() => {
  const held = (window as Held).__held ?? [];
  delete (window as Held).__held;
  for (const { data, origin, source, ports } of held) {
    window.dispatchEvent(new MessageEvent("message", { data, origin, source, ports: [...ports] }));
  }
});

const fences = (text: string): string[] =>
  [...text.matchAll(/^```mermaid\n([\s\S]*?)\n```$/gmu)].map((fence) => fence[1]!);

const changes = async (page: Page): Promise<number> => (await appState(page)).changes.length;

/** The document after the next change, once the page shows it. */
async function changed(page: Page, frame: Frame, before: number, images = 6): Promise<string> {
  for (let step = 0; step < 100; step += 1) {
    const heard = (await appState(page)).changes;
    if (heard.length > before) {
      const text = heard[heard.length - 1]!;
      // The render comes after the write: until then the diagrams on the page are the ones before it.
      await frame.waitForFunction((sources) => sources.every((source) => document.body.textContent!.includes(source)),
        fences(text), { timeout: TIMEOUT_MS });
      await still(frame, images);
      return text;
    }
    await frame.waitForTimeout(100);
  }
  assert.fail(`no change: ${await frame.evaluate(() => document.body.innerText.slice(0, 2000))}`);
}

/** The labels of the `rank`th mermaid fence of a document. */
const labels = (text: string, rank: number): string[] =>
  readDiagram(fences(text)[rank]!)!.elements
    .flatMap((element) => element.label ? [element.label.shown] : []);

const evidence = async (frame: Frame, name: string): Promise<void> => {
  const directory = process.env.STUDIO_EVIDENCE_DIR;
  if (!directory) return;
  fs.mkdirSync(directory, { recursive: true });
  await (await frame.frameElement()).screenshot({ path: path.join(directory, name) });
};

/** Double-clicks the element and returns the value of the field it opened, all of it selected. */
async function opened(page: Page, frame: Frame, point: Point, when: string): Promise<string> {
  await doubleClick(page, frame, point);
  assert.equal(await count(frame, FIELD), 1, `${when}: a field`);
  const state = await frame.evaluate((selector) => {
    const input = document.querySelector<HTMLInputElement>(selector)!;
    return {
      value: input.value,
      focused: document.activeElement === input,
      selected: input.selectionStart === 0 && input.selectionEnd === input.value.length,
    };
  }, INPUT);
  assert.deepEqual([state.focused, state.selected], [true, true], `${when}: focused and selected`);
  assert.equal(await count(frame, `${POPOVER}, ${COMMENT}, ${HOVER}`), 0, `${when}: no popover, no pick`);
  return state.value;
}

async function escape(frame: Frame): Promise<void> {
  await frame.press(INPUT, "Escape");
  await settle(frame);
  assert.equal(await count(frame, FIELD), 0, "Escape closes the field");
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S2
test("CR 753 C4 C13: a double-click opens the field, Enter writes, Escape and a press outside write nothing",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    // A box that has a thread: its popover is closed.
    assert.equal(await opened(page, frame, await at(frame, 0, BOX_A), "box A"), "Alpha");
    assert.equal(await frame.evaluate((selector) =>
      document.querySelector("[data-sphinx-preview-content]")?.contains(document.querySelector(selector)) ?? false, FIELD),
    false, "the field is not in the content");
    await evidence(frame, "diagram-text-field.png");
    // Neither a pick nor a comment box while it is open.
    await hover(page, frame, await middle(frame, 0, BOX_C));
    assert.equal(await count(frame, HOVER), 0, "no outline under an open field");
    await frame.press(INPUT, "Control+Alt+m");
    await settle(frame);
    assert.equal(await count(frame, BOX), 0, "no comment box under an open field");
    // The key that ends a composition is the input method's.
    await frame.evaluate((selector) => document.querySelector(selector)!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true })), INPUT);
    assert.equal(await count(frame, FIELD), 1, "a composition is not saved");
    await frame.fill(INPUT, "Never written");
    await escape(frame);

    // A press outside writes nothing and picks nothing.
    await opened(page, frame, await at(frame, 0, BOX_B), "box B, shown with its id");
    assert.equal(await frame.inputValue(INPUT), "B");
    await frame.fill(INPUT, "Never written");
    await click(page, frame, await middle(frame, 0, BOX_C));
    assert.equal(await count(frame, `${FIELD}, ${COMMENT}`), 0, "the press closes the field and picks nothing");
    assert.equal(await changes(page), 0, "nothing is written");
    await hover(page, frame, await middle(frame, 0, BOX_B));
    assert.equal(await count(frame, HOVER), 1, "the outline comes back with no other press");
    await click(page, frame, await middle(frame, 0, BOX_C));
    assert.equal(await count(frame, COMMENT), 1, "the next press picks again");
    await frame.press("body", "Escape");
    await settle(frame);

    // Enter on an unchanged text writes nothing; an empty one is refused with its reason.
    await opened(page, frame, await at(frame, 0, LABELLED), "the labelled arrow");
    assert.equal(await frame.inputValue(INPUT), "go");
    await frame.press(INPUT, "Enter");
    await settle(frame);
    assert.equal(await count(frame, FIELD), 0);
    assert.equal(await changes(page), 0);
    await opened(page, frame, await at(frame, 0, LABELLED), "the labelled arrow again");
    await frame.fill(INPUT, "  ");
    await frame.press(INPUT, "Enter");
    await frame.waitForSelector(REASON, { timeout: TIMEOUT_MS });
    assert.equal(await frame.innerText(REASON), "The text cannot be empty.");
    assert.equal(await frame.inputValue(INPUT), "  ", "the typed text stays");
    await frame.fill(INPUT, "walk (slowly)");
    assert.equal(await count(frame, REASON), 0, "typing takes the reason away");
    await frame.press(INPUT, "Enter");
    let text = await changed(page, frame, 0);
    await frame.waitForSelector(FIELD, { state: "detached", timeout: TIMEOUT_MS });
    assert.ok(labels(text, 0).includes("walk (slowly)"), text);

    // The box that has a thread keeps it.
    await opened(page, frame, await at(frame, 0, BOX_A), "box A");
    await frame.fill(INPUT, "Alpha & Beta");
    await frame.press(INPUT, "Enter");
    text = await changed(page, frame, 1);
    assert.ok(labels(text, 0).includes("Alpha & Beta"), text);
    await click(page, frame, await at(frame, 0, BOX_A));
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    assert.ok((await frame.innerText(POPOVER)).includes("Why Alpha?"));
    await frame.press("body", "Escape");
    await settle(frame);

    // A sequence diagram: the label is shown with its break as it is written.
    assert.equal(await opened(page, frame, await at(frame, 1, MESSAGE), "the message"), "Hello<br/>there");
    await escape(frame);
    assert.equal(await opened(page, frame, await at(frame, 1, ALICE), "the participant"), "Alice");
    await frame.fill(INPUT, "Alicia");
    await frame.press(INPUT, "Enter");
    text = await changed(page, frame, 2);
    assert.ok(text.includes("participant A as Alicia"), text);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
test("CR 753 C11 C12: a thread, a popover that covers the element, comments hidden and comments off",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    const point = await at(frame, 0, BOX_A);
    await click(page, frame, point);
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    assert.equal(await frame.locator("button", { hasText: "Edit text" }).count(), 0, "no Edit text button in the popover");
    // The popover is put over the element: the second press of the double-click lands on it.
    assert.equal(await frame.evaluate(({ selector, x, y }) => {
      const popover = document.querySelector<HTMLElement>(selector)!;
      for (const [name, value] of [["position", "fixed"], ["left", `${x - 30}px`], ["top", `${y - 20}px`], ["z-index", "2147483647"]]) {
        popover.style.setProperty(name!, value!, "important");
      }
      return document.elementFromPoint(x, y)?.closest(selector) !== null;
    }, { selector: POPOVER, ...point }), true, "the popover covers the element");
    await click(page, frame, point, 2);
    assert.equal(await count(frame, FIELD), 1, "the field opens through the popover");
    assert.equal(await count(frame, POPOVER), 0, "the popover is closed");
    await escape(frame);

    // A popover with a reply that is not sent keeps its place: no field.
    await click(page, frame, await at(frame, 0, BOX_A));
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    await frame.fill(REPLY, "A reply being typed");
    await doubleClick(page, frame, await middle(frame, 0, BOX_C));
    assert.equal(await count(frame, FIELD), 0, "no field over a reply that is not sent");
    assert.equal(await frame.inputValue(REPLY), "A reply being typed");
    await frame.fill(REPLY, "");
    await frame.press("body", "Escape");
    await settle(frame);
    await frame.waitForSelector(POPOVER, { state: "detached", timeout: TIMEOUT_MS });

    // Without a thread, the pick of the first click goes with the field.
    const free = await at(frame, 0, BOX_C);
    await click(page, frame, free);
    assert.equal(await count(frame, COMMENT), 1);
    assert.equal(await count(frame, "[data-okf-diagram-edit]"), 1, "Edit stands beside Comment");
    await frame.press("body", "Escape");
    await settle(frame);
    assert.equal(await opened(page, frame, free, "comments shown, no thread"), "C");
    await escape(frame);

    const without = async (when: string): Promise<void> => {
      const box = await at(frame, 0, BOX_C);
      await click(page, frame, box);
      assert.equal(await count(frame, `${COMMENT}, ${POPOVER}`), 0, `${when}: a single click comments nothing`);
      assert.equal(await opened(page, frame, box, when), "C");
      await escape(frame);
      assert.equal(await opened(page, frame, await at(frame, 0, BOX_A), `${when}, with a thread`), "Alpha");
      await escape(frame);
    };
    await frame.dispatchEvent("[data-sphinx-preview-comments-toggle]", "click");
    await still(frame);
    await without("comments hidden");
    await frame.dispatchEvent("[data-sphinx-preview-comments-toggle]", "click");
    await still(frame);
    await showComments(page, frame, false);
    await without("comments off");
    await showComments(page, frame, true);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S6
test("CR 753 C5: no field on a group, an unlabelled arrow, a class member or entity attribute, a .mmd or pie diagram or in edit mode; the field follows the page",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    for (const [rank, selector, what] of [[0, GROUP, "a group"], [0, UNLABELLED, "an arrow without a label"], [2, STORED, "a .mmd box"],
      [3, SLICE, "another diagram type"], [4, "text.member.attribute", "a class member"], [4, "text.member.method", "a class method"],
      [4, "text.annotation", "a class annotation"], [5, "text.attribute-name", "an entity attribute"]] as const) {
      await doubleClick(page, frame, await at(frame, rank, selector));
      assert.equal(await count(frame, FIELD), 0, `no field on ${what}`);
      await frame.press("body", "Escape");
      await settle(frame);
    }

    // The name of a class and of an entity is edited, above their rows.
    for (const [rank, selector, name] of [[4, "text.title", "Animal"], [5, "text.name", "CAR"]] as const) {
      assert.equal(await opened(page, frame, await at(frame, rank, selector), `the name ${name}`), name);
      await escape(frame);
    }

    // The field stays over its element, with what was typed, when the page scrolls or is rendered again.
    const stands = async (when: string): Promise<void> => {
      const box = await middle(frame, 0, BOX_C);
      const field = await frame.evaluate((selector) => {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }, INPUT);
      assert.ok(Math.abs(field.x - box.x) <= 3 && Math.abs(field.y - box.y) <= 3,
        `${when}: the field ${JSON.stringify(field)} is over the box ${JSON.stringify(box)}`);
    };
    await opened(page, frame, await at(frame, 0, BOX_C), "box C");
    await stands("opened");
    await frame.fill(INPUT, "Typed");
    await frame.evaluate(() => window.scrollBy(0, 40));
    await settle(frame);
    await stands("scrolled");
    const longer = DOCUMENT.replace("# Review\n", "# Review\n\nA new paragraph.\n\nAnd another one.\n");
    assert.equal(await callStudio(page, "setText", longer), "done");
    await frame.waitForSelector("text=And another one.", { timeout: TIMEOUT_MS });
    await still(frame);
    assert.equal(await frame.inputValue(INPUT), "Typed", "the typed text stays over a new render");
    await stands("rendered again");
    const before = await changes(page);
    await frame.press(INPUT, "Enter");
    const text = await changed(page, frame, before);
    assert.ok(labels(text, 0).includes("Typed") && text.includes("A new paragraph."), text);

    await frame.dispatchEvent("[data-sphinx-preview-edit-toggle]", "click");
    await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']", { timeout: TIMEOUT_MS });
    await still(frame);
    await doubleClick(page, frame, await at(frame, 0, BOX_B));
    assert.equal(await count(frame, FIELD), 0, "no field in edit mode");
  }));

const PLANTUML = lines("# PlantUML", "", "```plantuml", "@startuml", "class Square", "class Circle", "Square --> Circle : turns", "@enduml",
  "```", "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S4
test("CR 753 C5: no field on a box or a labelled arrow of a PlantUML diagram, whose elements are commented only",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    for (const selector of ["g.entity[data-qualified-name=\"Square\"]", "g.link > text"]) {
      const point = await at(frame, 0, selector);
      await hover(page, frame, point);
      assert.ok(await count(frame, HOVER) > 0, `${selector} is an element`);
      await doubleClick(page, frame, point);
      assert.equal(await count(frame, FIELD), 0, `no field on ${selector}`);
      assert.equal(await count(frame, COMMENT), 1, `${selector} is picked`);
      await frame.press("body", "Escape");
      await settle(frame);
    }
  }, { text: PLANTUML, images: 1 }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S4
test("CR 753 C5: no field in a Studio that cannot write", { timeout: 4 * TIMEOUT_MS }, async (t) =>
  inStudio(t, "readonly", async (page, frame) => {
    for (const selector of [BOX_A, BOX_C, LABELLED]) {
      await doubleClick(page, frame, await at(frame, 0, selector));
      assert.equal(await count(frame, FIELD), 0, `no field on ${selector}`);
      await frame.press("body", "Escape");
      await settle(frame);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S4
test("CR 753 C4: no field opens on the drawing from before the text just written, and one opens on the next drawing",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    await opened(page, frame, await at(frame, 0, LABELLED), "the arrow");
    await frame.fill(INPUT, "walk");
    await holdRenders(frame);
    await frame.press(INPUT, "Enter");
    await frame.waitForSelector(FIELD, { state: "detached", timeout: TIMEOUT_MS });
    assert.equal(await changes(page), 1, "the text is written");
    await doubleClick(page, frame, await at(frame, 0, BOX_C));
    assert.equal(await count(frame, FIELD), 0, "no field on a drawing that is out of date");
    await frame.press("body", "Escape");
    for (let step = 0; step < 100 && await heldRenders(frame) === 0; step += 1) await frame.waitForTimeout(100);
    assert.ok(await heldRenders(frame) > 0, "the render was held back");
    await releaseRenders(frame);
    await changed(page, frame, 0);

    // On the new drawing the field opens, and what it writes is taken.
    assert.equal(await opened(page, frame, await at(frame, 0, BOX_C), "box C"), "C");
    await frame.fill(INPUT, "Third");
    await frame.press(INPUT, "Enter");
    const text = await changed(page, frame, 1);
    assert.ok(labels(text, 0).includes("walk") && labels(text, 0).includes("Third"), text);
  }));

/** The contrast of the text of `selector` on its own background, both opaque. */
async function contrast(frame: Frame, selector: string): Promise<number> {
  const colours = await frame.evaluate((wanted) => {
    const style = getComputedStyle(document.querySelector(wanted)!);
    return [style.color, style.backgroundColor];
  }, selector);
  for (const colour of colours) assert.match(colour, /^rgb\(/u, `${selector}: an opaque colour`);
  const [dark, light] = colours.map(luminanceOf).sort((a, b) => a - b);
  return (light! + 0.05) / (dark! + 0.05);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S8
test("CR 753 C6: the field and the reason of a refusal are readable in every page theme, on a light and a dark host",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    for (const theme of ["light", "dark"] as const) {
      await inStudio(t, "readwrite", async (page, frame) => {
        const modes: string[] = [];
        const poor: string[] = [];
        for (let turn = 0; turn < 4; turn += 1) {
          const mode = await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-theme-mode") ?? "");
          modes.push(mode);
          await opened(page, frame, await at(frame, 0, BOX_A), `${theme} host, ${mode} page`);
          await frame.fill(INPUT, "");
          await frame.press(INPUT, "Enter");
          await frame.waitForSelector(REASON, { timeout: TIMEOUT_MS });
          // Whatever colour transition the theme change started is over.
          await frame.waitForFunction(() => document.getAnimations().every((one) => one.playState !== "running"),
            undefined, { timeout: TIMEOUT_MS });
          for (const selector of [REASON, INPUT]) {
            const ratio = await contrast(frame, selector);
            if (ratio < 4.5) poor.push(`${theme} host, ${mode} page, ${selector}: ${ratio.toFixed(2)}`);
          }
          await escape(frame);
          await frame.dispatchEvent("[data-sphinx-preview-theme-toggle]", "click");
          await frame.waitForFunction((last) => document.documentElement.getAttribute("data-sphinx-preview-theme-mode") !== last,
            mode, { timeout: TIMEOUT_MS });
          await still(frame, 1);
        }
        assert.deepEqual([...modes].sort(), ["cream", "current", "dark", "white"]);
        assert.deepEqual(poor, []);
      }, { text: lines("# Colours", "", fenced(FLOW), ""), images: 1, theme });
    }
  });

const TWIN = fenced(lines("flowchart TD", "  A[Alpha] --> B"));
const TWINS = lines("# Twins", "", TWIN, "", "Between.", "", TWIN, "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S8
test("CR 753 C5: an element changed under the open field is not traded for the same one of another diagram",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    for (const changedRank of ["first", "second"] as const) {
      assert.equal(await callStudio(page, "setText", TWINS), "done");
      await frame.waitForFunction(() => !document.body.textContent!.includes("Zanzibar"),
        undefined, { timeout: TIMEOUT_MS });
      await still(frame, 2);
      const rank = changedRank === "first" ? 0 : 1;
      assert.equal(await opened(page, frame, await at(frame, rank, BOX_A), `${changedRank} twin`), "Alpha");
      await frame.fill(INPUT, "Typed");
      const offset = changedRank === "first" ? TWINS.indexOf("Alpha") : TWINS.lastIndexOf("Alpha");
      const other = `${TWINS.slice(0, offset)}Zanzibar${TWINS.slice(offset + "Alpha".length)}`;
      assert.equal(await callStudio(page, "setText", other), "done");
      await frame.waitForFunction(() => document.body.textContent!.includes("Zanzibar"),
        undefined, { timeout: TIMEOUT_MS });
      await still(frame, 2);
      const before = await changes(page);
      await frame.press(INPUT, "Enter");
      await settle(frame);
      assert.equal(await changes(page), before, `${changedRank} twin: nothing is written`);
      assert.equal(await frame.innerText(REASON), STALE_REQUEST, changedRank);
      assert.equal(await frame.inputValue(INPUT), "Typed", "the typed text stays");
      await escape(frame);
    }
  }, { text: TWINS, images: 2 }));

const PINGS = lines("sequenceDiagram", "  A->>B: ping", "  A->>B: ping");
const TWIN_MESSAGES = lines("# Twin messages", "", fenced(PINGS), "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S8
test("CR 753 C5: a twin message that moved onto the place of the edited one is not written",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    const second = readDiagram(PINGS)!.elements.filter((one) => one.element === "arrow")[1]!.name;
    assert.equal(await opened(page, frame, await at(frame, 0, `g.message[data-id="${second}"] > text`), "the second ping"), "ping");
    await frame.fill(INPUT, "Typed");
    // One message before both: the first ping now stands where the second one stood.
    const shifted = TWIN_MESSAGES.replace("sequenceDiagram\n", "sequenceDiagram\n  A->>B: pong\n");
    assert.equal(await callStudio(page, "setText", shifted), "done");
    await frame.waitForFunction(() => document.body.textContent!.includes("pong"), undefined, { timeout: TIMEOUT_MS });
    await still(frame, 1);
    const before = await changes(page);
    await frame.press(INPUT, "Enter");
    await settle(frame);
    assert.equal(await changes(page), before, "nothing is written");
    assert.equal(await frame.innerText(REASON), STALE_REQUEST);
    assert.equal(await frame.inputValue(INPUT), "Typed", "the typed text stays");

    // The source as the field opened on it, with text added elsewhere: the same message is saved.
    assert.equal(await callStudio(page, "setText", TWIN_MESSAGES.replace("# Twin messages\n", "# Twin messages\n\nAdded.\n")), "done");
    await frame.waitForSelector("text=Added.", { timeout: TIMEOUT_MS });
    await still(frame, 1);
    const restored = await changes(page);
    await frame.press(INPUT, "Enter");
    const text = await changed(page, frame, restored, 1);
    assert.ok(text.includes("  A->>B: ping\n  A->>B: Typed\n"), text);
  }, { text: TWIN_MESSAGES, images: 1 }));

interface Box { left: number; top: number; right: number; bottom: number }

const boxOf = (frame: Frame, selector: string): Promise<Box> => frame.evaluate((wanted) => {
  const { left, top, right, bottom } = document.querySelector(wanted)!.getBoundingClientRect();
  return { left, top, right, bottom };
}, selector);

const apart = (one: Box, other: Box): boolean =>
  one.right <= other.left || other.right <= one.left || one.bottom <= other.top || other.bottom <= one.top;

/**
 * A text of the drawing as the reader sees it: where it stands, and its font and colour at the size shown.
 * Of a shape: where it stands, and its colour is its fill.
 */
const drawnText = (frame: Frame, rank: number, selector: string): Promise<Box & {
  family: string; size: number; weight: string; color: string;
}> => frame.evaluate(({ at: index, wanted }) => {
  const image = document.querySelectorAll<HTMLImageElement>(".myst-diagram img")[index]!;
  const root = new DOMParser().parseFromString(
    decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)), "image/svg+xml").documentElement;
  const fonts = root.getAttribute("style") ?? "";
  for (const styled of Array.from(root.querySelectorAll("style, script"))) styled.remove();
  for (const styled of Array.from(root.querySelectorAll("[style]"))) styled.removeAttribute("style");
  const svg = document.importNode(root, true) as unknown as SVGSVGElement;
  svg.style.cssText = fonts;
  const shown = image.getBoundingClientRect();
  const host = document.body.appendChild(document.createElement("div"));
  host.style.setProperty("position", "fixed");
  host.style.setProperty("left", `${shown.left}px`);
  host.style.setProperty("top", `${shown.top}px`);
  svg.setAttribute("width", String(shown.width));
  svg.setAttribute("height", String(shown.height));
  host.attachShadow({ mode: "open" }).appendChild(svg);
  const text = svg.querySelector<SVGGraphicsElement>(wanted)!;
  const style = getComputedStyle(text.querySelector("tspan") ?? text);
  const context = document.createElement("canvas").getContext("2d")!;
  context.fillStyle = style.fill;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  const { left, top, right, bottom } = text.getBoundingClientRect();
  const found = {
    left, top, right, bottom, family: style.fontFamily, weight: style.fontWeight,
    size: Number.parseFloat(style.fontSize) * text.getScreenCTM()!.a, color: `rgb(${red}, ${green}, ${blue})`,
  };
  host.remove();
  return found;
}, { at: rank, wanted: selector });

/** How many pixels of the area differ from the background of the field: none of an old text shows. */
async function strayPixels(page: Page, frame: Frame, area: Box): Promise<number> {
  const corner = await inPage(frame, { x: area.left, y: area.top });
  const taken = await page.screenshot({
    clip: { x: corner.x, y: corner.y, width: area.right - area.left, height: area.bottom - area.top },
  });
  return frame.evaluate(async ({ data, selector }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const wanted = getComputedStyle(document.querySelector(selector)!).backgroundColor.match(/\d+/gu)!.map(Number);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let stray = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (wanted.slice(0, 3).some((channel, at) => Math.abs(pixels[index + at]! - channel) > 8)) stray += 1;
    }
    return stray;
  }, { data: taken.toString("base64"), selector: INPUT });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
test("CR 771 C1 C2 C3: the tooltip offers Edit and says what a double-click does, only where a double-click opens the field",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    for (const [rank, selector, value] of [[0, BOX_C, "C"], [0, LABELLED, "go"]] as const) {
      const point = await at(frame, rank, selector);
      await click(page, frame, point);
      assert.equal(await frame.locator(EDIT).getAttribute("aria-label"), "Edit the text of this element");
      assert.ok((await frame.innerText(TOOLTIP)).includes("Double-click to edit"), `${selector}: the hint`);
      const [tooltip, comment, edit, hint] = await Promise.all([TOOLTIP, COMMENT, EDIT, `${TOOLTIP} > span`]
        .map((one) => boxOf(frame, one)));
      assert.ok(apart(comment!, edit!) && apart(comment!, hint!) && apart(edit!, hint!), `${selector}: nothing overlaps`);
      const view = await frame.evaluate(() => ({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }));
      assert.ok(tooltip!.left >= 0 && tooltip!.top >= 0 && tooltip!.right <= view.right && tooltip!.bottom <= view.bottom,
        `${selector}: in the window ${JSON.stringify(tooltip)}`);
      assert.ok(point.y > tooltip!.bottom || point.y < tooltip!.top, `${selector}: the element is not covered`);
      if (selector === BOX_C) await evidence(frame, "diagram-tooltip.png");
      await frame.click(EDIT);
      await settle(frame);
      assert.equal(await count(frame, TOOLTIP), 0, "the tooltip is gone");
      assert.deepEqual(await frame.evaluate((wanted) => {
        const input = document.querySelector<HTMLTextAreaElement>(wanted)!;
        return [input.value, document.activeElement === input, input.selectionStart, input.selectionEnd];
      }, INPUT), [value, true, 0, value.length], `${selector}: the field a double-click opens`);
      await escape(frame);
    }
    // Comment alone where a double-click opens no field.
    for (const [rank, selector, what] of [[0, GROUP, "a group"], [0, UNLABELLED, "an arrow without a label"],
      [2, STORED, "a .mmd box the host cannot save"], [4, "text.member.attribute", "a class member"]] as const) {
      await click(page, frame, await at(frame, rank, selector));
      assert.equal(await count(frame, COMMENT), 1, `${what}: Comment`);
      assert.equal(await count(frame, `${EDIT}, ${TOOLTIP} > span`), 0, `${what}: no Edit, no hint`);
      await frame.press("body", "Escape");
      await settle(frame);
    }
  }));

const SET_TARGET = "[data-okf-comment-retarget=\"element\"]";
const FILLER = Array.from({ length: 30 }, (_, rank) => `Paragraph ${rank + 1}.`).join("\n\n");
const EDGES = lines("# Edges", "", FILLER, "", "<!-- COMMENT:t_9c8d7e60:start -->", "",
  fenced(lines("flowchart LR", "  A[Alpha] --> B[Beta] --> C[Gamma]")), "", "<!-- COMMENT:t_9c8d7e60:end -->", "", FILLER, "",
  serializeThreadBlock("t_9c8d7e60", false, [COMMENT_BODY], "\n",
    diagramTargetOf(elementOf("flowchart LR\n  A[Alpha] --> B[Beta] --> C[Gamma]", (one) => one.id === "A"), 1)), "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S10
test("CR 771 C3: the tooltip and Set target stay apart and inside the window at each of its edges",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    await page.setViewportSize({ width: 360, height: 600 });
    await still(frame, 1);
    const height = await frame.evaluate(() => window.innerHeight);
    for (const [selector, edge] of [[BOX_A, "top"], [BOX_C, "top"], [BOX_B, "bottom"], [BOX_C, "bottom"]] as const) {
      const when = `${selector} at the ${edge}`;
      await frame.evaluate(({ at: side, window: tall }) => {
        const image = document.querySelector(".myst-diagram img")!.getBoundingClientRect();
        window.scrollBy(0, side === "top" ? image.top - 2 : image.bottom - tall + 2);
      }, { at: edge, window: height });
      await settle(frame);
      if (selector !== BOX_A) {
        await click(page, frame, await at(frame, 0, BOX_A));
        assert.equal(await count(frame, POPOVER), 1, `${when}: the thread is open`);
      }
      await click(page, frame, await at(frame, 0, selector === BOX_A ? BOX_B : selector));
      const shown = [COMMENT, EDIT, `${TOOLTIP} > span`, ...(selector === BOX_A ? [] : [SET_TARGET])];
      const boxes = await Promise.all(shown.map((one) => boxOf(frame, one)));
      const width = await frame.evaluate(() => window.innerWidth);
      for (const [rank, box] of boxes.entries()) {
        assert.ok(box!.left >= 0 && box!.top >= 0 && box!.right <= width && box!.bottom <= height,
          `${when}: ${shown[rank]} is in the window ${JSON.stringify(box)}`);
        for (const [other, next] of boxes.slice(rank + 1).entries()) {
          assert.ok(apart(box!, next!), `${when}: ${shown[rank]} overlaps ${shown[rank + 1 + other]}`);
        }
      }
      await frame.press("body", "Escape");
      await settle(frame);
    }
  }, { text: EDGES, images: 1 }));

const LOOKS = lines("# Looks", "", fenced(lines("flowchart LR", "  A[Request] --> B{Approved?}", "  B -->|yes| C[Done]",
  "  classDef hot fill:#b00020,color:#ffffff", "  class C hot")), "", fenced(CLASSES), "", fenced(SEQUENCE), "");
const PARTICIPANT = `${ALICE} > text`;

/** Turns the theme of the page until its background is light or dark. */
async function pageTheme(frame: Frame, theme: "light" | "dark", images: number): Promise<void> {
  for (let turn = 0; turn < 4; turn += 1) {
    const colour = await frame.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if ((luminanceOf(colour) < 0.5) === (theme === "dark")) {
      await still(frame, images);
      return;
    }
    const mode = await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-theme-mode") ?? "");
    await frame.dispatchEvent("[data-sphinx-preview-theme-toggle]", "click");
    await frame.waitForFunction((last) => document.documentElement.getAttribute("data-sphinx-preview-theme-mode") !== last,
      mode, { timeout: TIMEOUT_MS });
    await still(frame, images);
  }
  assert.fail(`no ${theme} page`);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S11
test("CR 771 C4: the field takes the place, the font and the colour of the label it edits, light and dark",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    for (const theme of ["light", "dark"] as const) {
      await inStudio(t, "readwrite", async (page, frame) => {
        await pageTheme(frame, theme, 3);
        for (const [rank, selector, what, shape] of [[0, `${BOX_A} > text`, "a box", `${BOX_A} > rect`],
          [0, `${BOX_B} > text`, "a diamond", `${BOX_B} > polygon`], [0, `${BOX_C} > text`, "a box of a classDef", `${BOX_C} > rect`],
          [0, "g.edgeLabel text", "an arrow label", undefined], [1, "text.title", "a class name", undefined],
          [2, PARTICIPANT, "a participant", `${ALICE} > rect`]] as const) {
          const when = `${what}, ${theme}`;
          const point = await at(frame, rank, selector);
          const label = await drawnText(frame, rank, selector);
          await doubleClick(page, frame, point);
          const field = await frame.evaluate((wanted) => {
            const input = document.querySelector(wanted)!;
            const style = getComputedStyle(input);
            const { left, top, right, bottom } = input.getBoundingClientRect();
            return { left, top, right, bottom, family: style.fontFamily, weight: style.fontWeight,
              size: Number.parseFloat(style.fontSize), color: style.color, background: style.backgroundColor };
          }, INPUT);
          assert.deepEqual([field.family, field.weight, field.color], [label.family, label.weight, label.color], when);
          assert.ok(Math.abs(field.size - Math.max(11, label.size)) <= 0.5, `${when}: size ${field.size} for ${label.size}`);
          assert.ok(Math.abs((field.left + field.right) - (label.left + label.right)) <= 6
            && Math.abs((field.top + field.bottom) - (label.top + label.bottom)) <= 6,
          `${when}: centred ${JSON.stringify(field)} on ${JSON.stringify(label)}`);
          if (shape) assert.equal(field.background, (await drawnText(frame, rank, shape)).color, `${when}: the fill of the shape`);
          if (what === "a box of a classDef") assert.equal(field.background, "rgb(176, 0, 32)", when);
          assert.ok(await contrast(frame, INPUT) >= 4.5, `${when}: readable`);
          if (what === "a diamond") await evidence(frame, `diagram-text-field-${theme}.png`);
          await frame.fill(INPUT, "");
          await settle(frame);
          assert.equal(await strayPixels(page, frame, label), 0, `${when}: nothing of the old text shows`);
          await escape(frame);
        }
      }, { text: LOOKS, images: 3, theme });
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S11
test("CR 771 C5 C6: a long text wraps and grows the field, and takes no line break",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    await opened(page, frame, await at(frame, 0, BOX_B), "box B");
    const short = await boxOf(frame, INPUT);
    await frame.fill(INPUT, "A text several times as long as the label it takes the place of, which wraps");
    await settle(frame);
    const long = await boxOf(frame, INPUT);
    assert.ok(long.bottom - long.top > 2 * (short.bottom - short.top), "the field grows in height");
    assert.ok(Math.abs((long.left + long.right) - (short.left + short.right)) <= 2, "and stays centred");
    assert.equal(await frame.evaluate((wanted) => {
      const input = document.querySelector<HTMLTextAreaElement>(wanted)!;
      return input.scrollHeight <= input.clientHeight + 1 && input.scrollWidth <= input.clientWidth + 1;
    }, INPUT), true, "the whole text shows");
    await evidence(frame, "diagram-text-field-long.png");

    // A pasted text keeps no line break, and Shift with Enter writes as Enter does.
    await frame.fill(INPUT, "");
    await frame.evaluate((wanted) => {
      const data = new DataTransfer();
      data.setData("text/plain", "one\r\ntwo\nthree\n");
      document.querySelector(wanted)!.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, INPUT);
    assert.equal(await frame.inputValue(INPUT), "one two three");
    const before = await changes(page);
    await frame.press(INPUT, "Shift+Enter");
    const text = await changed(page, frame, before);
    assert.ok(labels(text, 0).includes("one two three"), text);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S11
test("CR 771 C5: where Mermaid does not wrap, the field widens with the text up to the width of the element",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    for (const [rank, selector, shape, what] of [[1, "text.title", "g.node", "a class name"],
      [2, PARTICIPANT, `${ALICE} > rect`, "a participant"]] as const) {
      await doubleClick(page, frame, await at(frame, rank, selector));
      const short = await boxOf(frame, INPUT);
      const element = await drawnText(frame, rank, shape);
      await frame.fill(INPUT, "A name several times as long as its element is wide, which wraps at that width");
      await settle(frame);
      const long = await boxOf(frame, INPUT);
      assert.ok(long.right - long.left > short.right - short.left + 10, `${what}: wider than the name`);
      assert.ok(Math.abs((long.right - long.left) - (element.right - element.left)) <= 3,
        `${what}: as wide as its element ${JSON.stringify([long, element])}`);
      assert.ok(long.bottom - long.top > 2 * (short.bottom - short.top), `${what}: then it grows in height`);
      await escape(frame);
    }
  }, { text: LOOKS, images: 3 }));

const MEDIUM = lines("# Medium", "", fenced(lines("flowchart LR",
  "  A[Alpha] --> B[Bravo] --> C[Charlie] --> D[Delta] --> E[Echo] --> F[Foxtrot]")), "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S11
test("CR 771 C5: the open field stays on its label through a zoom, and keeps the typed text",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    // A wide frame: the zoom sizes the column, which bounds a diagram wider than it.
    await page.setViewportSize({ width: 1600, height: 800 });
    await still(frame, 1);
    await opened(page, frame, await at(frame, 0, BOX_B), "box B");
    await frame.fill(INPUT, "Typed");
    const size = (): Promise<number> => frame.evaluate((wanted) =>
      Number.parseFloat(getComputedStyle(document.querySelector(wanted)!).fontSize), INPUT);
    const full = await size();
    // A narrow frame keeps the zoom buttons out of sight.
    for (let step = 0; step < 3; step += 1) await frame.dispatchEvent("[data-sphinx-preview-zoom-out]", "click");
    await still(frame, 1);
    await settle(frame);
    const field = await boxOf(frame, INPUT);
    const label = await drawnText(frame, 0, `${BOX_B} > text`);
    assert.ok(await size() < full - 1, `its text follows the zoom from ${full}`);
    assert.ok(Math.abs((field.left + field.right) - (label.left + label.right)) <= 6
      && Math.abs((field.top + field.bottom) - (label.top + label.bottom)) <= 6,
    `centred ${JSON.stringify(field)} on ${JSON.stringify(label)}`);
    assert.equal(await frame.inputValue(INPUT), "Typed");
  }, { text: MEDIUM, images: 1 }));

const WIDE = lines("# Wide", "", fenced(lines("flowchart LR",
  "  A[Alpha] --> B[Bravo] --> C[Charlie] --> D[Delta] --> E[Echo] --> F[Foxtrot] --> G[Golf] --> H[Hotel] --> I[India] --> J[Juliett] --> K[Kilo]")), "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S11
test("CR 771 C4: the text of the field is 11 CSS pixels when the drawn label is smaller",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    await page.setViewportSize({ width: 360, height: 600 });
    await still(frame, 1);
    await doubleClick(page, frame, await at(frame, 0, `${BOX_A} > text`));
    const label = await drawnText(frame, 0, `${BOX_A} > text`);
    assert.ok(label.size < 10, `a small label: ${label.size}`);
    assert.equal(await frame.evaluate((wanted) => getComputedStyle(document.querySelector(wanted)!).fontSize, INPUT), "11px");
  }, { text: WIDE, images: 1 }));

/** Whether a press in the middle of `selector` reaches it, as nothing is painted over it there. */
const reached = (frame: Frame, selector: string): Promise<boolean> => frame.evaluate((wanted) => {
  const node = document.querySelector(wanted)!;
  const { left, top, width, height } = node.getBoundingClientRect();
  return node.contains(document.elementFromPoint(left + width / 2, top + height / 2));
}, selector);

const TOOLBAR = "[data-sphinx-preview-toolbar]";

/** A drawing as wide as the column, whose last box stands under the toolbar when it is scrolled there. */
const ROW = "flowchart LR\n  A[Alpha] --> B[Beta] --> C[Gamma] --> D[Delta] --> E[Epsilon] --> F[Zeta] --> G[Omega]";
const RIGHT = "g.node[data-id=\"G\"]";
const WIDE_EDGES = lines("# Edges", "", FILLER, "", "<!-- COMMENT:t_9c8d7e60:start -->", "", fenced(ROW), "",
  "<!-- COMMENT:t_9c8d7e60:end -->", "", FILLER, "",
  serializeThreadBlock("t_9c8d7e60", false, [COMMENT_BODY], "\n",
    diagramTargetOf(elementOf(ROW, (one) => one.id === "A"), 1)), "");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S10
test("CR 771 C3: the floating toolbar covers no button of the tooltip, and the field stands over it",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inStudio(t, "readwrite", async (page, frame) => {
    if (await frame.locator("[data-sphinx-preview-toolbar-more]").isHidden()) {
      await frame.dispatchEvent("[data-sphinx-preview-toolbar-collapse]", "click");
      await frame.waitForFunction((moves) => !document.querySelector(moves), TOOLBAR_MOVES, { timeout: TIMEOUT_MS });
      await still(frame, 1);
    }
    for (const retarget of [false, true]) {
      const when = retarget ? "with Set target" : "alone";
      if (retarget) {
        await click(page, frame, await at(frame, 0, BOX_A));
        assert.equal(await count(frame, POPOVER), 1, "the thread is open");
      }
      // The box just under the toolbar, in its columns: the tooltip above it would be behind the toolbar.
      const start = await at(frame, 0, RIGHT);
      const bar = await boxOf(frame, TOOLBAR);
      await frame.evaluate((by) => window.scrollBy(0, by), start.y - bar.bottom - 30);
      await settle(frame);
      const point = await middle(frame, 0, RIGHT);
      assert.ok(point.x > bar.left && point.x < bar.right, `${when}: the box stands in the columns of the toolbar`);
      await click(page, frame, point);
      for (const shown of [COMMENT, EDIT, ...(retarget ? [`${SET_TARGET} button`] : [])]) {
        assert.ok(await reached(frame, shown), `${when}: ${shown} is reached ${JSON.stringify(
          [await boxOf(frame, shown), await boxOf(frame, TOOLBAR)])}`);
      }
      if (retarget) {
        await frame.press("body", "Escape");
      } else {
        await frame.click(EDIT);
        await settle(frame);
        // The field follows its label under the toolbar.
        const field = await boxOf(frame, INPUT);
        await frame.evaluate((by) => window.scrollBy(0, by), (field.top + field.bottom) / 2 - bar.bottom + 20);
        await settle(frame);
        assert.ok((await boxOf(frame, INPUT)).top < bar.bottom, "the field stands in the rows of the toolbar");
        assert.ok(await reached(frame, INPUT), "the field is over the toolbar");
        await escape(frame);
      }
      await settle(frame);
    }
  }, { text: WIDE_EDGES, images: 1 }));
