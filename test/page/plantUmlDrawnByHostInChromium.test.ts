/**
 * A PlantUML JAR or `plantuml` command of the user's own (CR 733 C13, C25; CR 734 C11 for `.puml`
 * files). No real one is run: a test program in its place returns a drawing of the built-in engine, with or without what it says of
 * its elements, through the host's renderer onto the real preview page in Chromium. Skipped, with a
 * message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { type DiagramTarget, diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { findFileElements } from "../../src/core/comments/diagramFileElements";
import { type CommentSelection, markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { createMystRenderContext } from "../../src/core/render/mystRenderContext";
import { renderPlantUmlDiagrams } from "../../src/core/render/plantUmlRenderer";
import type { MystRenderContext } from "../../src/core/render/mystTypes";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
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
/** A document with the two diagrams: what shows each, the files beside it and the source of each. */
interface Shape {
  readonly name: string;
  readonly document: string;
  readonly shown: readonly [string, string];
  readonly files: Readonly<Record<string, string>>;
  readonly sources: readonly [string, string];
}

function shapeOf(name: string, shown: readonly [string, string], files: Record<string, string>, sources: readonly [string, string]): Shape {
  return { name, shown, files, sources, document: lines("# Review", "", "Before the charts.", "", shown[0], "", shown[1], "", "After the charts.", "") };
}

const FENCES = shapeOf("fences", [fenced(PARTS), fenced(WRONG)], {}, [PARTS, WRONG]);
/** The same two diagrams kept in files, the first one under two blank lines. */
const PARTS_FILE = `\n\n${PARTS}\n`;
const WRONG_FILE = `${WRONG}\n`;
const PUML = shapeOf(".puml files", ["```{uml} parts.puml\n```", "```{uml} wrong.puml\n```"],
  { "parts.puml": PARTS_FILE, "wrong.puml": WRONG_FILE }, [PARTS_FILE, WRONG_FILE]);

