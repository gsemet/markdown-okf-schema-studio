/**
 * Commenting one element of a PlantUML diagram kept in a `.puml` file (CR 734), on the real session
 * and the real page in Chromium, through the web host and the built-in engine. Skipped, with a
 * message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import type { Frame, Page } from "playwright-core";

import { type DiagramTarget, diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { resolvePlantUmlInclude } from "../../src/core/render/plantUmlIncludes";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { appState, launchHost, openHostPage, startStudio } from "../host-web/hostPage";
import { openPreviewPage, takeSnapshot } from "./chartPage";
import { TIMEOUT_MS } from "./chromiumPage";
import {
  answer, BOX, changed, click, COMMENT, comment, count, type Drawn, highlight, HOVER, hover, inHost, opens, PICKED, POPOVER, settle,
  stands,
} from "./diagramPickPage";
import { arrow, CASES, drawn, frame, head, type Kind, label, measure, node, type Part, tail } from "./plantUmlDrawnPage";

const lines = (...all: string[]): string => all.join("\n");
const uml = (...all: string[]): string => lines("@startuml", ...all, "@enduml", "");
const shownAs = (file: string): string => `\`\`\`{uml} ${file}\n\`\`\``;
/** A document that shows each file under a heading of its own. */
const documentOf = (...files: string[]): string => lines("# Review", "",
  ...files.flatMap((file, index) => [`## Diagram ${index + 1}`, "", shownAs(file), ""]), "A closing paragraph.", "");
const NOTHING_OFFERED = `${HOVER}, ${PICKED}, ${COMMENT}`;
const badge = (id: string): string => `button[data-okf-comment-badge="${id}"]`;

/** The target of the element of the diagram `text` whose kind and source text are given, as it is stored. */
function targetOf(text: string, element: Kind, words: string, diagram = 1): DiagramTarget {
  const found = readDiagram(text, "plantuml")!.elements.find((one) => one.element === element && one.text === words);
  assert.ok(found, `${element} ${words}`);
  return diagramTargetOf(found, diagram);
}

/** The target `document` holds for the thread `id`. */
const writtenTarget = async (document: string, id: string): Promise<unknown> =>
  (await readThreadSource(document)).threads.find((thread) => thread.id === id)?.target;

/** Neither a hover nor a click on the part outlines an element or offers a comment on one. */
async function nothingAt(page: Page, shown: Frame, rank: number, part: Part, when: string): Promise<void> {
  const at = await drawn(shown, rank, part);
  await hover(page, shown, at.middle);
  assert.equal(await count(shown, HOVER), 0, `${when}: no outline`);
  await click(page, shown, at.middle);
  assert.equal(await count(shown, NOTHING_OFFERED), 0, `${when}: nothing offered`);
}

/** A click on the part picks an element, then the pick is left. */
async function picks(page: Page, shown: Frame, rank: number, part: Part, when: string): Promise<void> {
  await click(page, shown, (await drawn(shown, rank, part)).middle);
  assert.equal(await count(shown, COMMENT), 1, `${when}: picked`);
  await shown.press("body", "Escape");
  await settle(shown);
}

/** The text of the drawing of rank `rank` among the drawn pictures of the page. */
const drawingOf = (shown: Frame, rank: number): Promise<string> => shown.evaluate((at) => {
  const image = document.querySelectorAll<HTMLImageElement>(".myst-diagram img")[at]!;
  const svg = new DOMParser().parseFromString(decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1)), "image/svg+xml");
  return svg.documentElement.textContent ?? "";
}, rank);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
test("CR 734 C5: in a .puml file, a box, an arrow and a group of each type are outlined, commented and highlighted",
  { timeout: 24 * TIMEOUT_MS }, async (t) => {
    const names = CASES.map((_one, index) => `diagrams/d${index + 1}.puml`);
    const files = Object.fromEntries(CASES.map((one, index) => [names[index]!, `${one.source}\n`]));
    await inHost(t, documentOf(...names), files, CASES.length, async (page, shown) => {
      const ids = new Set<string>();
      let changes = 0;
      for (const [rank, cases] of CASES.entries()) {
        for (const kind of ["box", "arrow", "subgraph"] as const satisfies readonly Kind[]) {
          const [first, quote] = cases[kind];
          const part = typeof first === "string" ? arrow(first) : first;
          const when = `file ${rank + 1} ${kind}`;
          const element = await drawn(shown, rank, part);
          await hover(page, shown, element.middle);
          assert.equal(await shown.getAttribute(HOVER, "data-okf-comment-pick-outline"), kind, when);
          await stands(shown, HOVER, await measure(shown, rank, part), `${when} outline`);
          const target = await drawn(shown, rank, typeof first === "string" ? label(first) : part);
          const id = await comment(page, shown, target, kind === "arrow" ? "shortcut" : "button", quote, changes += 1, ids);
          assert.deepEqual(await writtenTarget(await changed(page, shown, changes), id), targetOf(files[names[rank]!]!, kind, quote), when);
          await drawn(shown, rank, part);
          await stands(shown, highlight(id), await measure(shown, rank, part), `${when} highlight`);
          await click(page, shown, (await drawn(shown, rank, part)).middle);
          await opens(shown, `On ${quote}`);
        }
      }
      assert.deepEqual((await appState(page)).opens, [], "no click on an element opened a file");
    });
  });

