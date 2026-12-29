/**
 * A PlantUML JAR or `plantuml` command of the user's own (CR 733 C13, C25). No real one is run: a
 * test program in its place returns a drawing of the built-in engine, with or without what it says of
 * its elements, through the host's renderer onto the real preview page in Chromium. Skipped, with a
 * message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { type DiagramTarget, diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { type CommentSelection, markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { renderPlantUmlDiagrams } from "../../src/core/render/plantUmlRenderer";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { exited, fakeRunner, hostOf } from "../core/render/plantUmlFakes";
import { openPreviewPage } from "./chartPage";
import { TIMEOUT_MS } from "./chromiumPage";
import { answer, answerIncludes, BOX, click, COMMENT, count, type Drawn, highlight, PICKED, type Posted, posted, settle, stands } from "./diagramPickPage";
import { arrow, drawn, frame, measure, node, type Part } from "./plantUmlDrawnPage";

const lines = (...all: string[]): string => all.join("\n");
const uml = (...all: string[]): string => lines("@startuml", ...all, "@enduml");
const fenced = (source: string): string => `\`\`\`plantuml\n${source}\n\`\`\``;

const PARTS = uml("package Front {", "  [Web]", "}", "[Web] --> [Api] : calls");
/** "A wrong match is easy": the included file makes `Foo` on the line number of its first mention here. */
const WRONG = uml("!include inc.puml", "Foo --> Bar");
const INCLUDED = lines("' shapes", "", "class Foo", "");
const INCLUDED_LOWER = lines("' shapes", "", "", "class Foo", "");
const DOCUMENT = lines("# Review", "", "Before the charts.", "", fenced(PARTS), "", fenced(WRONG), "", "After the charts.", "");

/** The drawings the built-in engine makes of the document's two diagrams. */
async function builtinDrawings(t: TestContext, included: string): Promise<string[] | undefined> {
  const opened = await openPreviewPage(DOCUMENT, { "inc.puml": included }, "light", undefined, "plantuml",
    { beforeLoad: answerIncludes({ "inc.puml": included }) });
  if (!opened) {
    assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start");
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
  try {
    await opened.page.waitForFunction(() => document.querySelectorAll(".myst-diagram img").length === 2, undefined, { timeout: 4 * TIMEOUT_MS });
    return await opened.page.evaluate(() => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"),
      (image) => decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1))));
  } finally {
    await opened.close();
  }
}

/** The preview of the document whose diagrams a program of the host drew: the JAR, or the `plantuml` command. */
async function openDrawnByHost(t: TestContext, program: "jar" | "command", svgs: readonly string[], included: string,
  text = DOCUMENT): Promise<Page> {
  const opened = await openPreviewPage(text, { "inc.puml": included }, "light", undefined, "plantuml", {
    pageRuntime: true,
    comments: true,
    hostDrawings: async (html, workspaceRoot) => {
      const jarPath = program === "jar" ? path.join(workspaceRoot, "plantuml.jar") : undefined;
      if (jarPath) fs.writeFileSync(jarPath, "fake JAR");
      const result = await renderPlantUmlDiagrams(html, {
        workspaceRoot, trusted: true, ...(jarPath ? { jarPath } : {}),
        ...hostOf(fakeRunner((call) => exited(svgs[call.options.input!.includes("Foo --> Bar") ? 1 : 0]!))),
      });
      assert.deepEqual(result.diagrams.map((one) => one.status), ["rendered", "rendered"]);
      return result.diagrams;
    },
  });
  assert.ok(opened);
  t.after(opened.close);
  await opened.page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
    .filter((image) => image.complete && image.naturalWidth > 0).length === 2, undefined, { timeout: TIMEOUT_MS });
  assert.equal(await opened.page.locator("[data-plantuml-engine]").count(), 0, "the page drew none of them");
  await settle(opened.page.mainFrame());
  return opened.page;
}

