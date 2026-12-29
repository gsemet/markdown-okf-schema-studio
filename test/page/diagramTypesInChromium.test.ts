/**
 * The elements of a drawn Mermaid sequence, class, state and ER diagram (CR 731): the boxes, arrows and
 * groups listed from the source are those the locked Mermaid draws, and on the real session and the
 * real page in Chromium, through the web host, each one is outlined where it is drawn, picked,
 * commented and highlighted. Skipped, with a message, when no Chromium starts
 * (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { Frame, Page } from "playwright-core";

import { readDiagram } from "../../src/core/comments/readDiagram";
import { appState, launchHost, openHostPage, startStudio } from "../host-web/hostPage";
import { openPreviewPage } from "./chartPage";
import { TIMEOUT_MS } from "./chromiumPage";

const lines = (...all: string[]): string => all.join("\n");
const fenced = (source: string): string => `\`\`\`mermaid\n${source}\n\`\`\``;

/** A sample and the names Mermaid draws that are never an element. */
const SAMPLES: ReadonlyArray<[source: string, never?: readonly string[]]> = [
  [lines("---", "title: Front matter", "---", "sequenceDiagram", "  %% A->>Nobody: a comment", "  autonumber",
    "  participant A as Alice", "  actor Bob", "  box Aqua Group one", "    participant C", "  end", "  box transparent",
    "    participant D", "  end", "  A->>Bob: Hello", "  Bob-->>A: Hi; A->>A: self 🎉", "  alt some case", "    C-x D: no", "  end",
    "  Note over A,Bob: a note", "  A->E:", "  activate E", "  deactivate E", "  create participant F", "  A->>F: make",
    "  destroy F", "  F->>A: bye", "  participant G@{ \"type\": \"database\", \"alias\": \"Store\" }", "  box Named",
    "    participant H", "  end"), ["subgraph box:2"]],
  [lines("sequenceDiagram", "  A->>B: I #9829; you #35; and # not; A->>B: next<br/>line", "  participant C as Carl #9829; x",
    "  A->>C: tail # comment", "  B-xC:", "  C->>C: wrap: around")],
  [lines("classDiagram", "  note \"a note\"", "  namespace Shapes {", "    class Square[\"A square\"]", "    class Circle",
    "  }", "  namespace A.B {", "    class X~T~", "  }", "  Animal \"1\" <|-- \"*\" Dog : is a", "  bar ()-- foo",
    "  foo2 --() bar2", "  Dog : +bark()", "  Dog --> Animal", "  note for Dog \"woof\"", "  `Back tick` .. Square",
    "  class Empty {", "    +int size", "  }", "  <<interface>> Empty"), ["subgraph A"]],
  [lines("classDiagram-v2", "  direction LR", "  class Duck~T~:::loud", "  Duck <|.. Goose", "  Duck o--o Goose : a #35; b",
    "  classDef loud fill:#f00")],
  [lines("stateDiagram-v2", "  direction LR", "  [*] --> Still", "  Still --> [*]", "  W : Waiting",
    "  state \"Long name\" as L", "  state Comp {", "    [*] --> Inner : go", "    --", "    Other", "  }",
    "  state C <<choice>>", "  state F <<fork>>", "  Still --> C", "  C --> F", "  state J <<join>>", "  F --> J",
    "  note right of W : hi", "  note left of L",
    "    two lines", "  end note", "  W --> L:::loud", "  classDef loud fill:#f00"),
  ["box C", "box F", "box J"]],
  [lines("stateDiagram", "  A --> B", "  B --> [*]", "  state P {", "    state Q {", "      q1 --> q2", "    }", "  }")],
  [lines("erDiagram", "  CUSTOMER ||--o{ ORDER : places", "  p[Person] { string name PK \"a } brace\" }",
    "  \"Two words\" }o..|| p : \"\"", "  subgraph G1 [\"Group one\"]", "    A1", "  end", "  subgraph \"Quoted title\"",
    "    B1 one or zero to many(1) B2 : x", "  end", "  u one to one v : y", "  u u--o{ v : md", "  style A1 fill:#f00",
    "  class A1,B1 loud")],
];

/** The start and end points of a state diagram. */
const POINT = /^box \S*_(?:start|end)$/u;

