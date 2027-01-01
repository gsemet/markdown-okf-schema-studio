/**
 * Walks of the diagram use cases on the walk bench (`bench.ts`): one test per use-case path, each
 * from its starting state to its final result, as the user goes through it.
 */
import * as assert from "node:assert/strict";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { hintOver } from "../page/chromiumPage";
import { click, COMMENT, count, PICKED } from "../page/diagramPickPage";
import { drawn as drawnPart, node } from "../page/plantUmlDrawnPage";
import {
  allDrawn, centred, excalidrawLook, luminanceOf, markupOf, readFailures, readFigureShape, readPageColour, readPictures, readSides,
  type Failure, type Picture,
} from "../shared/diagramPictures";
import { describeRun, findPlantUmlJar, startsJarHeadless } from "../shared/plantUmlJar";
import { fixtures, openWalk, TIMEOUT_MS, until, type Walk } from "./bench";

const GROUP = "diagrams";
const CONTENT = "#sphinx-myst-preview-content";
const PLANTUML = ".myst-plantuml-diagram";
const MERMAID = ".myst-mermaid-diagram";
const CHART = ".myst-vega-diagram";
const EXCALIDRAW = ".myst-excalidraw-diagram";
const DRAWIO = ".myst-drawio-diagram";
const EDITOR = "[data-sphinx-preview-block-editor] textarea";
const SETTINGS = "markdownOkfSchemaStudio.plantuml";

const files = (...names: string[]): Record<string, string> => fixtures(GROUP, ...names);

/** The addresses the walk's browser asked for that are not the bench's (`data:` and `blob:` leave no machine). */
const outsideRequests = (walk: Walk): string[] =>
  walk.requests.filter((address) => !address.startsWith(`${walk.origin}/`) && !/^(?:data|blob):/u.test(address));

const pictures = (walk: Walk, selector: string): Promise<Picture[]> => walk.page.evaluate(readPictures, selector);

/** Waits until the page shows `count` diagrams, each drawn and accepted by `shows`, and returns them. */
async function drawn(
  walk: Walk,
  selector: string,
  count: number,
  shows: (found: Picture[]) => boolean = () => true,
): Promise<Picture[]> {
  let found: Picture[] = [];
  try {
    await until(`${count} ${selector} drawn`, async () => {
      // A document that needs another renderer gets a new page: the one read may go away under the read.
      found = await pictures(walk, selector).catch(() => []);
      return allDrawn(found, count) && shows(found);
    });
  } catch (error) {
    const seen = found.map(({ state, text }) => ({ state, text: text.slice(0, 80) }));
    throw new Error(`${String(error)} Last seen: ${JSON.stringify(seen)}`);
  }
  return found;
}

/** The reader shows the view controls and clicks the theme button until the page is dark. */
async function chooseDarkTheme(walk: Walk): Promise<void> {
  await hintOver(walk.page);
  if (await walk.page.locator("html").getAttribute("data-sphinx-preview-toolbar-state") === "collapsed") {
    await walk.page.locator("[data-sphinx-preview-toolbar-collapse]").click();
    await hintOver(walk.page);
  }
  const button = walk.page.locator("[data-sphinx-preview-theme-toggle]");
  for (let clicks = 0; clicks < 3 && await button.getAttribute("data-theme-mode") !== "dark"; clicks += 1) {
    await button.click();
  }
  assert.equal(await button.getAttribute("data-theme-mode"), "dark");
}

/** Waits until every picture was drawn again: none keeps its picture of `before`. */
const drawnAgain = (walk: Walk, selector: string, before: readonly Picture[]): Promise<Picture[]> =>
  drawn(walk, selector, before.length, (found) => found.every((picture, index) => picture.source !== before[index]!.source));

async function switchEditModeOn(walk: Walk): Promise<void> {
  const toggle = walk.page.locator("[data-sphinx-preview-edit-toggle]");
  await hintOver(walk.page);
  if ((await toggle.getAttribute("data-edit-mode")) !== "on") await toggle.click();
}

const failures = (walk: Walk, selector: string): Promise<Failure[]> => walk.page.evaluate(readFailures, selector);

/** The source panels the reader sees: those of the diagrams that could not be drawn. */
const shownSources = async (walk: Walk): Promise<string[]> =>
  (await walk.page.locator(`${CONTENT} details.myst-diagram-source:visible pre`).allTextContents());

/**
 * Shows that the recorders of a walk see what they record: an image from elsewhere is a violation of
 * the page's policy, and a page of another server is a request outside the bench, whose worker the
 * worker recorder sees. The walk's page is left for that server, so this comes last.
 */