/** Saves the comment of the open box, answers as the host does, and returns what the page posted. */
async function save(page: Page): Promise<Posted> {
  const before = (await posted(page)).filter((message) => message.type === "previewCommentCreate").length;
  await page.waitForSelector(BOX, { timeout: TIMEOUT_MS });
  await page.fill(`${BOX} textarea`, "Who reviews here?");
  await page.press(`${BOX} textarea`, "Control+Enter");
  await page.waitForFunction((wanted) => (window as unknown as { __posted: Posted[] }).__posted
    .filter((message) => message.type === "previewCommentCreate").length > wanted, before, { timeout: TIMEOUT_MS });
  const messages = await posted(page);
  const created = messages.filter((message) => message.type === "previewCommentCreate").at(-1)!;
  await answer(page, "previewCommentResult", { kind: "create", ok: true, boxId: created.boxId });
  await page.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
  return created;
}

/** The target of the element of the diagram of rank `rank` (0 based) whose source text is `text`. */
function expected(rank: number, text: string): DiagramTarget {
  const found = readDiagram([PARTS, WRONG][rank]!, "plantuml")!.elements.find((one) => one.text === text);
  assert.ok(found, text);
  // The rank is that of the diagram in the passage a new comment wraps: its own fence.
  return diagramTargetOf(found, 1);
}

/** Of each element picked: the diagram, the drawn part and the source text its comment is stored with. */
const PICKS: ReadonlyArray<[rank: number, part: Part, text: string]> = [
  [0, node("Api"), "Api"], [0, arrow("calls"), ": calls"], [0, frame("Front"), "Front"],
  [1, node("Foo"), "Foo"], [1, node("Bar"), "Bar"], [1, { selector: "g.link", margin: 6 }, "-->"],
];

/** Picks the part and saves a comment on it; returns where it is drawn and what the page posted. */
async function commentOn(page: Page, rank: number, part: Part, when: string): Promise<{ at: Drawn; message: Posted }> {
  const shown = page.mainFrame();
  const at = await drawn(shown, rank, part);
  await click(page, shown, at.middle);
  assert.equal(await count(shown, COMMENT), 1, `${when}: picked`);
  await shown.click(COMMENT);
  return { at, message: await save(page) };
}