/** The diagrams of the four types of the visual fixtures, but those broken on purpose. */
function fixtureDiagrams(): string[] {
  const folder = path.resolve(__dirname, "../../../test/visual/fixtures");
  return fs.readdirSync(folder)
    .filter((name) => name.endsWith(".md") && !/^(?:40|105)-/u.test(name))
    .flatMap((name) => [...fs.readFileSync(path.join(folder, name), "utf8").replace(/\r\n/gu, "\n")
      .matchAll(/^(`{3,})\{?mermaid\}?[^\n]*\n([\s\S]*?)\n\1/gmu)].map((match) => match[2]!.replace(/^(?::[\w-]+:.*\n)+\n?/u, "")))
    .filter((source) => /^\s*(?:sequenceDiagram|classDiagram|stateDiagram|erDiagram)/mu.test(source));
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S7
test("CR 731 C1: what is listed is what Mermaid draws, for the samples and the visual fixtures", { timeout: 4 * TIMEOUT_MS }, async (t) => {
  const fixtures = fixtureDiagrams();
  assert.ok(fixtures.length >= 1, `${fixtures.length} fixture diagrams`);
  const samples: typeof SAMPLES = [...SAMPLES, ...fixtures.map((source): [string] => [source])];
  const opened = await openPreviewPage(samples.map(([source]) => fenced(source)).join("\n\n"), {}, "light", undefined, "mermaid");
  if (!opened) {
    assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start");
    return t.skip("no Chromium can start here (run `just dev` to install it)");
  }
  t.after(opened.close);
  await opened.page.waitForFunction((count) => document.querySelectorAll(".myst-mermaid-diagram[data-render-state]").length === count, samples.length);
  const drawnNames = await opened.page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].map((diagram) => {
    const address = diagram.querySelector("img")?.getAttribute("src");
    if (!address) return null;
    const svg = new DOMParser().parseFromString(decodeURIComponent(address.slice(address.indexOf(",") + 1)), "image/svg+xml");
    const ids = (selector: string): string[] => [...svg.querySelectorAll(selector)].map((element) => element.getAttribute("data-id")!);
    const arrows = [...svg.querySelectorAll("g.edge[data-id] > path:not(.marker), g.transition[data-id]:not(.note-edge) > path:not(.marker), "
      + "g.message[data-id] > .messageLine0, g.message[data-id] > .messageLine1")].map((line) => line.parentElement!.getAttribute("data-id")!);
    return [
      ...ids("g.node[data-id]:not(.note):not(.interface):not(.statediagram-note), g.participant > g.actor-top[data-id]").map((id) => `box ${id}`),
      ...ids("g.cluster[data-id], g.statediagram-cluster[data-id]:not(.statediagram-region), g.box[data-id]").map((id) => `subgraph ${id}`),
      ...[...new Set(arrows)].filter((id) => !id.startsWith("edgeNote")).map((id) => `arrow ${id}`),
    ].sort();
  }));
  samples.forEach(([source, never = []], index) => {
    const listing = readDiagram(source);
    assert.ok(listing && listing.elements.length > 0, source);
    assert.ok(drawnNames[index], `Mermaid draws ${source}`);
    assert.deepEqual(listing.elements.map(({ element, name }) => `${element} ${name}`).sort(),
      drawnNames[index]!.filter((name) => !never.includes(name) && !POINT.test(name)), source);
  });
});

const SEQUENCE = lines("sequenceDiagram", "  box Team", "    participant A as Alice", "    participant B as Bob", "  end",
  "  participant C", "  participant D", "  A->>B: Hello", "  alt ok", "    C->>D: Ship it", "  end", "  Note over D: a note");
const CLASSES = lines("classDiagram", "  namespace Shapes {", "    class Square", "    class Circle", "  }",
  "  Square --> Circle : turns into", "  bar ()-- Square", "  note for Circle \"round\"");
const STATES = lines("stateDiagram-v2", "  [*] --> Idle", "  state Working {", "    Busy --> Waiting : wait", "  }",
  "  Idle --> Working : start", "  state Pick <<choice>>", "  Idle --> Pick", "  note right of Idle : hi",
  "  state Split <<fork>>", "  Pick --> Split", "  state Meet <<join>>", "  Split --> Meet");
const ENTITIES = lines("erDiagram", "  subgraph G1 [\"Sales\"]", "    CUSTOMER", "    ORDER", "  end",
  "  CUSTOMER ||--o{ ORDER : places");
const SOURCES = [SEQUENCE, CLASSES, STATES, ENTITIES];
const DOCUMENT = lines("# Review", "", ...SOURCES.flatMap((source, index) => [`## Diagram ${index + 1}`, "", fenced(source), ""]),
  "A closing paragraph.", "");

/** Of each diagram: a box, a labelled arrow and a group, with the source a comment on each quotes. */
const CASES: ReadonlyArray<Record<"box" | "arrow" | "subgraph", [name: string, quote: string]>> = [
  { box: ["A", "A as Alice"], arrow: ["m:A>B", "A->>B: Hello"], subgraph: ["box:1", "box Team"] },
  { box: ["Square", "Square"], arrow: ["id_Square_Circle_1", "Square --> Circle : turns into"], subgraph: ["Shapes", "namespace Shapes"] },
  { box: ["Idle", "Idle"], arrow: ["edge1", "Busy --> Waiting : wait"], subgraph: ["Working", "state Working"] },
  { box: ["CUSTOMER", "CUSTOMER"], arrow: ["id_CUSTOMER_ORDER_0", "CUSTOMER ||--o{ ORDER : places"],
    subgraph: ["G1", "subgraph G1 [\"Sales\"]"] },
];

const HOVER = "[data-okf-comment-pick-outline][data-okf-comment-pick-state=\"hover\"]";
const PICKED = "[data-okf-comment-pick-outline][data-okf-comment-pick-state=\"picked\"]";
const COMMENT = "button[data-okf-comment-create=\"element\"]";
const BOX = "[data-okf-comment-compose]";
const POPOVER = "[data-okf-comment-popover]";
const highlight = (id: string): string => `[data-okf-comment-element][data-okf-comment-thread="${id}"]`;

interface Rect { left: number; top: number; width: number; height: number }
type Drawn = Rect & { middle: { x: number; y: number } };
/** `lower` is the second drawing of a participant, `label` the text of an arrow. */
type Part = "box" | "lower" | "subgraph" | "arrow" | "label" | "note";

const settle = (frame: Frame): Promise<unknown> => frame.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)))));

