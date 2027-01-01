/**
 * Commenting a box, an arrow and a group of each PlantUML type (CR 733), on the real session and the
 * real page in Chromium, through the web host and the built-in engine: each is outlined where it is
 * drawn, picked, commented and highlighted, and what is no element offers nothing. Skipped, with a
 * message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Frame, Page } from "playwright-core";

import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { openPreviewPage, takeSnapshot } from "./chartPage";
import { TIMEOUT_MS } from "./chromiumPage";
import {
  answer, BOX, changed, click, COMMENT, comment, count, evidence, highlight, HOVER, hover, inHost, opens, PICKED, posted, type Rect,
  settle, stands,
} from "./diagramPickPage";
import { arrow, type Case, CASES, drawn, frame, head, type Kind, label, measure, node, type Part, tail } from "./plantUmlDrawnPage";

const lines = (...all: string[]): string => all.join("\n");
const uml = (...all: string[]): string => lines("@startuml", ...all, "@enduml");
const fenced = (source: string): string => `\`\`\`plantuml\n${source}\n\`\`\``;

const documentOf = (cases: readonly Case[]): string => lines("# Review", "",
  ...cases.flatMap(({ source }, index) => [`## Diagram ${index + 1}`, "", fenced(source), ""]), "A closing paragraph.", "");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
test("CR 733 C5: a box, an arrow and a group of each type are outlined where drawn, commented and highlighted",
  { timeout: 24 * TIMEOUT_MS }, async (t) => inHost(t, documentOf(CASES), {}, CASES.length, async (page, shown) => {
    const ids = new Set<string>();
    let changes = 0;
    for (const [rank, cases] of CASES.entries()) {
      for (const kind of ["box", "arrow", "subgraph"] as const satisfies readonly Kind[]) {
        const [first, quote] = cases[kind];
        const part = typeof first === "string" ? arrow(first) : first;
        const when = `diagram ${rank + 1} ${kind}`;
        const element = await drawn(shown, rank, part);
        await hover(page, shown, element.middle);
        assert.equal(await shown.getAttribute(HOVER, "data-okf-comment-pick-outline"), kind, when);
        await stands(shown, HOVER, await measure(shown, rank, part), `${when} outline`);
        const target = await drawn(shown, rank, typeof first === "string" ? label(first) : part);
        if (kind === "arrow") {
          await hover(page, shown, target.middle);
          await stands(shown, HOVER, await measure(shown, rank, part), `${when} outline from its label`);
        }
        const id = await comment(page, shown, target, kind === "arrow" ? "shortcut" : "button", quote, changes += 1, ids);
        await drawn(shown, rank, part);
        await stands(shown, highlight(id), await measure(shown, rank, part), `${when} highlight`);
        await click(page, shown, (await drawn(shown, rank, part)).middle);
        await opens(shown, `On ${quote}`);
      }
      await evidence(shown, `plantuml-highlights-${rank + 1}.png`);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
test("CR 733 C5: either drawing of a participant picks it, and both are highlighted and open its thread",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, documentOf(CASES.slice(0, 1)), {}, 1, async (page, shown) => {
    const lower = await drawn(shown, 0, tail("Bob"));
    await hover(page, shown, lower.middle);
    assert.equal(await count(shown, HOVER), 2, "both drawings are outlined");
    await stands(shown, HOVER, await measure(shown, 0, tail("Bob")), "the outline of the lower drawing");
    await stands(shown, HOVER, await measure(shown, 0, head("Bob")), "the outline of the upper drawing");
    await click(page, shown, lower.middle);
    assert.equal(await count(shown, PICKED), 2);
    await shown.press("body", "Escape");
    await settle(shown);
    const id = await comment(page, shown, await drawn(shown, 0, tail("Bob")), "button", "Bob", 1, new Set());
    assert.equal(await count(shown, highlight(id)), 2, "both drawings are highlighted");
    await drawn(shown, 0, tail("Bob"));
    await stands(shown, highlight(id), await measure(shown, 0, tail("Bob")), "the highlight of the lower drawing");
    await stands(shown, highlight(id), await measure(shown, 0, head("Bob")), "the highlight of the upper drawing");
    await click(page, shown, (await drawn(shown, 0, head("Bob"))).middle);
    await opens(shown, "On Bob");
  }));

const MERMAID = "```mermaid\nflowchart LR\n  M --> N\n```";
const DIAGRAM_FILE = "```{mermaid} flow.mmd\n```";
const PARTICIPANTS = fenced(uml("participant Alice", "participant Bob", "Alice -> Bob : Hello"));
const CLASSES = fenced(uml("class Square", "class Circle", "Square --> Circle : turns"));
/** The box each diagram of a note is commented on: its drawn part and its id. */
const RANKED: ReadonlyMap<string, readonly [part: Part, id: string]> = new Map([
  [MERMAID, [{ selector: "g.node", text: "M" }, "M"]],
  [PARTICIPANTS, [head("Alice"), "Alice"]],
  [CLASSES, [node("Square"), "Square"]],
]);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
test("CR 733 C11: the page counts Mermaid and PlantUML diagrams and a diagram file in one rank, as the host does",
  { timeout: 24 * TIMEOUT_MS }, async (t) => {
    for (const blocks of [
      [MERMAID, PARTICIPANTS, CLASSES],
      [PARTICIPANTS, MERMAID, CLASSES],
      [MERMAID, PARTICIPANTS, DIAGRAM_FILE, CLASSES],
      [PARTICIPANTS, DIAGRAM_FILE, MERMAID, CLASSES],
    ]) {
      const text = lines("# Review", "", "::::{note}", blocks.join("\n\n"), "::::", "", "After.", "");
      await inHost(t, text, { "flow.mmd": "flowchart TB\n  X --> Y\n" }, blocks.length, async (page, shown) => {
        const ids = new Set<string>();
        const stored: Array<[thread: string, rank: number, part: Part]> = [];
        for (const [index, block] of blocks.entries()) {
          const [part, id] = RANKED.get(block) ?? [];
          if (!part) continue;
          const thread = await comment(page, shown, await drawn(shown, index, part), "button", id!, stored.length + 1, ids);
          const written = new RegExp(`<target kind="diagram" diagram="(\\d+)" element="box" id="${id}"`, "u")
            .exec(await changed(page, shown, stored.length + 1));
          assert.equal(written?.[1], String(index + 1), `the rank written for ${id}`);
          stored.push([thread, index, part]);
        }
        for (const [thread, index, part] of stored) {
          await drawn(shown, index, part);
          await stands(shown, highlight(thread), await measure(shown, index, part), `the highlight in diagram ${index + 1}`);
        }
      });
    }
  });