/** The document with the comment the page posted, as the host writes it: only markers and a thread are added. */
async function written(message: Posted, id: string): Promise<string> {
  const placed = await planNewThread(DOCUMENT, message.selection as CommentSelection, {
    id, resolved: false, ...(message.target ? { target: message.target as DiagramTarget } : {}),
    comments: [{ id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Who reviews here?" }],
  });
  assert.ok("edits" in placed, JSON.stringify(placed));
  return applyTextEdits(DOCUMENT, placed.edits);
}

/** Sends the threads of `text` to the page, as the host does. */
const postThreads = async (page: Page, text: string): Promise<void> =>
  answer(page, "previewComments", { threads: await postedDocumentThreads(text) });

/** `DOCUMENT` with a stored thread on `target`, a diagram of the document between its markers. */
function stored(target: DiagramTarget, source: string, id: string): string {
  const block = serializeThreadBlock(id, false,
    [{ id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Stored before" }], "\n", target);
  return DOCUMENT.replace(fenced(source), () => [markerText(id, "start"), "", fenced(source), "", markerText(id, "end"), "", block].join("\n"));
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
test("CR 733 C13, C25: on a drawing of a JAR or of a plantuml command, a box, an arrow and a group are picked on the right element",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const svgs = await builtinDrawings(t, INCLUDED);
    if (!svgs) return;
    for (const program of ["jar", "command"] as const) {
      const page = await openDrawnByHost(t, program, svgs, INCLUDED);
      let foo: Posted | undefined;
      for (const [rank, part, text] of PICKS) {
        const { message } = await commentOn(page, rank, part, `${program}: ${text}`);
        assert.deepEqual(message.target, expected(rank, text), `${program}: ${text}`);
        if (text === "Foo") foo = message;
      }
      // The included file is not sent to the page: its `Foo` is taken for the one of the diagram (accepted).
      const text = await written(foo!, "t_9c8d7e6f");
      assert.match(text, /element="box" id="Foo" start="3:1" end="3:3"/u);
      assert.ok(text.includes(fenced(WRONG)), "no byte of the diagram changes");
      const commented = await openDrawnByHost(t, program, svgs, INCLUDED, text);
      await postThreads(commented, text);
      await commented.waitForSelector(highlight("t_9c8d7e6f"), { timeout: TIMEOUT_MS });
      const shown = commented.mainFrame();
      await drawn(shown, 1, node("Foo"));
      await stands(shown, highlight("t_9c8d7e6f"), await measure(shown, 1, node("Foo")), `${program}: the highlight of Foo`);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 733 C25: with Foo on another line of the included file, the drawing of a JAR offers nothing for it",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const svgs = await builtinDrawings(t, INCLUDED_LOWER);
    if (!svgs) return;
    const page = await openDrawnByHost(t, "jar", svgs, INCLUDED_LOWER);
    const shown = page.mainFrame();
    await click(page, shown, (await drawn(shown, 1, node("Foo"))).middle);
    assert.equal(await count(shown, `${PICKED}, ${COMMENT}`), 0, "Foo");
    assert.deepEqual((await commentOn(page, 1, node("Bar"), "Bar")).message.target, expected(1, "Bar"));
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S3
test("CR 733 C13: a drawing with no element information offers no element and keeps the comment on the whole diagram",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const svgs = await builtinDrawings(t, INCLUDED);
    if (!svgs) return;
    const informed = await openDrawnByHost(t, "jar", svgs, INCLUDED);
    const points: Array<[number, Drawn]> = [];
    for (const [rank, part] of PICKS) points.push([rank, await drawn(informed.mainFrame(), rank, part)]);
    // The same drawings, without the marks that say what is an element.
    const unmarked = svgs.map((svg) => svg.replace(/ (?:class|data-[\w-]+)="[^"]*"/gu, ""));
    const page = await openDrawnByHost(t, "jar", unmarked, INCLUDED);
    const shown = page.mainFrame();
    for (const [index, [rank]] of points.entries()) {
      const at = await drawn(informed.mainFrame(), rank, PICKS[index]![1]);
      await shown.evaluate((top) => window.scrollTo(0, top), await informed.evaluate(() => window.scrollY));
      await settle(shown);
      await click(page, shown, at.middle);
      assert.equal(await count(shown, `[data-okf-comment-pick-outline], ${COMMENT}`), 0, `${PICKS[index]![2]}: nothing offered`);
    }

    const before = stored(expected(0, ": calls"), PARTS, "t_1a2b3c4d");
    const commented = await openDrawnByHost(t, "jar", unmarked, INCLUDED, before);
    await postThreads(commented, before);
    await commented.click("button[data-okf-comment-badge=\"t_1a2b3c4d\"]", { timeout: TIMEOUT_MS });
    assert.match(await commented.innerText("[data-okf-comment-popover]"), /Target not found/u);
    assert.equal(await count(commented.mainFrame(), "[data-okf-comment-element]"), 0, "nothing is highlighted");
    assert.equal((await posted(commented)).filter((message) => /^previewComment(?:Create|Retarget|Edit)/u.test(message.type)).length, 0,
      "nothing is written");

    await page.evaluate(() => {
      const [first, last] = ["Before the charts.", "After the charts."].map((words) =>
        Array.from(document.querySelectorAll("p")).find((paragraph) => paragraph.textContent === words)!);
      const range = document.createRange();
      range.setStart(first!.firstChild!, 0);
      range.setEnd(last!.firstChild!, "After".length);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    });
    await settle(shown);
    await page.click("button[data-okf-comment-create]");
    const whole = await save(page);
    assert.equal(whole.target, undefined, "the comment names no element");
    assert.match(await written(whole, "t_5e6f7a8b"), /<!-- COMMENT:t_5e6f7a8b:start -->[\s\S]*?```plantuml[\s\S]*?<!-- COMMENT:t_5e6f7a8b:end -->/u);
  });