/** The drawings the built-in engine makes of the document's two diagrams. */
async function builtinDrawings(t: TestContext, included: string, shape = FENCES): Promise<string[] | undefined> {
  const opened = await openPreviewPage(shape.document, { ...shape.files, "inc.puml": included }, "light", undefined, "plantuml",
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
  shape = FENCES, text = shape.document): Promise<Page> {
  const opened = await openPreviewPage(text, { ...shape.files, "inc.puml": included }, "light", undefined, "plantuml", {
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
function expected(rank: number, text: string, shape = FENCES): DiagramTarget {
  const found = readDiagram(shape.sources[rank]!, "plantuml")!.elements.find((one) => one.text === text);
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

/**
 * Clicks the part and finds nothing offered. Since CR 763 the host reads the included file and says which
 * lines it draws on too: the `Foo` it draws on the line of the diagram's first `Foo` is not offered.
 */
async function offersNothing(page: Page, rank: number, part: Part, when: string): Promise<void> {
  const shown = page.mainFrame();
  await click(page, shown, (await drawn(shown, rank, part)).middle);
  assert.equal(await count(shown, `${PICKED}, ${COMMENT}`), 0, when);
}

/** What the host reads the files beside the document with. */
function contextOf(t: TestContext, shape: Shape, included: string): MystRenderContext {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "drawn-by-host-")));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  for (const [name, text] of Object.entries({ ...shape.files, "inc.puml": included })) fs.writeFileSync(path.join(folder, name), text);
  return createMystRenderContext({ documentPath: path.join(folder, "chart.md"), workspaceRoot: folder, restrictedReads: false }, createNodeFileSystem());
}

/** The document with the comment the page posted, as the host writes it: only markers and a thread are added. */
async function written(message: Posted, id: string, shape = FENCES, context?: MystRenderContext): Promise<string> {
  const placed = await planNewThread(shape.document, message.selection as CommentSelection, {
    id, resolved: false, ...(message.target ? { target: message.target as DiagramTarget } : {}),
    comments: [{ id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Who reviews here?" }],
  }, context);
  assert.ok("edits" in placed, JSON.stringify(placed));
  return applyTextEdits(shape.document, placed.edits);
}

/** Sends the threads of `text` to the page, as the host does, the elements found in the files included. */
const postThreads = async (page: Page, text: string, context?: MystRenderContext): Promise<void> =>
  answer(page, "previewComments", {
    threads: await postedDocumentThreads(text, async (source) => findFileElements(source, await readThreadSource(source), context)),
  });

/** The document of `shape` with a stored thread on `target`, its diagram of rank `rank` between the markers. */
function stored(target: DiagramTarget, id: string, shape = FENCES, rank = 0): string {
  const block = serializeThreadBlock(id, false,
    [{ id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "Stored before" }], "\n", target);
  const shown = shape.shown[rank]!;
  return shape.document.replace(shown, () => [markerText(id, "start"), "", shown, "", markerText(id, "end"), "", block].join("\n"));
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
test("CR 733 C13, C25: on a drawing of a JAR or of a plantuml command, a box, an arrow and a group are picked on the right element",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const svgs = await builtinDrawings(t, INCLUDED);
    if (!svgs) return;
    for (const program of ["jar", "command"] as const) {
      const page = await openDrawnByHost(t, program, svgs, INCLUDED);
      let bar: Posted | undefined;
      for (const [rank, part, text] of PICKS) {
        if (text === "Foo") {
          await offersNothing(page, rank, part, `${program}: ${text}`);
          continue;
        }
        const { message } = await commentOn(page, rank, part, `${program}: ${text}`);
        assert.deepEqual(message.target, expected(rank, text), `${program}: ${text}`);
        if (text === "Bar") bar = message;
      }
      const text = await written(bar!, "t_9c8d7e6f");
      assert.match(text, /element="box" id="Bar" start="3:9" end="3:11"/u);
      assert.ok(text.includes(fenced(WRONG)), "no byte of the diagram changes");
      const commented = await openDrawnByHost(t, program, svgs, INCLUDED, FENCES, text);
      await postThreads(commented, text);
      await commented.waitForSelector(highlight("t_9c8d7e6f"), { timeout: TIMEOUT_MS });
      const shown = commented.mainFrame();
      await drawn(shown, 1, node("Bar"));
      await stands(shown, highlight("t_9c8d7e6f"), await measure(shown, 1, node("Bar")), `${program}: the highlight of Bar`);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 733 C25: with Foo on another line of the included file, the drawing of a JAR offers nothing for it",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const svgs = await builtinDrawings(t, INCLUDED_LOWER);
    if (!svgs) return;
    const page = await openDrawnByHost(t, "jar", svgs, INCLUDED_LOWER);
    const shown = page.mainFrame();
    await offersNothing(page, 1, node("Foo"), "Foo");
    assert.deepEqual((await commentOn(page, 1, node("Bar"), "Bar")).message.target, expected(1, "Bar"));
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 763 C3: on the drawing a JAR makes of a diagram with an include that was not read, no box and no group is offered",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    // The line of the include draws nothing here, so one drawing stands for both: a comment in its place.
    const source = (first: string): string => uml(first, "package Front {", "  [Web]", "}", "[Web] --> [Api] : calls");
    const plain = source("' nothing included");
    const library = source("!include <C4/C4_Context>");
    const missing = source("!include missing.puml");
    const read = shapeOf("nothing included", [fenced(plain), fenced(plain)], {}, [plain, plain]);
    const unread = shapeOf("unread includes", [fenced(library), fenced(missing)], {}, [library, missing]);
    const svgs = await builtinDrawings(t, INCLUDED, read);
    if (!svgs) return;
    const parts: ReadonlyArray<[Part, string]> = [[node("Api"), "Api"], [frame("Front"), "Front"]];
    // Without an include, the box and the group of this drawing are offered.
    const control = await openDrawnByHost(t, "jar", svgs, INCLUDED, read);
    for (const [part, text] of parts) {
      assert.deepEqual((await commentOn(control, 0, part, text)).message.target, expected(0, text, read), text);
    }
    const page = await openDrawnByHost(t, "jar", svgs, INCLUDED, unread);
    for (const [rank, include] of ["the standard library", "a missing file"].entries()) {
      for (const [part, text] of parts) await offersNothing(page, rank, part, `${include}: ${text}`);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
test("CR 734 C11: on the drawing a JAR or a plantuml command makes of a .puml file, a box, an arrow and a group are picked on the right element",
  { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const svgs = await builtinDrawings(t, INCLUDED, PUML);
    if (!svgs) return;
    const context = contextOf(t, PUML, INCLUDED);
    for (const program of ["jar", "command"] as const) {
      const page = await openDrawnByHost(t, program, svgs, INCLUDED, PUML);
      let bar: Posted | undefined;
      for (const [rank, part, text] of PICKS) {
        if (text === "Foo") {
          await offersNothing(page, rank, part, `${program}: ${text}`);
          continue;
        }
        const { message } = await commentOn(page, rank, part, `${program}: ${text}`);
        assert.deepEqual(message.target, expected(rank, text, PUML), `${program}: ${text}`);
        // The rows count from the first line of the file, its two blank lines included.
        if (text === "Api") assert.equal((message.target as DiagramTarget).start.line, 7, `${program}: the row of Api`);
        if (text === "Bar") bar = message;
      }
      const text = await written(bar!, "t_9c8d7e6f", PUML, context);
      assert.match(text, /element="box" id="Bar" start="3:9" end="3:11"/u);
      const commented = await openDrawnByHost(t, program, svgs, INCLUDED, PUML, text);
      await postThreads(commented, text, context);
      await commented.waitForSelector(highlight("t_9c8d7e6f"), { timeout: TIMEOUT_MS });
      const shown = commented.mainFrame();
      await drawn(shown, 1, node("Bar"));
      await stands(shown, highlight("t_9c8d7e6f"), await measure(shown, 1, node("Bar")), `${program}: the highlight of Bar`);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S2
test("CR 734 C11: with useJar on in Restricted Mode, nothing is drawn or offered for a .puml file and a stored thread does not change",
  { timeout: 8 * TIMEOUT_MS }, async (t) => {
    const before = stored(expected(0, ": calls", PUML), "t_1a2b3c4d", PUML);
    const opened = await openPreviewPage(before, { ...PUML.files, "inc.puml": INCLUDED }, "light", undefined, "plantuml", {
      pageRuntime: true,
      comments: true,
      hostDrawings: async (html, workspaceRoot) => {
        const jarPath = path.join(workspaceRoot, "plantuml.jar");
        fs.writeFileSync(jarPath, "fake JAR");
        const runner = fakeRunner(() => assert.fail("no program runs in Restricted Mode"));
        const result = await renderPlantUmlDiagrams(html, { workspaceRoot, trusted: false, jarPath, ...hostOf(runner) });
        assert.deepEqual(result.diagrams.map((one) => one.status), ["unavailable", "unavailable"]);
        return result.diagrams;
      },
    });
    if (!opened) {
      assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start");
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    t.after(opened.close);
    const { page } = opened;
    await page.waitForFunction(() => (window as unknown as { __posted: unknown[] }).__posted.length > 0, undefined, { timeout: TIMEOUT_MS });
    await settle(page.mainFrame());
    await postThreads(page, before, contextOf(t, PUML, INCLUDED));
    await settle(page.mainFrame());
    // The thread stays reachable: its badge stands below the diagram that is not drawn.
    await page.click("button[data-okf-comment-badge=\"t_1a2b3c4d\"]", { timeout: TIMEOUT_MS });
    assert.match(await page.innerText("[data-okf-comment-popover]"), /Target not found/u);
    await page.keyboard.press("Escape");
    const shown = page.mainFrame();
    assert.equal(await shown.locator(".myst-diagram img, .myst-diagram svg g.entity").count(), 0, "nothing is drawn");
    const diagrams = shown.locator(".myst-diagram");
    assert.equal(await diagrams.count(), 2);
    for (const diagram of await diagrams.all()) {
      await diagram.hover();
      await diagram.click();
      await settle(shown);
      assert.equal(await count(shown, `[data-okf-comment-pick-outline], ${COMMENT}, [data-okf-comment-element]`), 0, "nothing offered");
    }
    assert.equal((await posted(page)).filter((message) => /^previewComment(?:Create|Retarget|Edit)/u.test(message.type)).length, 0,
      "nothing is written");
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S3
for (const [named, shape] of [["CR 733 C13", FENCES], ["CR 734 C11: in .puml files,", PUML]] as const) {
  test(`${named} a drawing with no element information offers no element and keeps the comment on the whole diagram`,
    { timeout: 16 * TIMEOUT_MS }, async (t) => {
    const svgs = await builtinDrawings(t, INCLUDED, shape);
    if (!svgs) return;
    const context = contextOf(t, shape, INCLUDED);
    const informed = await openDrawnByHost(t, "jar", svgs, INCLUDED, shape);
    const points: Array<[number, Drawn]> = [];
    for (const [rank, part] of PICKS) points.push([rank, await drawn(informed.mainFrame(), rank, part)]);
    // The same drawings, without the marks that say what is an element.
    const unmarked = svgs.map((svg) => svg.replace(/ (?:class|data-[\w-]+)="[^"]*"/gu, ""));
    const page = await openDrawnByHost(t, "jar", unmarked, INCLUDED, shape);
    const shown = page.mainFrame();
    for (const [index, [rank]] of points.entries()) {
      const at = await drawn(informed.mainFrame(), rank, PICKS[index]![1]);
      await shown.evaluate((top) => window.scrollTo(0, top), await informed.evaluate(() => window.scrollY));
      await settle(shown);
      await click(page, shown, at.middle);
      assert.equal(await count(shown, `[data-okf-comment-pick-outline], ${COMMENT}`), 0, `${PICKS[index]![2]}: nothing offered`);
    }

    const before = stored(expected(0, ": calls", shape), "t_1a2b3c4d", shape);
    const commented = await openDrawnByHost(t, "jar", unmarked, INCLUDED, shape, before);
    await postThreads(commented, before, context);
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
    const text = await written(whole, "t_5e6f7a8b", shape, context);
    const places = [":start -->", shape.shown[0], shape.shown[1], ":end -->"].map((words) => text.indexOf(words));
    assert.ok(places.every((at, index) => at > (places[index - 1] ?? -1)), `the markers stand around both diagrams: ${text}`);
  });
}