/** Where the browser draws a part of the diagram of rank `rank`: the picture's SVG, laid over the picture. */
async function measure(frame: Frame, rank: number, part: Part, name: string): Promise<Drawn> {
  const found = await frame.evaluate(({ at, kind, wanted }) => {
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
    const id = `[data-id="${wanted}"]`;
    const label = `g.edgeLabel${id}, g.message${id} > text`;
    const line = `g.edge${id} > path:not(.marker), g.transition${id} > path:not(.marker), `
      + `g.message${id} > .messageLine0, g.message${id} > .messageLine1`;
    const selector = {
      box: `g.node${id}, g.participant > g.actor-top${id}`,
      lower: `g.participant > g.actor-bottom${id}`,
      subgraph: `g.cluster${id}, g.statediagram-cluster${id}, g.box${id}`,
      arrow: `${line}, ${label}`,
      label,
      note: wanted,
    }[kind];
    const rects = [...svg.querySelectorAll(selector)].map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.width > 0 || rect.height > 0);
    const path = kind === "arrow" ? svg.querySelector<SVGGeometryElement>(line) : null;
    const half = path?.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
    host.remove();
    if (rects.length === 0) return undefined;
    const margin = kind === "arrow" || kind === "label" ? 6 : 0;
    const left = Math.min(...rects.map((rect) => rect.left)) - margin;
    const top = Math.min(...rects.map((rect) => rect.top)) - margin;
    const width = Math.max(...rects.map((rect) => rect.right)) + margin - left;
    const height = Math.max(...rects.map((rect) => rect.bottom)) + margin - top;
    // Inside the border of a group, beside what it holds.
    const middle = kind === "subgraph" ? { x: left + 3, y: top + 3 }
      : half ? { x: half.x, y: half.y } : { x: left + width / 2, y: top + height / 2 };
    return { left, top, width, height, middle };
  }, { at: rank, kind: part, wanted: name });
  assert.ok(found, `the drawing holds ${part} ${name}`);
  return found;
}