/** Of each file: its text, and the boxes and arrows picked in it with the source each is stored with. */
type Picked = readonly [part: Part, element: Kind, words: string];
const BODY = ["participant Alice", "participant Bob", "Alice -> Bob : Hello"];
const BOTH: readonly Picked[] = [[head("Bob"), "box", "Bob"], [arrow("Hello"), "arrow", ": Hello"]];
const SHAPED: ReadonlyArray<readonly [name: string, text: string, picked: readonly Picked[]]> = [
  ["blank.puml", `\n\n\n${uml(...BODY)}`, BOTH],
  ["above.puml", lines("' a comment", "/' a block", "comment '/", "skinparam monochrome true", "Some free text",
    "!define Bob Nobody", "participant Ghost", uml(...BODY)), BOTH],
  ["bom.puml", `﻿${uml(...BODY)}`, BOTH],
  ["crlf.puml", uml(...BODY).replace(/\n/gu, "\r\n"), BOTH],
  ["bare.puml", lines(...BODY, ""), BOTH],
  ["two.puml", `${uml("class First", "class Same", "First --> Same : one")}${uml("class Second", "class Same")}`,
    [[node("First"), "box", "First"], [node("Same"), "box", "Same"]]],
  ["page.puml", uml("A -> B : one", "newpage", "B -> C : two"), [[head("B"), "box", "B"], [arrow("one"), "arrow", ": one"]]],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 734 C6: lines above @startuml, a byte order mark, CRLF, no @startuml and several blocks keep the places of the file",
  { timeout: 24 * TIMEOUT_MS }, async (t) => {
    const files = Object.fromEntries(SHAPED.map(([name, text]) => [name, text]));
    await inHost(t, documentOf(...SHAPED.map(([name]) => name)), files, SHAPED.length, async (page, shown) => {
      const ids = new Set<string>();
      let changes = 0;
      for (const [rank, [name, text, picked]] of SHAPED.entries()) {
        for (const [part, element, words] of picked) {
          const when = `${name} ${words}`;
          const at = await drawn(shown, rank, part);
          await hover(page, shown, at.middle);
          await stands(shown, HOVER, await measure(shown, rank, part), `${when} outline`);
          const id = await comment(page, shown, at, "button", words, changes += 1, ids);
          const read = targetOf(text.replace(/^﻿/u, "").replace(/\r\n/gu, "\n"), element, words);
          const document = await changed(page, shown, changes);
          assert.deepEqual(await writtenTarget(document, id), read, when);
          assert.ok(!document.includes("\r"), `${when}: no CR`);
          await drawn(shown, rank, part);
          await stands(shown, highlight(id), await measure(shown, rank, part), `${when} highlight`);
        }
      }
    });
  });