/** Where nothing of its own is offered: a rank, the drawn part and the kinds that must not be there. */
const NOTHING: ReadonlyArray<[rank: number, what: string, part: Part, never: Kind[]]> = [
  [0, "a note of a sequence", { selector: "text", text: "a note" }, ["box", "arrow"]],
  [0, "the word of an alt frame", { selector: "text", text: "alt" }, ["box", "arrow"]],
  [1, "a note of a class diagram", { selector: "text", text: "round" }, ["box", "arrow"]],
  [2, "the start point", { selector: "g.start_entity" }, ["box"]],
  [2, "a note of a state diagram", { selector: "text", text: "hi" }, ["box", "arrow"]],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR 733 C5: a message inside alt is picked; notes, alt frames and start points are not",
  { timeout: 8 * TIMEOUT_MS }, async (t) => inHost(t, documentOf(CASES.slice(0, 3)), {}, 3, async (page, shown) => {
    await click(page, shown, (await drawn(shown, 0, arrow("Ship it"))).middle);
    assert.equal(await shown.getAttribute(PICKED, "data-okf-comment-pick-outline"), "arrow", "the message inside alt");
    await shown.press("body", "Escape");
    await settle(shown);
    for (const [rank, what, part, never] of NOTHING) {
      const at = await drawn(shown, rank, part);
      const offered = async (state: string): Promise<void> => {
        for (const kind of never) assert.equal(await count(shown, `${state}[data-okf-comment-pick-outline="${kind}"]`), 0, `${what}: ${kind}`);
      };
      await hover(page, shown, at.middle);
      await offered(HOVER);
      await click(page, shown, at.middle);
      await offered(PICKED);
      await shown.press("body", "Escape");
      await settle(shown);
    }
  }));