/** The part, its middle brought into the window. */
async function drawn(frame: Frame, rank: number, part: Part, name: string): Promise<Drawn> {
  await frame.evaluate((at) => document.querySelectorAll(".myst-diagram img")[at]!.scrollIntoView({ block: "center" }), rank);
  await settle(frame);
  const first = await measure(frame, rank, part, name);
  const outside = await frame.evaluate(({ y }) => y < 80 || y > window.innerHeight - 40, first.middle);
  if (!outside) return first;
  await frame.evaluate(({ y }) => window.scrollBy(0, y - window.innerHeight / 2), first.middle);
  await settle(frame);
  return measure(frame, rank, part, name);
}

async function hover(page: Page, frame: Frame, point: { x: number; y: number }): Promise<void> {
  const box = (await (await frame.frameElement()).boundingBox())!;
  await page.mouse.move(box.x + point.x, box.y + point.y);
  await settle(frame);
}

async function click(page: Page, frame: Frame, point: { x: number; y: number }): Promise<void> {
  await hover(page, frame, point);
  await page.mouse.down();
  await page.mouse.up();
  await settle(frame);
}

const count = (frame: Frame, selector: string): Promise<number> => frame.locator(selector).count();

const rectsOf = (frame: Frame, selector: string): Promise<Rect[]> => frame.evaluate((wanted) =>
  [...document.querySelectorAll(wanted)].map((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }), selector);

/** One of the boxes of `selector` stands on the drawn part, within 1.5 CSS pixels. */
async function stands(frame: Frame, selector: string, part: Rect, label: string): Promise<void> {
  const shown = await rectsOf(frame, selector);
  assert.ok(shown.some((one) => (["left", "top", "width", "height"] as const).every((side) => Math.abs(one[side] - part[side]) <= 1.5)),
    `${label}: drawn ${JSON.stringify(part)}, shown ${JSON.stringify(shown)}`);
}

async function inHost(t: Parameters<typeof launchHost>[0], text: string, files: Record<string, string>, diagrams: number,
  run: (page: Page, frame: Frame) => Promise<void>): Promise<void> {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text, mode: "readwrite", files: { "doc.md": text, ...files } });
      await frame.waitForFunction((wanted) => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
        .filter((image) => image.complete && image.naturalWidth > 0).length === wanted, diagrams, { timeout: TIMEOUT_MS });
      const places = (): Promise<string> => frame.evaluate(() => JSON.stringify(
        Array.from(document.querySelectorAll(".myst-diagram img"), (element) => element.getBoundingClientRect())));
      for (let step = 0, last = "", same = 0; step < 100 && same < 4; step += 1) {
        await frame.waitForTimeout(100);
        const now = await places();
        same = now === last ? same + 1 : 0;
        last = now;
      }
      await run(page, frame);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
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

const evidence = async (frame: Frame, name: string): Promise<void> => {
  const directory = process.env.STUDIO_EVIDENCE_DIR;
  if (!directory) return;
  fs.mkdirSync(directory, { recursive: true });
  await (await frame.frameElement()).screenshot({ path: path.join(directory, name) });
};

/** Picks at the middle of `part`, writes a comment by the button or the shortcut, and returns its thread id. */
async function comment(page: Page, frame: Frame, part: Drawn, way: "button" | "shortcut", quote: string,
  changes: number, ids: Set<string>): Promise<string> {
  await click(page, frame, part.middle);
  assert.equal(await count(frame, COMMENT), 1, `${quote}: picked`);
  if (way === "button") await frame.click(COMMENT);
  else await frame.press("body", "Control+Alt+m");
  await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
  assert.ok((await frame.innerText(BOX)).includes(quote), `the box quotes ${quote}: ${await frame.innerText(BOX)}`);
  await frame.fill(`${BOX} textarea`, `On ${quote}`);
  await frame.press(`${BOX} textarea`, "Control+Enter");
  const text = await changed(page, frame, changes);
  await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
  const added = [...text.matchAll(/<!-- COMMENT:(t_\w+):start -->/gu)].map((match) => match[1]!).find((id) => !ids.has(id));
  assert.ok(added, `${quote}: a thread was written`);
  ids.add(added);
  await frame.waitForSelector(highlight(added), { timeout: TIMEOUT_MS });
  await settle(frame);
  return added;
}