/** `shown.puml` names its classes; the included one declares `Foo` on the given line. */
const declaresFoo = (line: number): string => lines(...Array.from({ length: line - 2 }, () => "' shapes"), "class Real", "class Foo", "");
/** Of each file of `diagrams/`: what it says, what its include says, and whether `Foo` is picked. */
const INCLUDING: ReadonlyArray<readonly [name: string, text: string, included: string, foo: boolean]> = [
  ["named-after", uml("!include named-after.inc.puml", "Foo --> Bar"), declaresFoo(3), false],
  ["declared-before", uml("class Foo", "!include declared-before.inc.puml", "Foo --> Bar"), declaresFoo(3), true],
  ["declared-same-line", uml("class Foo", "!include declared-same-line.inc.puml", "Foo --> Bar"), declaresFoo(2), false],
  ["named-before", uml("Foo --> Bar", "!include named-before.inc.puml"), declaresFoo(3), true],
  ["named-same-line", uml("Foo --> Bar", "!include named-same-line.inc.puml"), declaresFoo(2), false],
  ["declared-after", uml("!include declared-after.inc.puml", "class Foo", "Foo --> Bar"), declaresFoo(3), false],
  ["declared-after-lower", uml("!include declared-after-lower.inc.puml", "class Foo", "Foo --> Bar"), declaresFoo(5), false],
  // `class Baz` says which type of diagram it is: what the macro brings is not read.
  ["own-macro", uml("!define MK class Foo", "class Baz", "MK", "Foo --> Bar"), "class Real\n", false],
  ["included-macro", uml("!include included-macro.inc.puml", "class Baz", "MK", "Foo --> Bar"), "class Real\n!define MK class Foo\n", false],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 734 C7: the include next to the .puml file is read, and what it or a macro may have made is not picked",
  { timeout: 24 * TIMEOUT_MS }, async (t) => {
    const names = INCLUDING.map(([name]) => `diagrams/${name}.puml`);
    const files = Object.fromEntries(INCLUDING.flatMap(([name, text, included]) => [
      [`diagrams/${name}.puml`, text], [`diagrams/${name}.inc.puml`, included],
      // A file of the same name next to the document is not the one the diagram reads.
      [`${name}.inc.puml`, "class Decoy\n"],
    ]));
    await inHost(t, documentOf(...names), files, INCLUDING.length, async (page, shown) => {
      for (const [rank, [name, text, , foo]] of INCLUDING.entries()) {
        const words = await drawingOf(shown, rank);
        assert.ok(!words.includes("Decoy") && (name === "own-macro" || words.includes("Real")), `${name}: ${words}`);
        if (foo) await picks(page, shown, rank, node("Foo"), `${name} Foo`);
        else await nothingAt(page, shown, rank, node("Foo"), `${name} Foo`);
        await picks(page, shown, rank, node("Bar"), `${name} Bar`);
        if (text.includes("Foo --> Bar")) await picks(page, shown, rank, { selector: "g.link", margin: 6 }, `${name} the arrow`);
      }
    });
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 734 C8: two files of one text on one page each follow the include of their own folder",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    const same = uml("!include inc.puml", "Foo --> Bar");
    const files = { "x/same.puml": same, "x/inc.puml": declaresFoo(3), "y/same.puml": same, "y/inc.puml": "class Real\nclass Other\n" };
    await inHost(t, documentOf("x/same.puml", "y/same.puml"), files, 2, async (page, shown) => {
      await nothingAt(page, shown, 0, node("Foo"), "x Foo");
      await picks(page, shown, 1, node("Foo"), "y Foo");
      await picks(page, shown, 0, node("Bar"), "x Bar");
    });
  });

/** Keeps in the Studio's frame what a host message must carry for the page to take it. */
const identify = (page: Page): Promise<unknown> => page.addInitScript(() => {
  if (window.parent === window) return;
  window.addEventListener("message", (event) => {
    const data = event.data as { documentId?: unknown; revision?: number; requestId?: unknown } | null;
    if (typeof data?.documentId === "string" && typeof data.requestId === "number") {
      (window as unknown as { __identity: object }).__identity = { documentId: data.documentId, revision: data.revision, requestId: data.requestId };
    }
  });
});

/** A message of the host, posted to the page as the web panel posts them. */
async function hostSays(page: Page, shown: Frame, message: Record<string, unknown>): Promise<void> {
  const identity = await shown.evaluate(() => (window as unknown as { __identity?: object }).__identity);
  assert.ok(identity, "the Studio told the page which document it shows");
  await page.evaluate((said) => document.querySelector<HTMLIFrameElement>("#studio iframe")!.contentWindow!.postMessage(said, "*"),
    { ...message, ...identity });
  await settle(shown);
}

/** The Studio of the web host on `text`, its page listened to, its `diagrams` pictures drawn. */
async function studio(t: TestContext, text: string, files: Record<string, string>, diagrams: number,
  run: (page: Page, shown: Frame) => Promise<void>, beforeLoad: (page: Page) => Promise<unknown> = identify): Promise<void> {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { page } = await openHostPage(browser, [], async (opened) => { await beforeLoad(opened); });
    const shown = await startStudio(page, { text, mode: "readwrite", files: { "doc.md": text, ...files } });
    await shown.waitForFunction((wanted) => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
      .filter((image) => image.complete && image.naturalWidth > 0).length === wanted, diagrams, { timeout: 4 * TIMEOUT_MS });
    await shown.waitForTimeout(1000);
    await run(page, shown);
  } finally {
    await browser.close();
  }
}