async function proveRecorders(t: TestContext, walk: Walk): Promise<void> {
  const probe = "https://example.invalid/probe.png";
  await walk.page.evaluate((address) => void document.body.append(Object.assign(new Image(), { src: address })), probe);
  await until("the recorder to see the violation made on purpose", () =>
    walk.violations.some((violation) => violation === `img-src ${probe}`));

  const foreign = http.createServer((_request, response) => { response.end("foreign"); });
  await new Promise<void>((resolve) => foreign.listen(0, "127.0.0.1", resolve));
  t.after(() => { foreign.closeAllConnections(); foreign.close(); });
  const address = `http://127.0.0.1:${(foreign.address() as AddressInfo).port}/page`;
  await walk.page.goto(address);
  assert.ok(outsideRequests(walk).includes(address), "the recorder of requests missed the request made on purpose");
  await walk.page.evaluate(() => void new Worker(URL.createObjectURL(new Blob(["postMessage(1)"]))));
  await until("the recorder to see the worker made on purpose", () => walk.workers.length > 0);
}

// @tests_req StRS-MDOKFSTUDIO-DIAG-001#S1
test("the Mermaid action adds a flowchart that is drawn, and drawn again in another theme", async (t) => {
  const walk = await openWalk(t, { files: files("starter.md"), open: "starter.md" });
  if (!walk) return;
  await switchEditModeOn(walk);
  await walk.page.locator(`${CONTENT} p`, { hasText: "Add the diagram after this paragraph." }).click();
  const editor = walk.page.locator(EDITOR);
  await editor.waitFor({ timeout: TIMEOUT_MS });
  await walk.page.locator("select[data-edit-palette-mode-select]").selectOption("gfm");
  await walk.page.locator("[data-edit-action='mermaid']").click();
  assert.equal(await editor.evaluate((area: HTMLTextAreaElement) => area.value.slice(area.selectionStart, area.selectionEnd)),
    "Start", "\"Start\" is selected");
  await walk.page.locator('[aria-label="Done editing"]').click();
  await until("the document to hold the starter fence", () =>
    walk.documentText().includes("\n\n```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```"));

  const light = await drawn(walk, MERMAID, 1);
  assert.match(light[0]!.text, /Start.*End/su);
  assert.equal(await walk.page.locator(`${CONTENT} details.myst-mermaid-source`).isVisible(), false,
    "the source section of a drawn diagram is not shown");
  await chooseDarkTheme(walk);
  const dark = await drawnAgain(walk, MERMAID, light);
  assert.match(dark[0]!.text, /Start.*End/su);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-001#S2
test("a Mermaid fence with a mistake shows one message, the parser error folded away and the source", async (t) => {
  const walk = await openWalk(t, { files: files("mermaid-invalid.md"), open: "mermaid-invalid.md" });
  if (!walk) return;
  await walk.page.locator(`${CONTENT} ${MERMAID}[data-render-state="error"]`).waitFor({ timeout: TIMEOUT_MS });
  const [failure] = await failures(walk, MERMAID);
  assert.deepEqual(failure!.messages, ["Unable to render Mermaid diagram. Its source remains available below."]);
  const details = walk.page.locator(`${CONTENT} details.myst-mermaid-error-details`);
  assert.equal(await details.getAttribute("open"), null, "the parser error is folded");
  assert.equal(await details.locator("summary").textContent(), "Show the parser error");
  assert.match(failure!.reason, /^Error at line 2, column \d+/u);
  assert.equal(await walk.page.locator(`${CONTENT} details.myst-mermaid-source`).isVisible(), true);
  assert.match(await walk.page.locator(`${CONTENT} details.myst-mermaid-source pre`).textContent() ?? "",
    /A\[Start\] --> \]\[/u);
});

const pageLuminance = async (walk: Walk): Promise<number> => luminanceOf(await walk.page.evaluate(readPageColour));

// @tests_req StRS-MDOKFSTUDIO-DIAG-002#S1
test("the built-in engine draws a PlantUML fence and directive, centred, light and dark with the page", async (t) => {
  const walk = await openWalk(t, { files: files("plantuml-builtin.md"), open: "plantuml-builtin.md" });
  if (!walk) return;
  const light = await drawn(walk, PLANTUML, 2);
  assert.match(light[0]!.text, /drawn from a fence/u);
  assert.match(light[1]!.text, /drawn from a directive/u);
  assert.equal(await walk.page.locator(`${CONTENT} ${PLANTUML}[data-plantuml-engine="builtin"]`).count(), 2);
  const sides = await walk.page.evaluate(readSides, PLANTUML);
  assert.ok(centred(sides), `not centred: ${JSON.stringify(sides)}`);
  assert.ok(await pageLuminance(walk) > 0.5, "the page is light");
  for (const picture of light) assert.ok(luminanceOf(picture.textColour) < 0.3, `light picture, text ${picture.textColour}`);

  await chooseDarkTheme(walk);
  const dark = await drawnAgain(walk, PLANTUML, light);
  assert.ok(await pageLuminance(walk) < 0.2, "the page is dark");
  for (const picture of dark) assert.ok(luminanceOf(picture.textColour) > 0.5, `dark picture, text ${picture.textColour}`);
});

/** A PlantUML source of more than 1 MiB: written by the walk, not kept in the repository. */
const HUGE_SOURCE = `@startuml\n${"' a comment line of the source\n".repeat(36_000)}Alice -> Bob: at the end\n@enduml\n`;

// @tests_req StRS-MDOKFSTUDIO-DIAG-002#S2
test("a PlantUML diagram the built-in engine cannot draw shows its cause and its source", async (t) => {
  assert.ok(HUGE_SOURCE.length > 1024 * 1024);
  const walk = await openWalk(t, {
    files: { ...files("plantuml-refused.md"), "huge.puml": HUGE_SOURCE },
    open: "plantuml-refused.md",
  });
  if (!walk) return;
  await until("the four diagrams to say why they are not drawn", async () => {
    const found = await pictures(walk, PLANTUML);
    return found.length === 4 && found.every((picture) => picture.state === "unavailable" || picture.state === "error");
  });
  const found = await failures(walk, PLANTUML);
  const causes = [
    /!include <C4\/C4_Context> \(line 2\)/u,
    /!include https:\/\/example\.invalid\/shared\.puml \(line 2\)/u,
    /^The PlantUML source exceeds the 1 MiB preview limit\.$/u,
    /^The built-in PlantUML engine could not render this diagram: /u,
  ];
  for (const [index, cause] of causes.entries()) {
    assert.equal(found[index]!.messages.length, 1, `diagram ${index + 1}: ${found[index]!.messages.join(" | ")}`);
    assert.match(found[index]!.messages[0]!, cause);
    assert.equal(found[index]!.images, 0, `diagram ${index + 1} shows a picture`);
  }
  const sources = await shownSources(walk);
  assert.equal(sources.length, 4, "each diagram shows its source");
  for (const [index, words] of ["Person(user", "from a URL", "at the end", "<:smile:>"].entries()) {
    assert.ok(sources[index]!.includes(words), `source ${index + 1} lacks ${words}`);
  }
  assert.deepEqual(outsideRequests(walk), [], "the page asked for something outside the bench");
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-003#S1
test("with the JAR settings on, a real Java draws each PlantUML diagram with the JAR", async (t) => {
  const found = findPlantUmlJar();
  if ("missing" in found) {
    if (process.env.CI) assert.fail(found.missing);
    t.skip(found.missing);
    return;
  }
  console.log(`diag-003-s1: java ${found.java}, JAR ${found.jar}, version ${found.version}`);
  const walk = await openWalk(t, { files: files("plantuml-jar.md"), open: "plantuml-jar.md", realPrograms: true });
  if (!walk) return;
  const builtIn = await drawn(walk, PLANTUML, 3);
  assert.equal(await walk.page.locator(`${CONTENT} ${PLANTUML}[data-plantuml-engine="builtin"]`).count(), 3);
  assert.equal(walk.host.programs.length, 0, "the built-in engine starts no program");

  try {
    walk.changeSettings({ [`${SETTINGS}.jarPath`]: found.jar, [`${SETTINGS}.useJar`]: true });
    // The host's drawings carry no mark of the built-in engine.
    await until("the preview to leave the built-in engine", async () =>
      await walk.page.locator(`${CONTENT} ${PLANTUML}:not([data-plantuml-engine]) img`).count() === 3);
    const fromJar = await drawn(walk, PLANTUML, 3);
    for (const [index, word] of ["One", "Two", "Three"].entries()) {
      assert.match(fromJar[index]!.text, new RegExp(`Jar${word}Caller`, "u"),
        `picture ${index + 1} is not its diagram's, it reads: ${fromJar[index]!.text.slice(0, 200)}`);
      assert.notEqual(fromJar[index]!.source, builtIn[index]!.source, `picture ${index + 1} is still the built-in engine's`);
    }
    assert.equal(walk.host.programs.length, 3, "one start of Java per diagram");
    for (const program of walk.host.programs) {
      assert.match(program.command, /java(?:\.exe)?$/iu);
      assert.ok(startsJarHeadless(program.args, found.jar),
        `not a headless start of ${found.jar}: ${program.command} ${program.args.join(" ")}`);
      assert.ok(program.atOnce <= 2, `${program.atOnce} programs at once`);
    }
  } catch (error) {
    const runs = walk.host.programs.map(({ command, args, result, failure }) => describeRun({
      command, args, status: result?.exitCode ?? null, signal: result?.signal, error: failure,
      stdout: result?.stdout, stderr: result?.stderr,
    }));
    const said = await walk.page.evaluate(readFailures, PLANTUML);
    throw new Error(`${(error as Error).message}\nThe diagrams say: ${JSON.stringify(said)}\n${runs.join("\n")}`, { cause: error });
  } finally {
    console.log(`diag-003-s1: ${walk.host.programs.length} starts, `
      + `at once: ${walk.host.programs.map((program) => program.atOnce).join(", ")}`);
  }
});

/** An included file that holds `class Foo` on the line number of the diagram's first `Foo`. */
const DOUBTED_BOX = {
  "doubted.md": "# Doubt\n\n```plantuml\n@startuml\n!include inc.puml\nFoo --> Bar\n@enduml\n```\n",
  "inc.puml": "' shapes\n\nclass Foo\n",
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("with the JAR, a box an included file draws on the line of the diagram's own is not offered", async (t) => {
  const found = findPlantUmlJar();
  if ("missing" in found) {
    t.skip(found.missing);
    return;
  }
  const walk = await openWalk(t, { files: DOUBTED_BOX, open: "doubted.md", realPrograms: true });
  if (!walk) return;
  walk.changeSettings({ [`${SETTINGS}.jarPath`]: found.jar, [`${SETTINGS}.useJar`]: true });
  await until("the JAR to draw the diagram", async () =>
    await walk.page.locator(`${CONTENT} ${PLANTUML}:not([data-plantuml-engine]) img`).count() === 1);
  const [picture] = await drawn(walk, PLANTUML, 1);
  // The page ties a box by its name and its line: a JAR that writes neither, or counts otherwise, shows nothing here.
  const source = await walk.page.locator(`${CONTENT} ${PLANTUML} img`).getAttribute("src");
  const mark = /<g\b[^>]*data-qualified-name="Bar"[^>]*>/u.exec(decodeURIComponent(source!))?.[0];
  if (!mark?.includes('data-source-line="2"')) {
    t.skip(`${found.version} writes no element mark the page reads (${picture!.text.slice(0, 40)}): nothing can be offered`);
    return;
  }
  const shown = walk.page.mainFrame();
  await click(walk.page, shown, (await drawnPart(shown, 0, node("Bar"))).middle);
  assert.equal(await count(shown, COMMENT), 1, "Bar, the diagram's own, is offered");
  await walk.page.keyboard.press("Escape");
  await click(walk.page, shown, (await drawnPart(shown, 0, node("Foo"))).middle);
  assert.equal(await count(shown, `${PICKED}, ${COMMENT}`), 0, "Foo is not offered");
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-004#S1
test("a PlantUML diagram that includes a file follows the changes of the file", async (t) => {
  const walk = await openWalk(t, { files: files("plantuml-include.md", "shared.puml"), open: "plantuml-include.md" });
  if (!walk) return;
  await drawn(walk, PLANTUML, 1, ([picture]) => picture!.text.includes("text of the included file"));
  await walk.changeFile("shared.puml", "Alice -> Bob: the file was rewritten\n");
  await drawn(walk, PLANTUML, 1, ([picture]) =>
    picture!.text.includes("the file was rewritten") && !picture!.text.includes("text of the included file"));
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-004#S2
test("a uml directive and an image link that name PlantUML files draw them", async (t) => {
  const walk = await openWalk(t, {
    files: files("plantuml-files.md", "sequence.puml", "classes.puml"),
    open: "plantuml-files.md",
  });
  if (!walk) return;
  const found = await drawn(walk, PLANTUML, 2);
  assert.match(found[0]!.text, /from the sequence file/u);
  assert.match(found[1]!.text, /ClassFromTheFile/u);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-005#S2
test("svg pictures are drawn inline without their script and remote image, and open their block's editor", async (t) => {
  const walk = await openWalk(t, { files: files("svg.md"), open: "svg.md" });
  if (!walk) return;
  const picture = walk.page.locator(`${CONTENT} .myst-svg-figure svg`);
  await picture.nth(1).waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await picture.count(), 2);
  assert.equal(await walk.page.locator(`${CONTENT} .myst-svg-figure :is(script, image)`).count(), 0);
  assert.equal(await walk.page.evaluate(() => (window as unknown as { hostileRan?: unknown }).hostileRan), undefined);
  assert.deepEqual(outsideRequests(walk), [], "the page asked for something outside the bench");

  const colours = (): Promise<string[]> => walk.page.locator(`${CONTENT} .myst-svg-figure svg text`)
    .evaluateAll((texts) => texts.map((text) => getComputedStyle(text).fill));
  for (const colour of await colours()) assert.ok(luminanceOf(colour) < 0.3, `light page, text ${colour}`);
  await chooseDarkTheme(walk);
  await until("the pictures to take the colours of the dark theme", async () =>
    (await colours()).every((colour) => luminanceOf(colour) > 0.5));

  await switchEditModeOn(walk);
  for (const [index, label] of ["From a fence", "From raw markup"].entries()) {
    await picture.nth(index).click();
    const editor = walk.page.locator(EDITOR);
    await editor.waitFor({ timeout: TIMEOUT_MS });
    assert.match(await editor.inputValue(), new RegExp(`aria-label="${label}"`, "u"));
    await walk.page.keyboard.press("Escape");
    await editor.waitFor({ state: "detached", timeout: TIMEOUT_MS });
  }
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-005#S1
test("Vega-Lite and Vega charts are live pictures in the page's colours that show a bar's fields", async (t) => {
  const walk = await openWalk(t, { files: files("charts.md", "sales.csv", "letters.vl.json"), open: "charts.md" });
  if (!walk) return;
  const light = await drawn(walk, CHART, 4);
  for (const [index, words] of [/Revenue by region/u, /WestCentre.*Parcels by depot/su, /February.*January|January.*February/su,
    /Bars by letter/u].entries()) {
    assert.match(light[index]!.text, words, `chart ${index + 1}`);
  }
  assert.equal(await walk.page.locator(`${CONTENT} ${CHART} .myst-vega-view > svg`).count(), 4, "each chart is a live svg");
  assert.equal(await walk.page.locator(`${CONTENT} ${CHART} img`).count(), 0, "no chart is an image");
  for (const chart of light) assert.ok(luminanceOf(chart.textColour) < 0.3, `light page, text ${chart.textColour}`);
  await chooseDarkTheme(walk);
  // The button goes through another light theme, which draws the charts again too: wait for the dark ones.
  await drawn(walk, CHART, 4, (found) => found.every((chart) => luminanceOf(chart.textColour) > 0.5));

  await walk.page.locator(`${CONTENT} ${CHART}`).first().locator("g.mark-rect.role-mark path").first().hover();
  const rows = walk.page.locator(".myst-vega-tooltip:not([hidden]) .myst-vega-tooltip-row");
  await rows.first().waitFor({ timeout: TIMEOUT_MS });
  const cells = await rows.evaluateAll((elements) =>
    elements.map((element) => Array.from(element.children, (cell) => cell.textContent ?? "")));
  assert.deepEqual(cells.map((row) => row[0]), ["Region", "Revenue"]);
  assert.ok(cells.every((row) => (row[1] ?? "") !== ""), JSON.stringify(cells));
  assert.deepEqual(walk.violations, [], "the page broke its policy");
  assert.deepEqual(outsideRequests(walk), [], "the page asked for something outside the bench");
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-006#S1
test("Excalidraw scenes are drawn with their fonts, and again on a new theme or scene", async (t) => {
  const walk = await openWalk(t, { files: files("excalidraw.md"), open: "excalidraw.md" });
  if (!walk) return;
  const light = await drawn(walk, EXCALIDRAW, 2);
  assert.match(light[0]!.text, /Write, then review/u);
  assert.match(light[1]!.text, /Then merge/u);
  for (const picture of light) assert.match(markupOf(picture), /@font-face[^}]*url\(\s*["']?data:/u, "a picture lacks its font");

  await chooseDarkTheme(walk);
  const dark = await drawnAgain(walk, EXCALIDRAW, light);
  assert.match(dark[0]!.text, /Write, then review/u);
  // The scene holds the words twice, as the text it shows and as the text it was typed as.
  const words = (text: string): string => `"text":"${text}","originalText":"${text}"`;
  await walk.replaceInEditor(words("Write, then review"), words("Write, then ship"));
  await drawn(walk, EXCALIDRAW, 2, ([first]) => first!.text.includes("Write, then ship"));

  assert.deepEqual(walk.workers, [], "a worker was started");
  assert.deepEqual(walk.violations, [], "the page broke its policy");
  assert.deepEqual(outsideRequests(walk), [], "the page asked for something outside the bench");
  await proveRecorders(t, walk);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-006#S2
test("Excalidraw files are drawn in the theme's colours, inside a link to the file", async (t) => {
  const walk = await openWalk(t, { files: files("excalidraw-file.md", "scene.excalidraw"), open: "excalidraw-file.md" });
  if (!walk) return;
  const light = await drawn(walk, EXCALIDRAW, 2);
  for (const picture of light) assert.match(picture.text, /Kept in a file/u);
  const linked = walk.page.locator(`${CONTENT} a.myst-diagram-file[title="scene.excalidraw"] > ${EXCALIDRAW}`);
  await linked.nth(1).waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await linked.count(), 2, "each drawing is inside a link to the file");
  // In the theme's colours: the file's own on a light page, turned over on a dark one.
  for (const picture of light) {
    assert.deepEqual(excalidrawLook(picture), { fileFill: true, turnedForDark: false, fonts: true }, "on a light page");
  }
  await chooseDarkTheme(walk);
  for (const picture of await drawnAgain(walk, EXCALIDRAW, light)) {
    assert.deepEqual(excalidrawLook(picture), { fileFill: true, turnedForDark: true, fonts: true }, "on a dark page");
  }
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-006#S3
test("a scene that cannot be drawn shows its reason, and so does a missing engine", async (t) => {
  const walk = await openWalk(t, { files: files("excalidraw-broken.md"), open: "excalidraw-broken.md" });
  if (!walk) return;
  await until("the four scenes to say why they are not drawn", async () => {
    const found = await pictures(walk, EXCALIDRAW);
    return found.length === 4 && found.every((picture) => picture.state === "error");
  });
  const found = await failures(walk, EXCALIDRAW);
  const reasons = [/JSON/u, /no "elements" list/u, /drawing is empty/u, /null/u];
  for (const [index, reason] of reasons.entries()) {
    assert.deepEqual(found[index]!.messages,
      ["Unable to render Excalidraw diagram. Its source remains available below."], `scene ${index + 1}`);
    assert.match(found[index]!.reason, reason, `scene ${index + 1}`);
  }
  assert.equal((await shownSources(walk)).length, 4, "each scene shows its source");

  // An installation that lacks the engine.
  const lacking = await openWalk(t, {
    files: files("excalidraw-engine.md"),
    open: "excalidraw-engine.md",
    withheld: ["excalidrawPreview.js"],
  });
  if (!lacking) return;
  await lacking.page.locator(`${CONTENT} ${EXCALIDRAW}[data-render-state="unavailable"]`).waitFor({ timeout: TIMEOUT_MS });
  const [missing] = await failures(lacking, EXCALIDRAW);
  assert.deepEqual(missing!.messages, ["The Excalidraw renderer is not available. Its source remains available below."]);
  assert.equal(missing!.images, 0);
  assert.match((await shownSources(lacking))[0] ?? "", /Write, then review/u);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-007#S1
test("diagram files are drawn as figures and follow the files that change or appear", async (t) => {
  const walk = await openWalk(t, { files: files("diagram-files.md", "flow.mmd", "greeting.puml"), open: "diagram-files.md" });
  if (!walk) return;
  await drawn(walk, MERMAID, 1, ([picture]) => picture!.text.includes("Client"));
  await drawn(walk, PLANTUML, 1, ([picture]) => picture!.text.includes("welcome"));
  assert.equal(await walk.page.locator(`${CONTENT} figure.myst-diagram-figure`).count(), 2, "each file is a figure");
  assert.equal(await walk.page.locator(`${CONTENT} .myst-diagram-file-message`).textContent(),
    "Mermaid file not found: later.mmd.");

  await walk.changeFile("flow.mmd", "flowchart LR\n  A[Browser] --> B[Server]\n");
  await drawn(walk, MERMAID, 1, ([picture]) => picture!.text.includes("Browser"));
  // Once the change is drawn, so that the render of the appearance is its own.
  await walk.changeFile("later.mmd", "flowchart LR\n  C[Late] --> D[Arrival]\n");
  await drawn(walk, MERMAID, 2, ([first, third]) => first!.text.includes("Browser") && third!.text.includes("Late"));
  assert.equal(await walk.page.locator(`${CONTENT} .myst-diagram-file-message`).count(), 0);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-007#S2
test("the options of a diagram directive show in the page", async (t) => {
  const walk = await openWalk(t, {
    files: files("diagram-options.md", "flow.mmd", "pages.drawio"),
    open: "diagram-options.md",
  });
  if (!walk) return;
  await drawn(walk, MERMAID, 1);
  await drawn(walk, DRAWIO, 1, ([picture]) => picture!.text.includes("OverviewStart"));
  await walk.replaceInEditor("```{mermaid} flow.mmd\n```", [
    "```{mermaid} flow.mmd", ":alt: A client asks a server", ":width: 50%", ":align: right",
    ":caption: The flow of a request", ":label: request-flow", "```",
  ].join("\n"));
  await walk.replaceInEditor("```{drawio} pages.drawio\n```", "```{drawio} pages.drawio\n:page: Flow\n```");
  await drawn(walk, DRAWIO, 1, ([picture]) =>
    picture!.text.includes("FlowBegin") && !picture!.text.includes("OverviewStart"));
  await drawn(walk, MERMAID, 1);

  const figure = walk.page.locator(`${CONTENT} figure.myst-mermaid-figure`);
  await walk.page.locator(`${CONTENT} figure.myst-mermaid-figure figcaption`).waitFor({ timeout: TIMEOUT_MS });
  assert.match(await figure.locator("figcaption").textContent() ?? "", /The flow of a request/u);
  assert.equal(await figure.locator("img").getAttribute("alt"), "A client asks a server");
  assert.equal(await walk.page.locator("#request-flow").count(), 1, "the label is an anchor of the page");
  const shape = await walk.page.evaluate(readFigureShape, "figure.myst-mermaid-figure");
  assert.equal(shape.float, "right");
  assert.ok(Math.abs(shape.figure - shape.column / 2) <= 2, `not half the column: ${JSON.stringify(shape)}`);
  assert.ok(Math.abs(shape.picture - shape.figure) <= 2, `the picture does not fill it: ${JSON.stringify(shape)}`);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-007#S3
test("a click on a diagram opens its file in reading mode and its source editor in edit mode", async (t) => {
  const walk = await openWalk(t, { files: files("diagram-click.md", "flow.mmd"), open: "diagram-click.md" });
  if (!walk) return;
  await drawn(walk, MERMAID, 1);
  const picture = walk.page.locator(`${CONTENT} ${MERMAID} img`);
  const file = pathToFileURL(walk.pathOf("flow.mmd")).href;
  await hintOver(walk.page);
  // On an element, here the arrow at the centre: it offers a comment, and the file stays closed.
  await picture.hover();
  await walk.page.locator("[data-okf-comment-pick-outline]").first().waitFor({ timeout: TIMEOUT_MS });
  await picture.click();
  await walk.page.locator("button[data-okf-comment-create=\"element\"]").waitFor({ timeout: TIMEOUT_MS });
  assert.deepEqual(walk.host.openedLinks, [], "a click on an element opened the file");

  // Beside every element: the corner of the drawing is its margin.
  await picture.click({ position: { x: 3, y: 3 } });
  await until("the host to open the file", () => walk.host.openedLinks.length > 0);
  assert.deepEqual(walk.host.openedLinks, [file]);

  await switchEditModeOn(walk);
  await picture.click();
  const editor = walk.page.locator(EDITOR);
  await editor.waitFor({ timeout: TIMEOUT_MS });
  assert.equal((await editor.inputValue()).trim(), "```{mermaid} flow.mmd\n```");
  assert.deepEqual(walk.host.openedLinks, [file], "the file was opened again");
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-007#S3
test("a click on an element of a .puml file offers a comment and a click beside it opens the file", async (t) => {
  const walk = await openWalk(t, { files: {
    "puml-click.md": "# Click\n\n```{uml} parts.puml\n```\n",
    "parts.puml": "@startuml\n[Web] --> [Renderer of the pages]\n@enduml\n",
  }, open: "puml-click.md" });
  if (!walk) return;
  await drawn(walk, PLANTUML, 1);
  const picture = walk.page.locator(`${CONTENT} ${PLANTUML} img`);
  const file = pathToFileURL(walk.pathOf("parts.puml")).href;
  await hintOver(walk.page);
  // On an element, here the arrow at the centre.
  await picture.hover();
  await walk.page.locator("[data-okf-comment-pick-outline]").first().waitFor({ timeout: TIMEOUT_MS });
  await picture.click();
  await walk.page.locator("button[data-okf-comment-create=\"element\"]").waitFor({ timeout: TIMEOUT_MS });
  assert.deepEqual(walk.host.openedLinks, [], "a click on an element opened the file");

  // Beside every element: the corner of the drawing is its margin.
  await picture.click({ position: { x: 3, y: 3 } });
  await until("the host to open the file", () => walk.host.openedLinks.length > 0);
  assert.deepEqual(walk.host.openedLinks, [file]);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-008#S1
test("draw.io diagrams are drawn from the bundled shapes, run nothing and follow theme and text", async (t) => {
  const walk = await openWalk(t, { files: files("drawio.md", "box.drawio"), open: "drawio.md" });
  if (!walk) return;
  const light = await drawn(walk, DRAWIO, 4);
  for (const [index, words] of [/FenceStart.*Sure\?/su, /BodyBox/u, /FileBox/u, /FileBox/u].entries()) {
    assert.match(light[index]!.text, words, `diagram ${index + 1}`);
  }
  // The decision is a shape of the bundled library: without it, the cell is a rectangle and no path.
  assert.match(markupOf(light[0]!), /<path\b/u);
  assert.doesNotMatch(markupOf(light[0]!), /<script|\sonerror=/u);
  assert.equal(await walk.page.evaluate(() => (window as unknown as { hostileRan?: unknown }).hostileRan), undefined);

  await chooseDarkTheme(walk);
  await drawnAgain(walk, DRAWIO, light);
  await walk.replaceInEditor("FenceStart", "FenceOther");
  await drawn(walk, DRAWIO, 4, ([first]) => first!.text.includes("FenceOther"));

  assert.deepEqual(walk.workers, [], "a worker was started");
  assert.deepEqual(walk.violations, [], "the page broke its policy");
  assert.deepEqual(outsideRequests(walk), [], "the page asked for something outside the bench");
  await proveRecorders(t, walk);
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-008#S2
test("each draw.io diagram shows the page of the file that it asks for", async (t) => {
  const walk = await openWalk(t, { files: files("drawio-pages.md", "pages.drawio"), open: "drawio-pages.md" });
  if (!walk) return;
  const found = await drawn(walk, DRAWIO, 3);
  const pages = ["OverviewStart", "FlowBegin", "NetworkNode"];
  for (const [index, picture] of found.entries()) {
    assert.deepEqual(pages.filter((words) => picture.text.includes(words)), [pages[index]], `diagram ${index + 1}`);
  }
});

// @tests_req StRS-MDOKFSTUDIO-DIAG-008#S3
test("a draw.io diagram that cannot be drawn shows its reason, and so does a missing viewer", async (t) => {
  const walk = await openWalk(t, { files: files("drawio-broken.md", "pages.drawio"), open: "drawio-broken.md" });
  if (!walk) return;
  await until("the three diagrams to say why they are not drawn", async () => {
    const found = await pictures(walk, DRAWIO);
    return found.length === 3 && found.every((picture) => picture.state === "error");
  });
  const found = await failures(walk, DRAWIO);
  const reasons = [/does not start with an XML element/u, /has no page "Missing"/u, /is empty/u];
  for (const [index, reason] of reasons.entries()) {
    assert.deepEqual(found[index]!.messages,
      ["Unable to render draw.io diagram. Its source remains available below."], `diagram ${index + 1}`);
    assert.match(found[index]!.reason, reason, `diagram ${index + 1}`);
  }
  assert.equal((await shownSources(walk)).length, 3, "each of the three shows its source");
  assert.equal(await walk.page.locator(`${CONTENT} .myst-diagram-file-message`).textContent(),
    "draw.io file not found: absent.drawio.");

  // An installation that lacks the viewer.
  const lacking = await openWalk(t, {
    files: files("drawio-viewer.md"),
    open: "drawio-viewer.md",
    withheld: ["drawioPreview.js"],
  });
  if (!lacking) return;
  await lacking.page.locator(`${CONTENT} ${DRAWIO}[data-render-state="unavailable"]`).waitFor({ timeout: TIMEOUT_MS });
  const [missing] = await failures(lacking, DRAWIO);
  assert.deepEqual(missing!.messages, ["The draw.io renderer is not available. Its source remains available below."]);
  assert.equal(missing!.images, 0);
  assert.match((await shownSources(lacking))[0] ?? "", /FenceStart/u);
});