/** The document of `source` with one stored thread on the element of kind `element` whose text is `text`. */
function commented(source: string, element: Kind, text: string): { document: string; id: string } {
  const found = readDiagram(source, "plantuml")!.elements.find((one) => one.element === element && one.text === text)!;
  const id = "t_9c8d7e6f";
  const block = serializeThreadBlock(id, false,
    [{ id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Stored before" }], "\n",
    diagramTargetOf(found, 1));
  return { id, document: lines("# Review", "", markerText(id, "start"), "", fenced(source), "", markerText(id, "end"), "", block, "") };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S2
test("CR 733 C5: a highlighted element opens its thread also when the preview offers no new comment",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    const { document, id } = commented(CASES[0]!.source, "arrow", ": Hello");
    await inHost(t, document, {}, 1, async (page, shown) => {
      await shown.waitForSelector(highlight(id), { timeout: TIMEOUT_MS });
      const message = await drawn(shown, 0, arrow("Hello"));
      await stands(shown, highlight(id), message as Rect, "the highlight of the stored thread");
      await click(page, shown, message.middle);
      await opens(shown, "Stored before");
      await click(page, shown, (await drawn(shown, 0, head("Carol"))).middle);
      assert.equal(await count(shown, `${COMMENT}, ${BOX}`), 0, "no new comment is offered");
    }, "readonly");
  });

/** The diagrams that offer no element, then one that does: the page is one that offers. */
const NOT_OFFERED = ["object diagram", "activity diagram", "mind map", "failed diagram", "included content"];
const NEVER = lines("# Review", "",
  fenced(uml("object Left", "object Right", "Left --> Right : has")), "",
  fenced(uml("start", ":work;", "stop")), "",
  fenced(lines("@startmindmap", "* Root", "** Leaf", "@endmindmap")), "",
  fenced(uml("class Broken", "this is no statement ???")), "",
  "```{include} part.md", "```", "",
  fenced(uml("class Offered")), "",
  "```{uml} shapes.puml", "```", "");
const NEVER_FILES = {
  "shapes.puml": uml("class Kept", "Kept --> Other : points"),
  "part.md": `${fenced(uml("class Carried"))}\n`,
};

/** The preview opened on its own, with comments, its diagrams drawn. */
async function preview(t: TestContext, text: string, files: Record<string, string>): Promise<Page | undefined> {
  const opened = await openPreviewPage(text, files, "light", undefined, "plantuml", { pageRuntime: true, comments: true });
  if (!opened) {
    assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start");
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
  t.after(opened.close);
  await opened.page.waitForFunction(() => Array.from(document.querySelectorAll(".myst-plantuml-diagram"))
    .every((diagram) => diagram.hasAttribute("data-render-state")), undefined, { timeout: 4 * TIMEOUT_MS });
  await settle(opened.page.mainFrame());
  return opened.page;
}

/** Points over the drawing of the diagram of rank `rank`, its window scrolled to it. */
async function pointsOver(shown: Frame, rank: number): Promise<Array<{ x: number; y: number }>> {
  await shown.evaluate((at) => document.querySelectorAll(".myst-plantuml-diagram")[at]!.scrollIntoView({ block: "center" }), rank);
  await settle(shown);
  return shown.evaluate((at) => {
    const box = document.querySelectorAll(".myst-plantuml-diagram")[at]!.querySelector("img, p")!.getBoundingClientRect();
    const steps = [0.08, 0.3, 0.5, 0.7, 0.92];
    return steps.flatMap((across) => steps.map((down) => ({ x: box.left + box.width * across, y: box.top + box.height * down })));
  }, rank);
}

async function offersNothing(page: Page, rank: number, when: string): Promise<void> {
  const shown = page.mainFrame();
  for (const point of await pointsOver(shown, rank)) {
    await hover(page, shown, point);
    assert.equal(await count(shown, HOVER), 0, `${when}: no outline`);
    await click(page, shown, point);
    assert.equal(await count(shown, `${HOVER}, ${PICKED}, ${COMMENT}`), 0, `${when}: nothing offered`);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR 733 C14: other types, a failed diagram, included content and edit mode offer nothing; a .puml file offers",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const page = await preview(t, NEVER, NEVER_FILES);
    if (!page) return;
    const shown = page.mainFrame();
    assert.equal(await count(shown, ".myst-plantuml-diagram"), NOT_OFFERED.length + 2);
    for (const [rank, when] of NOT_OFFERED.entries()) await offersNothing(page, rank, when);

    const filed = await count(shown, ".myst-diagram img") - 1;
    await click(page, shown, (await drawn(shown, filed, node("Kept"))).middle);
    assert.equal(await count(shown, COMMENT), 1, "a .puml file offers its elements");
    assert.ok(!(await posted(page)).some((message) => message.type === "previewLink"), "and a click on one keeps the file closed");
    await shown.press("body", "Escape");
    await settle(shown);
    const [offered] = await pointsOver(shown, NOT_OFFERED.length).then((points) => [points[12]!]);
    await click(page, shown, offered);
    assert.equal(await count(shown, COMMENT), 1, "the same page does offer");
    await shown.press("body", "Escape");
    await shown.press("body", "e");
    await shown.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']", { timeout: TIMEOUT_MS });
    await settle(shown);
    await hover(page, shown, (await pointsOver(shown, NOT_OFFERED.length))[12]!);
    assert.equal(await count(shown, `${HOVER}, ${PICKED}, ${COMMENT}`), 0, "edit mode");
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR 733 C14: the old side of a comparison offers nothing", { timeout: 16 * TIMEOUT_MS }, async (t) => {
  const page = await preview(t, lines("# Review", "", fenced(uml("class Kept")), ""), {});
  if (!page) return;
  const shown = page.mainFrame();
  await shown.dispatchEvent("[data-sphinx-preview-sbs-toggle]", "click");
  const card = await shown.evaluate(() => {
    const content = document.querySelector("#sphinx-myst-preview-content")!;
    const block = content.querySelector(".myst-diagram")!.closest("[data-line]")!;
    return { html: content.innerHTML, line: Number(block.getAttribute("data-line")), end: Number(block.getAttribute("data-end-line")) };
  });
  const span = { start: card.line, end: Math.max(card.line, card.end), baseStart: card.line, baseEnd: Math.max(card.line, card.end) };
  await answer(page, "previewBaselineDiff", { html: card.html, hunks: [span], available: true });
  await shown.waitForSelector("[data-okf-sbs-side=\"base\"] .myst-diagram img", { timeout: TIMEOUT_MS });
  await settle(shown);
  assert.equal(await shown.evaluate(() => document.querySelector(".myst-plantuml-diagram")!.closest("[data-okf-sbs-side]")
    ?.getAttribute("data-okf-sbs-side")), "base", "the first diagram of the page is the old one");
  await offersNothing(page, 0, "old side");
});

/** The page's content as a copy takes it. */
const copied = (shown: Frame): Promise<string> => shown.evaluate(() => {
  const content = document.querySelector("#sphinx-myst-preview-content")!;
  const range = document.createRange();
  range.selectNodeContents(content);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
  const data = new DataTransfer();
  content.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
  window.getSelection()!.removeAllRanges();
  return `${data.getData("text/plain")}\n${data.getData("text/html")}`;
});

/** The HTML export of the page. */
const exported = async (page: Page): Promise<string> =>
  buildHtmlExport(await takeSnapshot(page), { stem: "review", maxContentWidth: 0, imageData: () => undefined }).html
    // The stylesheet of the preview names the outline and the highlight: the content must hold neither.
    .replace(/<style[\s\S]*?<\/style>/gu, "").replace(/drawing-\d+/gu, "drawing");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S5
test("CR 733 C14: no copy and no HTML export holds the outline of a pick or the highlight of a thread",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    const { document: text, id } = commented(CASES[0]!.source, "arrow", ": Hello");
    const page = await preview(t, text, {});
    if (!page) return;
    const shown = page.mainFrame();
    const before = { copy: await copied(shown), file: await exported(page) };
    await answer(page, "previewComments", { threads: await postedDocumentThreads(text) });
    await shown.waitForSelector(highlight(id), { timeout: TIMEOUT_MS });
    await click(page, shown, (await drawn(shown, 0, head("Carol"))).middle);
    assert.equal(await count(shown, PICKED), 2, "both drawings of the participant are outlined");
    const after = { copy: await copied(shown), file: await exported(page) };
    for (const taken of [after.copy, after.file]) assert.doesNotMatch(taken, /data-okf-comment-(?:element|pick)/u);
    assert.equal(after.copy, before.copy);
    assert.equal(after.file, before.file);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 763 C15: a participant that a later page first writes takes a comment, highlighted again after an edit elsewhere",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    const source = uml("participant A", "A -> B : one", "newpage", "participant \"Depot\" as C", "C -> A : two");
    let thread = "";
    let target: ReturnType<typeof diagramTargetOf> | undefined;
    await inHost(t, lines("# Review", "", fenced(source), "", "After.", ""), {}, 1, async (page, shown) => {
      const part = await drawn(shown, 0, head("C"));
      await hover(page, shown, part.middle);
      assert.equal(await shown.getAttribute(HOVER, "data-okf-comment-pick-outline"), "box");
      thread = await comment(page, shown, part, "button", "Depot", 1, new Set());
      await stands(shown, highlight(thread), await measure(shown, 0, head("C")), "the highlight of the new thread");
      assert.match(await changed(page, shown, 1), /<target kind="diagram" diagram="1" element="box" id="C"/u);
      target = diagramTargetOf(readDiagram(source, "plantuml")!.elements.find(({ id }) => id === "C")!, 1);
    });
    if (!target) return;
    // Lines added above the participant, on the first page and before it.
    const edited = uml("participant A", "participant B", "A -> B : one", "B -> A : back", "newpage", "participant \"Depot\" as C", "C -> A : two");
    const id = "t_7a6b5c4d";
    const block = serializeThreadBlock(id, false,
      [{ id: "c_4d5c6b7a", author: "Ada", createdAt: "2027-01-01T10:00:00.000Z", body: "Stored before" }], "\n", target);
    const document = lines("# Review", "", markerText(id, "start"), "", fenced(edited), "", markerText(id, "end"), "", block, "");
    await inHost(t, document, {}, 1, async (page, shown) => {
      await shown.waitForSelector(highlight(id), { timeout: TIMEOUT_MS });
      await stands(shown, highlight(id), await measure(shown, 0, head("C")), "the highlight after the edit");
      await click(page, shown, (await drawn(shown, 0, head("C"))).middle);
      await opens(shown, "Stored before");
    });
  });