/** Changes a file of the application, asks the Studio to refresh and waits for the drawing to hold `words`. */
async function rewrite(page: Page, shown: Frame, file: string, text: string, words: string): Promise<void> {
  await page.evaluate(([name, next]) => {
    const app = (window as unknown as { __app: { files: Record<string, string>; studio: { refresh(): void } } }).__app;
    app.files[name!] = next!;
    app.studio.refresh();
  }, [file, text]);
  await shown.waitForFunction((wanted) => {
    const image = document.querySelector<HTMLImageElement>(".myst-diagram img");
    return image?.complete === true && decodeURIComponent(image.src).includes(wanted);
  }, words, { timeout: 4 * TIMEOUT_MS });
  await settle(shown);
}

/** `text` with a stored thread `id` on `target`, on the block that shows the file. */
function stored(block: string, id: string, target: DiagramTarget): string {
  const thread = serializeThreadBlock(id, false,
    [{ id: `c${id.slice(1)}`, author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: `About ${id}` }], "\n", target);
  return lines("# Review", "", markerText(id, "start"), "", block, "", markerText(id, "end"), "", thread, "", "A closing paragraph.", "");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S1
test("CR 734 C9: an included file that changes takes the highlight of Foo away and gives it back, and nothing is written",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const source = uml("class Foo", "!include inc.puml", "Foo --> Bar");
    const [first, second] = ["class First\n", "' shapes\nclass Foo\nclass Second\n"];
    const id = "t_00000091";
    const document = stored(shownAs("flow.puml"), id, targetOf(source, "box", "Foo"));
    await studio(t, document, { "flow.puml": source, "inc.puml": first }, 1, async (page, shown) => {
      await shown.waitForSelector(highlight(id), { timeout: TIMEOUT_MS });
      assert.equal(await count(shown, badge(id)), 0);
      await rewrite(page, shown, "inc.puml", second, "Second");
      await shown.waitForSelector(badge(id), { timeout: TIMEOUT_MS });
      assert.equal(await count(shown, highlight(id)), 0, "no highlight once the include may have made Foo");
      await rewrite(page, shown, "inc.puml", first, "First");
      await shown.waitForSelector(highlight(id), { timeout: TIMEOUT_MS });
      assert.equal(await count(shown, badge(id)), 0);
      assert.deepEqual((await appState(page)).changes, [], "the document is not written");
      assert.equal(await page.evaluate(() => (window as unknown as { __app: { files: Record<string, string> } }).__app.files["flow.puml"]),
        source);
    });
  });

const FLOW = uml("participant Alice", "participant Bob", "participant Carol", "Alice -> Bob : Hello", "alt yes",
  "Bob -> Carol : Again", "end", "note over Carol : a note");
const STATES = uml("[*] --> Idle", "Idle --> Busy : go");
const NOTE: Part = { selector: "text", text: "a note" };
const ALT: Part = { selector: "text", text: "alt" };
const START: Part = { selector: "g.start_entity" };

/** `flow.puml` and `states.puml` in the document, with a thread on the participant Bob of the first. */
const filed = (): string => stored(shownAs("flow.puml"), "t_00000010", targetOf(FLOW, "box", "Bob"))
  .replace("A closing paragraph.", `${shownAs("states.puml")}\n\nA closing paragraph.`);

/** The clicks on the drawings of `filed()`, and how many times each one opened a file. */
function fileClicks(page: Page, shown: Frame) {
  const opened = async (): Promise<number> => (await appState(page)).opens.length;
  const press = async (point: Drawn["middle"], key?: "Control" | "Meta"): Promise<number> => {
    const before = await opened();
    if (key) await page.keyboard.down(key);
    await click(page, shown, point);
    if (key) await page.keyboard.up(key);
    await shown.waitForTimeout(200);
    return await opened() - before;
  };
  const at = async (part: Part, rank = 0): Promise<Drawn["middle"]> => (await drawn(shown, rank, part)).middle;
  /** A point of the first drawing beside every element. */
  const beside = async (): Promise<Drawn["middle"]> => {
    await at(head("Alice"));
    return shown.evaluate(() => {
      const box = document.querySelector(".myst-diagram img")!.getBoundingClientRect();
      return { x: box.left + 2, y: box.top + 2 };
    });
  };
  const closed = async (): Promise<void> => {
    await shown.press("body", "Escape");
    await settle(shown);
  };
  const popover = async (when: string): Promise<void> => {
    await shown.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
    assert.ok((await shown.innerText(POPOVER)).includes("About t_00000010"), `${when}: the thread on Bob opens`);
    await closed();
  };
  const free = (): Promise<Drawn["middle"]> => at(head("Alice"));
  const held = (): Promise<Drawn["middle"]> => at(head("Bob"));
  return { press, at, free, held, beside, closed, popover };
}