/** The popover of the open thread shows what was written, then closes. */
async function opens(frame: Frame, body: string): Promise<void> {
  await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
  assert.ok((await frame.innerText(POPOVER)).includes(body), body);
  await frame.press("body", "Escape");
  await frame.waitForSelector(POPOVER, { state: "detached", timeout: TIMEOUT_MS });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
test("CR 731 C5: a box, an arrow and a group of each type are outlined where drawn, commented and highlighted",
  { timeout: 16 * TIMEOUT_MS }, async (t) => inHost(t, DOCUMENT, {}, 4, async (page, frame) => {
    const ids = new Set<string>();
    let changes = 0;
    for (const [rank, cases] of CASES.entries()) {
      for (const [kind, [name, quote]] of Object.entries(cases) as Array<["box" | "arrow" | "subgraph", [string, string]]>) {
        const when = `diagram ${rank + 1} ${kind}`;
        const element = await drawn(frame, rank, kind, name);
        await hover(page, frame, element.middle);
        assert.equal(await frame.getAttribute(HOVER, "data-okf-comment-pick-outline"), kind, when);
        await stands(frame, HOVER, await measure(frame, rank, kind, name), `${when} outline`);
        if (kind === "arrow") {
          const label = await drawn(frame, rank, "label", name);
          await hover(page, frame, label.middle);
          await stands(frame, HOVER, await measure(frame, rank, "arrow", name), `${when} outline from its label`);
        }
        const target = await drawn(frame, rank, kind === "arrow" ? "label" : kind, name);
        const id = await comment(page, frame, target, kind === "arrow" ? "shortcut" : "button", quote, changes += 1, ids);
        await drawn(frame, rank, kind, name);
        const margin = kind === "arrow" ? await measure(frame, rank, "arrow", name) : await measure(frame, rank, kind, name);
        await stands(frame, highlight(id), margin, `${when} highlight`);
        await click(page, frame, (await drawn(frame, rank, kind, name)).middle);
        await opens(frame, `On ${quote}`);
      }
      await evidence(frame, `types-highlights-${rank + 1}.png`);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
test("CR 731 C5: either drawing of a participant picks it, and both are highlighted and open its thread",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, DOCUMENT, {}, 4, async (page, frame) => {
    const lower = await drawn(frame, 0, "lower", "B");
    await hover(page, frame, lower.middle);
    assert.equal(await count(frame, HOVER), 2, "both drawings are outlined");
    await stands(frame, HOVER, await measure(frame, 0, "lower", "B"), "the outline of the lower drawing");
    await stands(frame, HOVER, await measure(frame, 0, "box", "B"), "the outline of the upper drawing");
    await click(page, frame, lower.middle);
    assert.equal(await count(frame, PICKED), 2);
    /** The button stands nearer the drawing that was clicked than the other one. */
    const beside = async (selector: string): Promise<void> => {
      const [shown] = await rectsOf(frame, selector);
      const below = await measure(frame, 0, "lower", "B");
      const above = await measure(frame, 0, "box", "B");
      const from = (part: Rect): number => Math.abs(shown!.top + shown!.height / 2 - (part.top + part.height / 2));
      assert.ok(from(below) < from(above), `${selector} stands beside the lower drawing: ${JSON.stringify({ shown, below, above })}`);
    };
    await beside(COMMENT);
    await frame.press("body", "Escape");
    await settle(frame);
    const id = await comment(page, frame, await drawn(frame, 0, "lower", "B"), "button", "B as Bob", 1, new Set());
    assert.equal(await count(frame, highlight(id)), 2, "both drawings are highlighted");
    await drawn(frame, 0, "lower", "B");
    await stands(frame, highlight(id), await measure(frame, 0, "lower", "B"), "the highlight of the lower drawing");
    await stands(frame, highlight(id), await measure(frame, 0, "box", "B"), "the highlight of the upper drawing");
    await click(page, frame, (await drawn(frame, 0, "box", "B")).middle);
    await opens(frame, "On B as Bob");

    // The popover opened on the lower drawing stays there when the page places the threads again.
    await click(page, frame, (await drawn(frame, 0, "lower", "B")).middle);
    await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    /** The popover stands against the lower drawing, above or below it. */
    const against = async (): Promise<void> => {
      const [shown] = await rectsOf(frame, POPOVER);
      const below = await measure(frame, 0, "lower", "B");
      const gap = Math.min(Math.abs(shown!.top - (below.top + below.height)), Math.abs(shown!.top + shown!.height - below.top));
      assert.ok(gap < 20, `the popover stands against the lower drawing: ${JSON.stringify({ shown, below })}`);
    };
    await against();
    await frame.fill("[data-okf-comment-reply-input]", "Still here");
    await frame.press("[data-okf-comment-reply-input]", "Control+Enter");
    await changed(page, frame, 2);
    await frame.waitForFunction((selector) => document.querySelector(selector)?.textContent?.includes("Still here"), POPOVER, { timeout: TIMEOUT_MS });
    await settle(frame);
    await against();
  }));

/**
 * Where nothing of its own is offered: a rank, the selector of the drawn part, and what may still be
 * there (the group around it, and at a point or a circle the arrow that reaches it).
 */
const NOTHING: ReadonlyArray<[rank: number, what: string, selector: string, never: string[]]> = [
  [0, "a note of a sequence", "g.note-over, g.note", ["box", "arrow"]],
  [0, "an alt frame", "g.fragment", ["box", "arrow"]],
  [1, "a note of a class diagram", "g.node.note", ["box", "arrow"]],
  [1, "an interface circle", "g.node.interface", ["box"]],
  [2, "the start point", "g.node[data-id=\"root_start\"]", ["box"]],
  [2, "a choice point", "g.node[data-id=\"Pick\"]", ["box"]],
  [2, "a fork bar", "g.node[data-id=\"Split\"]", ["box"]],
  [2, "a join bar", "g.node[data-id=\"Meet\"]", ["box"]],
  [2, "a note of a state diagram", "g.node.statediagram-note", ["box", "arrow"]],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR 731 C5: a message inside alt and the link of an interface circle are picked; notes, points, bars and circles are not",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, DOCUMENT, {}, 4, async (page, frame) => {
    for (const [rank, name] of [[0, "m:C>D"], [1, "id_interface0_Square_2"]] as const) {
      await click(page, frame, (await drawn(frame, rank, "arrow", name)).middle);
      assert.equal(await frame.getAttribute(PICKED, "data-okf-comment-pick-outline"), "arrow", name);
      await frame.press("body", "Escape");
      await settle(frame);
    }
    for (const [rank, what, selector, never] of NOTHING) {
      const part = await drawn(frame, rank, "note", selector);
      const point = what === "an alt frame" ? { x: part.left + 3, y: part.top + 3 } : part.middle;
      const offered = async (state: string): Promise<void> => {
        for (const kind of never) assert.equal(await count(frame, `${state}[data-okf-comment-pick-outline="${kind}"]`), 0, `${what}: ${kind}`);
      };
      await hover(page, frame, point);
      await offered(HOVER);
      await click(page, frame, point);
      await offered(PICKED);
      await frame.press("body", "Escape");
      await settle(frame);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR 731 C11: another diagram type, written or kept in a file, offers nothing",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    const text = lines("# Review", "", fenced("mindmap\n  root\n    B[Review]"), "", "```{mermaid} flow.mmd", "```", "");
    await inHost(t, text, { "flow.mmd": "mindmap\n  root\n    A[Request]\n" }, 2, async (page, frame) => {
      assert.equal(await count(frame, ".myst-diagram[data-diagram-file]"), 1, "the second diagram comes from a file");
      for (const rank of [0, 1]) {
        await frame.evaluate((at) => document.querySelectorAll(".myst-diagram img")[at]!.scrollIntoView({ block: "center" }), rank);
        await settle(frame);
        const rect = (await rectsOf(frame, ".myst-diagram img"))[rank]!;
        // Across the picture, so that an element would be met.
        for (let step = 1; step < 6; step += 1) {
          const point = { x: rect.left + (rect.width * step) / 6, y: rect.top + Math.min(rect.height * step, rect.height * 5) / 6 };
          await click(page, frame, point);
          assert.equal(await count(frame, `${HOVER}, ${PICKED}, ${COMMENT}`), 0, `diagram ${rank + 1} at ${step}`);
        }
      }
    });
  });