async function filedStudio(t: TestContext, run: (page: Page, shown: Frame) => Promise<void>): Promise<void> {
  await studio(t, filed(), { "flow.puml": FLOW, "states.puml": STATES }, 2, async (page, shown) => {
    await shown.waitForSelector(highlight("t_00000010"), { timeout: TIMEOUT_MS });
    await settle(shown);
    await run(page, shown);
  });
}

const toggle = async (shown: Frame, attribute: string): Promise<void> => {
  await shown.dispatchEvent(`[${attribute}]`, "click");
  await settle(shown);
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-036#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-036#S3
test("CR 734 C10: on a .puml file a click picks or opens a thread and keeps the file closed, Ctrl or Cmd click opens it",
  { timeout: 16 * TIMEOUT_MS }, async (t) => filedStudio(t, async (page, shown) => {
    const { press, at, free, held, beside, closed, popover } = fileClicks(page, shown);
    assert.equal(await press(await free()), 0, "a pick keeps the file closed");
    assert.equal(await count(shown, COMMENT), 1);
    await closed();
    assert.equal(await press(await held()), 0, "an element with a thread");
    await popover("plain click");
    assert.equal(await press(await beside()), 1, "beside every element the file opens");
    for (const [rank, part, what] of [[0, NOTE, "a note"], [0, ALT, "an alt frame"], [1, START, "[*]"]] as const) {
      assert.equal(await press(await at(part, rank)), 1, `${what}: the file opens`);
      assert.equal(await count(shown, COMMENT), 0, what);
    }

    for (const key of ["Control", "Meta"] as const) {
      for (const [name, point] of [["no thread", free], ["highlight", held], ["beside", beside]] as const) {
        assert.equal(await press(await point(), key), 1, `${key} click, ${name}: the file opens`);
        assert.equal(await count(shown, `${POPOVER}, ${COMMENT}`), 0, `${key} click, ${name}: nothing else`);
      }
    }

    await hostSays(page, shown, { type: "previewShowComments", showComments: false });
    await shown.waitForTimeout(300);
    for (const [name, point] of [["no thread", free], ["with a thread", held], ["beside", beside]] as const) {
      assert.equal(await press(await point()), 1, `comments off, ${name}: the file opens`);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-036#S3
test("CR 734 C10: where no comment is offered on a .puml file, a highlight opens its thread and the rest opens the file",
  { timeout: 16 * TIMEOUT_MS }, async (t) => filedStudio(t, async (page, shown) => {
    const { press, free, held, beside, popover } = fileClicks(page, shown);
    const offersNone = async (when: string): Promise<void> => {
      assert.equal(await press(await free()), 1, `${when}: an element without a thread opens the file`);
      assert.equal(await count(shown, COMMENT), 0, when);
      assert.equal(await press(await beside()), 1, `${when}: beside every element`);
      assert.equal(await press(await held()), 0, `${when}: a highlight keeps the file closed`);
      await popover(when);
    };
    const editToggle = async (mode: "on" | "off"): Promise<void> => {
      await toggle(shown, "data-sphinx-preview-edit-toggle");
      await shown.waitForSelector(`[data-sphinx-preview-edit-toggle][data-edit-mode='${mode}']`, { timeout: TIMEOUT_MS });
    };
    const paragraph = shown.locator("p", { hasText: "A closing paragraph." });

    await paragraph.selectText();
    await shown.press("body", "Control+Alt+m");
    await shown.waitForSelector(BOX, { timeout: TIMEOUT_MS });
    await shown.fill(`${BOX} textarea`, "Not saved yet");
    await offersNone("a comment box open");
    await shown.locator(BOX).getByRole("button", { name: "Discard" }).click();
    await shown.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });

    await setMode(page, shown, "readonly");
    await shown.waitForSelector(highlight("t_00000010"), { timeout: TIMEOUT_MS });
    await offersNone("a preview that cannot write");
    await setMode(page, shown, "readwrite");

    await editToggle("on");
    assert.equal(await press(await free(), "Control"), 1, "edit mode: Ctrl click on the drawing opens the file");
    assert.equal(await press(await held(), "Meta"), 1, "edit mode: Cmd click on a highlight opens the file");
    assert.equal(await press(await held()), 0, "edit mode: a highlight opens its thread");
    await popover("edit mode");
    assert.equal(await press(await free()), 0, "edit mode: a plain click keeps the file closed");
    await shown.waitForSelector("[data-sphinx-preview-block-editor]", { timeout: TIMEOUT_MS });
  }));

const setMode = async (page: Page, shown: Frame, mode: "readonly" | "readwrite"): Promise<void> => {
  await page.evaluate((wanted) => (window as unknown as { __app: { studio: { setMode(mode: string): Promise<void> } } })
    .__app.studio.setMode(wanted), mode);
  await settle(shown);
};

/** What the frame's page posts never reaches the Studio, for the types set with `silent`. */
const holdMessages = (page: Page): Promise<unknown> => page.addInitScript(() => {
  if (window.parent !== window) return;
  const held = window as unknown as { __silent: string[] };
  held.__silent = [];
  window.addEventListener("message", (event) => {
    const said = (event.data as { payload?: { type?: string } } | null)?.payload;
    if (said?.type !== undefined && held.__silent.includes(said.type)) event.stopImmediatePropagation();
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-036#S3
test("CR 734 C10: while a save is in flight a click on a .puml file opens the file, and a highlight its thread",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    await studio(t, filed(), { "flow.puml": FLOW, "states.puml": STATES }, 2, async (page, shown) => {
      await shown.waitForSelector(highlight("t_00000010"), { timeout: TIMEOUT_MS });
      const { press, free, held, beside, popover } = fileClicks(page, shown);
      const editor = "[data-sphinx-preview-block-editor]";
      await toggle(shown, "data-sphinx-preview-edit-toggle");
      await shown.locator("p", { hasText: "A closing paragraph." }).click();
      await shown.waitForSelector(editor, { timeout: TIMEOUT_MS });
      await page.evaluate(() => { (window as unknown as { __silent: string[] }).__silent = ["previewEditSave"]; });
      await shown.fill(`${editor} textarea`, "A closing paragraph, changed.");
      await toggle(shown, "data-sphinx-preview-edit-toggle");

      assert.equal(await press(await free()), 1, "an element without a thread opens the file");
      assert.equal(await count(shown, COMMENT), 0);
      assert.equal(await press(await beside()), 1, "beside every element");
      assert.equal(await press(await held()), 0, "a highlight keeps the file closed");
      await popover("a save in flight");
      assert.deepEqual((await appState(page)).changes, [], "the save never reached the Studio");
    }, holdMessages);
  });

/** The preview opened on its own, its PlantUML diagrams drawn. */
async function preview(t: TestContext, text: string, files: Record<string, string>,
  beforeLoad?: (page: Page) => Promise<void>): Promise<Page | undefined> {
  const opened = await openPreviewPage(text, files, "light", undefined, "plantuml",
    { pageRuntime: true, comments: true, ...(beforeLoad ? { beforeLoad } : {}) });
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

/** Points over what stands under the heading of rank `rank`, brought into the window. */
async function pointsUnder(shown: Frame, rank: number): Promise<Array<{ x: number; y: number }>> {
  await shown.evaluate((at) => document.querySelectorAll("h2")[at]!.nextElementSibling!.scrollIntoView({ block: "center" }), rank);
  await settle(shown);
  return shown.evaluate((at) => {
    const block = document.querySelectorAll("h2")[at]!.nextElementSibling!;
    const box = (block.querySelector("img, canvas, p") ?? block).getBoundingClientRect();
    const steps = [0.08, 0.3, 0.5, 0.7, 0.92];
    return steps.flatMap((across) => steps.map((down) => ({ x: box.left + box.width * across, y: box.top + box.height * down })))
      .filter(({ x, y }) => x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight);
  }, rank);
}

async function offersNothingUnder(page: Page, shown: Frame, rank: number, when: string): Promise<void> {
  const points = await pointsUnder(shown, rank);
  assert.ok(points.length >= 5, `${when}: ${points.length} points`);
  for (const point of points) {
    await hover(page, shown, point);
    assert.equal(await count(shown, HOVER), 0, `${when}: no outline`);
    await click(page, shown, point);
    assert.equal(await count(shown, NOTHING_OFFERED), 0, `${when}: nothing offered`);
  }
}

const DRAWIO = '<mxfile><diagram id="a" name="P"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
  + '<mxCell id="2" value="Box" vertex="1" parent="1"><mxGeometry x="10" y="10" width="160" height="80" as="geometry"/></mxCell>'
  + "</root></mxGraphModel></diagram></mxfile>";
const EXCALIDRAW = JSON.stringify({
  type: "excalidraw", version: 2, appState: {}, files: {},
  elements: [{ id: "r", type: "rectangle", x: 0, y: 0, width: 200, height: 100, angle: 0, strokeColor: "#000000", version: 1,
    backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100, seed: 1 }],
});
const CHART = JSON.stringify({ mark: "bar", data: { values: [{ a: "x", b: 3 }] }, encoding: { x: { field: "a" }, y: { field: "b", type: "quantitative" } } });
/** `total` messages, two to a row: the built-in engine draws no picture taller than 8192 pixels. */
const messages = (total: number): string => uml("!pragma teoz true",
  ...Array.from({ length: total }, (_one, index) => (index % 2 === 0 ? "A -> B : m" : "& C -> D : m")));

/** What offers no element, each under a heading of its own: what it is, and the block of the document. */
const NEVER: ReadonlyArray<readonly [what: string, block: string]> = [
  ["an object diagram", shownAs("object.puml")],
  ["a mind map", shownAs("mind.puml")],
  ["501 arrows", shownAs("over.puml")],
  ["an error picture", shownAs("broken.puml")],
  ["a refused file", shownAs("missing.puml")],
  ["a .puml file named by an included document", "```{include} part.md\n```"],
  ["a draw.io file", "![One](one.drawio)"],
  ["an Excalidraw file", "![One](one.excalidraw)"],
  ["a chart file", "![One](one.vl.json)"],
];
const NEVER_FILES = {
  "object.puml": uml("object Left", "object Right", "Left --> Right : has"),
  "mind.puml": lines("@startmindmap", "* Root", "** Leaf", "@endmindmap", ""),
  "over.puml": messages(501),
  "broken.puml": uml("class Broken", "this is no statement ???"),
  "part.md": `${shownAs("carried.puml")}\n`,
  "carried.puml": uml("class Carried"),
  "one.drawio": DRAWIO,
  "one.excalidraw": EXCALIDRAW,
  "one.vl.json": CHART,
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR 734 C12: what of a .puml file or another file is not offered shows no outline and no button, 500 arrows offer",
  { timeout: 24 * TIMEOUT_MS }, async (t) => {
    const browser = await launchHost(t);
    if (!browser) return;
    try {
      const { page } = await openHostPage(browser);
      const text = lines("# Review", "", ...[...NEVER, ["500 arrows", shownAs("limit.puml")] as const]
        .flatMap(([what, block]) => [`## ${what}`, "", block, ""]), "A closing paragraph.", "");
      const shown = await startStudio(page, {
        text, mode: "readwrite", files: { "doc.md": text, "limit.puml": messages(500), ...NEVER_FILES },
      });
      await shown.waitForFunction(() => Array.from(document.querySelectorAll(".myst-plantuml-diagram"))
        .every((diagram) => diagram.hasAttribute("data-render-state")), undefined, { timeout: 8 * TIMEOUT_MS });
      await shown.waitForTimeout(3000);
      for (const [rank, [what]] of NEVER.entries()) await offersNothingUnder(page, shown, rank, what);
      const limit = await shown.evaluate(() => {
        const block = Array.from(document.querySelectorAll("h2")).at(-1)!.nextElementSibling!;
        return Array.from(document.querySelectorAll(".myst-diagram img")).indexOf(block.querySelector("img")!);
      });
      assert.ok(limit >= 0, "the 500 arrows are drawn");
      await picks(page, shown, limit, head("A"), "500 arrows");
      assert.deepEqual((await appState(page)).changes, []);
    } finally {
      await browser.close();
    }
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
const exported = async (shown: Frame): Promise<string> =>
  buildHtmlExport(await takeSnapshot(shown as unknown as Page), { stem: "review", maxContentWidth: 0, imageData: () => undefined }).html
    // The stylesheet of the preview names the outline and the highlight: the content must hold neither.
    .replace(/<style[\s\S]*?<\/style>/gu, "");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S5
test("CR 734 C12: no copy and no HTML export holds the outline of a pick or the highlight of a thread on a .puml file",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    const id = "t_00000012";
    const text = stored(shownAs("flow.puml"), id, targetOf(FLOW, "arrow", ": Hello"));
    await inHost(t, text, { "flow.puml": FLOW }, 1, async (page, shown) => {
      await shown.waitForSelector(highlight(id), { timeout: TIMEOUT_MS });
      await click(page, shown, (await drawn(shown, 0, tail("Carol"))).middle);
      assert.equal(await count(shown, PICKED), 2, "both drawings of the participant are outlined");
      for (const taken of [await copied(shown), await exported(shown)]) {
        assert.doesNotMatch(taken, /data-okf-comment-(?:element|pick)/u);
      }
    });
  });

/**
 * The page answers each include with what the host answers in Restricted Mode: the file, read next
 * to the document of the workspace that the `.puml` file stands in.
 */
async function restrictedIncludes(page: Page): Promise<void> {
  const files = createNodeFileSystem();
  await page.exposeFunction("__include", async (request: { path: string; from: string | null }) => {
    const workspace = request.from === null ? os.tmpdir() : path.dirname(request.from);
    return resolvePlantUmlInclude(files, request, { documentPath: path.join(workspace, "chart.md"), workspaceRoot: workspace, trusted: false });
  });
  await page.addInitScript(() => {
    document.addEventListener("studio:plantuml-file-request", (event) => {
      const { detail } = event as CustomEvent<{ accepted: boolean; request: object; respond(answer: unknown): void }>;
      detail.accepted = true;
      void (window as unknown as { __include(request: object): Promise<unknown> }).__include(detail.request)
        .then((answered) => detail.respond(answered));
    });
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR 734 C11: in Restricted Mode a .puml file of the folder offers its elements, one that includes a file outside none",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "puml-outside-")));
    t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
    fs.writeFileSync(path.join(outside, "far.puml"), "class Far\n");
    const far = path.join(outside, "far.puml").replace(/\\/gu, "/");
    const page = await preview(t, documentOf("inside.puml", "outside.puml"), {
      "inside.puml": uml("!include near.puml", "class Foo", "Foo --> Bar"), "near.puml": "class Near\n",
      "outside.puml": uml(`!include ${far}`, "class Foo", "Foo --> Bar"),
    }, restrictedIncludes);
    if (!page) return;
    const shown = page.mainFrame();
    assert.deepEqual(await shown.evaluate(() => Array.from(document.querySelectorAll(".myst-plantuml-diagram"),
      (diagram) => diagram.getAttribute("data-render-state"))), ["rendered", "error"]);
    assert.ok((await drawingOf(shown, 0)).includes("Near"), "the include of the folder is read");
    await picks(page, shown, 0, node("Bar"), "inside");
    await offersNothingUnder(page, shown, 1, "outside");
  });

const MERMAID = "```mermaid\nflowchart LR\n  M --> N\n```";
const DIRECTIVE = "```{mermaid} flow.mmd\n```";
const WRITTEN = `\`\`\`plantuml\n${uml("participant Carol", "participant Dan", "Carol -> Dan : Ship it").trimEnd()}\n\`\`\``;
const SEQUENCE = uml("participant Alice", "participant Bob", "Alice -> Bob : Hello");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
test("CR 734 C4: the page counts .puml and .mmd files and written diagrams in one rank, a refused and a repeated file included",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const blocks = [DIRECTIVE, shownAs("gone.puml"), shownAs("flow.puml"), MERMAID, WRITTEN, "![Flow](flow.puml)"];
    const text = lines("# Review", "", "::::{note}", blocks.join("\n\n"), "::::", "", "After.", "");
    // Of each diagram drawn: its rank among the blocks, the drawn box and its id.
    const boxes: ReadonlyArray<[rank: number, part: Part, id: string]> = [
      [1, { selector: "g.node", text: "X" }, "X"], [3, head("Alice"), "Alice"], [4, { selector: "g.node", text: "M" }, "M"],
      [5, head("Carol"), "Carol"], [6, head("Bob"), "Bob"],
    ];
    await inHost(t, text, { "flow.mmd": "flowchart TB\n  X --> Y\n", "flow.puml": SEQUENCE }, boxes.length, async (page, shown) => {
      const ids = new Set<string>();
      const made: string[] = [];
      for (const [index, [rank, part, id]] of boxes.entries()) {
        made.push(await comment(page, shown, await drawn(shown, index, part), "button", id, index + 1, ids));
        const document = await changed(page, shown, index + 1);
        assert.ok(document.includes(`<target kind="diagram" diagram="${rank}" element="box" id="${id}"`), `rank ${rank} of ${id}`);
      }
      for (const [index, [rank, part]] of boxes.entries()) {
        await drawn(shown, index, part);
        await stands(shown, highlight(made[index]!), await measure(shown, index, part), `the highlight in diagram ${rank}`);
      }
    });
  });
