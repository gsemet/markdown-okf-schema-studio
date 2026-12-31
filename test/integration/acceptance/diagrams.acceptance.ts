/**
 * Acceptance of the diagram use cases in a trusted window: one function per use-case path, each
 * from its starting state to its final result, on the fixtures of the walks of the walk bench
 * (`test/walks/diagrams.test.ts`). The paths that need a built VSIX are in
 * `diagrams.vsix.acceptance.ts`, and the live chart one is the real-input scenario
 * (`realInput/liveChart.ts`). Every path runs, then the file fails with those that failed.
 */
import * as assert from "node:assert/strict";
import childProcess = require("node:child_process");
import * as fs from "node:fs";
import * as path from "node:path";
import type { Browser, ConsoleMessage, Frame, Page, Request, Worker } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import {
  allDrawn, centred, excalidrawLook, luminanceOf, markupOf, readFailures, readFigureShape, readPageColour, readPictures, readSides,
  type Failure, type Picture,
} from "../../shared/diagramPictures";
import { comparablePath } from "../../shared/pathIdentity";
import { describeRun, findPlantUmlJar, startsJarHeadless, type ProgramOutcome } from "../../shared/plantUmlJar";
import { getActivePreviewForTests } from "../extensionApi";
import { setEditMode, withCurrentFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { pinStoredWorkspaceChoices } from "../storedChoices";
import { prepareWorkbench, waitForState, withFixturePreview, withPreviewOf } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "diagrams";
const CONTENT = "#sphinx-myst-preview-content";
const PLANTUML = ".myst-plantuml-diagram";
const MERMAID = ".myst-mermaid-diagram";
const EXCALIDRAW = ".myst-excalidraw-diagram";
const DRAWIO = ".myst-drawio-diagram";
const EDITOR = "[data-sphinx-preview-block-editor] textarea";
const SETTINGS = "markdownOkfSchemaStudio.plantuml";

const inFrame = <T>(page: Page, action: (frame: Frame) => Promise<T>): Promise<T> => withCurrentFrame(page, action);

const pictures = (page: Page, selector: string): Promise<Picture[]> =>
  inFrame(page, (frame) => frame.evaluate(readPictures, selector));

const failures = (page: Page, selector: string): Promise<Failure[]> =>
  inFrame(page, (frame) => frame.evaluate(readFailures, selector));

const shownSources = (page: Page): Promise<string[]> =>
  inFrame(page, (frame) => frame.locator(`${CONTENT} details.myst-diagram-source:visible pre`).allTextContents());

const count = (page: Page, selector: string): Promise<number> =>
  inFrame(page, (frame) => frame.locator(`${CONTENT} ${selector}`).count());

/** Waits until the page shows `expected` diagrams, each drawn and accepted by `shows`, and returns them. */
async function drawn(
  page: Page,
  selector: string,
  expected: number,
  shows: (found: Picture[]) => boolean = () => true,
): Promise<Picture[]> {
  let found: Picture[] = [];
  await waitForState(`${expected} ${selector} drawn`, async () => {
    found = await pictures(page, selector);
    return {
      done: allDrawn(found, expected) && shows(found),
      seen: found.map(({ state, text }) => ({ state, text: text.slice(0, 80) })),
    };
  }, (state) => state.done, 60_000);
  return found;
}

/** Waits until every picture was drawn again: none keeps its picture of `before`. */
const drawnAgain = (page: Page, selector: string, before: readonly Picture[]): Promise<Picture[]> =>
  drawn(page, selector, before.length, (found) => found.every((picture, index) => picture.source !== before[index]!.source));

const isDark = async (page: Page): Promise<boolean> =>
  luminanceOf(await inFrame(page, (frame) => frame.evaluate(readPageColour))) < 0.5;

/** The reader clicks the theme button until the page turns from light to dark, or from dark to light. */
async function changeTheme(page: Page): Promise<void> {
  const dark = await isDark(page);
  const wanted = dark ? "white" : "dark";
  const mode = (): Promise<string | null> =>
    inFrame(page, (frame) => frame.locator("[data-sphinx-preview-theme-toggle]").getAttribute("data-theme-mode"));
  for (let clicks = 0; clicks < 3 && await mode() !== wanted; clicks += 1) {
    await inFrame(page, (frame) => frame.locator("[data-sphinx-preview-theme-toggle]").click());
  }
  assert.equal(await mode(), wanted, "the theme button");
  await waitForState(`a ${dark ? "light" : "dark"} page`, () => isDark(page), (now) => now !== dark);
}

/** Changes the text of the document, as the author does in the editor. */
async function replaceInDocument(document: vscode.TextDocument, find: string, replacement: string): Promise<void> {
  const at = document.getText().indexOf(find);
  assert.ok(at >= 0, `the document holds no ${find}`);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, new vscode.Range(document.positionAt(at), document.positionAt(at + find.length)), replacement);
  assert.equal(await vscode.workspace.applyEdit(edit), true, "the document refused the edit");
}

/** Writes a file beside the document, as another program does. */
const writeBeside = (document: vscode.TextDocument, name: string, content: string): void =>
  fs.writeFileSync(path.join(path.dirname(document.uri.fsPath), name), content);

/**
 * What the pages of the window asked for, broke and started from now on: every request of a frame
 * of a webview, every refusal of its content security policy and every worker of a webview.
 */
function record(browser: Browser, page: Page) {
  const requests: string[] = [];
  const violations: string[] = [];
  const workers: string[] = [];
  const context = browser.contexts()[0];
  assert.ok(context, "the workbench has no browser context");
  const onRequest = (request: Request): void => {
    // The workbench is the main frame; a service worker's request has no frame.
    let frame: Frame;
    try {
      frame = request.frame();
    } catch {
      return;
    }
    if (frame !== page.mainFrame()) requests.push(request.url());
  };
  const onConsole = (message: ConsoleMessage): void => {
    if (/Content Security Policy/iu.test(message.text()) && !message.location().url.startsWith("vscode-file:")) {
      violations.push(message.text());
    }
  };
  const onWorker = (worker: Worker): void => {
    if (worker.url().includes("vscode-webview")) workers.push(worker.url());
  };
  context.on("request", onRequest);
  page.on("console", onConsole);
  page.on("worker", onWorker);

  /** The requests for something that is neither in the page nor a file the preview may read. */
  const outside = (): string[] => {
    const roots = (getActivePreviewForTests()?.localResourceRoots ?? []).map((root) => comparablePath(root.fsPath));
    return requests.filter((address) => {
      if (/^(?:data|blob|vscode-webview):/u.test(address)) return false;
      const url = new URL(address);
      if (!url.hostname.endsWith(".vscode-cdn.net")) return true;
      // The page's own shell and scripts of VS Code come from another host of the same domain.
      if (!url.hostname.endsWith(".vscode-resource.vscode-cdn.net")) return false;
      const file = comparablePath(vscode.Uri.file(decodeURIComponent(url.pathname)).fsPath);
      return !roots.some((root) => file.startsWith(`${root}${path.sep}`));
    });
  };

  return {
    violations,
    workers,
    outside,
    /**
     * Shows that the recorders see what they record: an image from elsewhere and a worker are refusals
     * of the policy, and an image of a file the preview may not read is a request outside.
     */
    async prove(): Promise<void> {
      const remote = "https://example.invalid/probe.png";
      const unreadable = "https://file+.vscode-resource.vscode-cdn.net/nowhere/probe.png";
      await inFrame(page, (frame) => frame.evaluate((addresses) => {
        for (const address of addresses) document.body.append(Object.assign(new Image(), { src: address }));
        try {
          new Worker(URL.createObjectURL(new Blob(["postMessage(1)"])));
        } catch {
          // Refused by the policy, which the recorder of violations reports.
        }
      }, [remote, unreadable]));
      await waitForState("the recorders to see what was made on purpose", () => ({ violations, outside: outside() }),
        (seen) => seen.violations.some((text) => text.includes(remote))
          && seen.violations.some((text) => /worker/iu.test(text))
          && seen.outside.includes(remote) && seen.outside.includes(unreadable));
    },
    stop(): void {
      context.off("request", onRequest);
      page.off("console", onConsole);
      page.off("worker", onWorker);
    },
  };
}

/**
 * Path "add a Mermaid diagram": the Mermaid action writes a starter flowchart, which is drawn, and
 * drawn again after a theme change.
 */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-001#S1
async function addsAMermaidDiagram(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["starter.md"], async (document) => {
    await setEditMode(page, true);
    await inFrame(page, (frame) => frame.locator(`${CONTENT} p`, { hasText: "Add the diagram after this paragraph." }).click());
    await waitForState("the editor of the paragraph", () => count(page, EDITOR), (editors) => editors === 1);
    await inFrame(page, (frame) => frame.locator("select[data-edit-palette-mode-select]").selectOption("gfm"));
    await inFrame(page, (frame) => frame.locator("[data-edit-action='mermaid']").click());
    assert.equal(await inFrame(page, (frame) => frame.locator(EDITOR)
      .evaluate((area: HTMLTextAreaElement) => area.value.slice(area.selectionStart, area.selectionEnd))),
    "Start", "\"Start\" is selected");
    await inFrame(page, (frame) => frame.locator('[aria-label="Done editing"]').click());
    await waitForState("the document to hold the starter fence", () => document.getText(),
      (text) => text.includes("\n\n```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```"));

    const before = await drawn(page, MERMAID, 1);
    assert.match(before[0]!.text, /Start.*End/su);
    assert.equal(await inFrame(page, (frame) => frame.locator(`${CONTENT} details.myst-mermaid-source`).isVisible()), false,
      "the source section of a drawn diagram is not shown");
    await changeTheme(page);
    assert.match((await drawnAgain(page, MERMAID, before))[0]!.text, /Start.*End/su);
  });
}

/** Path "a Mermaid diagram with a mistake": one message, the parser error folded away and the source. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-001#S2
async function showsAMermaidMistake(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["mermaid-invalid.md"], async () => {
    await waitForState("the diagram to say it cannot be drawn", () => failures(page, MERMAID),
      (found) => found.length === 1 && found[0]!.state === "error");
    const [failure] = await failures(page, MERMAID);
    assert.deepEqual(failure!.messages, ["Unable to render Mermaid diagram. Its source remains available below."]);
    assert.match(failure!.reason, /^Error at line 2, column \d+/u);
    await inFrame(page, async (frame) => {
      const details = frame.locator(`${CONTENT} details.myst-mermaid-error-details`);
      assert.equal(await details.getAttribute("open"), null, "the parser error is folded");
      assert.equal(await details.locator("summary").textContent(), "Show the parser error");
      assert.equal(await frame.locator(`${CONTENT} details.myst-mermaid-source`).isVisible(), true);
      assert.match(await frame.locator(`${CONTENT} details.myst-mermaid-source pre`).textContent() ?? "",
        /A\[Start\] --> \]\[/u);
    });
  });
}

/** Path "draw PlantUML with the built-in engine": centred, light on a light page, dark on a dark one. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-002#S1
async function drawsPlantUmlWithTheBuiltInEngine(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["plantuml-builtin.md"], async () => {
    const first = await drawn(page, PLANTUML, 2);
    assert.match(first[0]!.text, /drawn from a fence/u);
    assert.match(first[1]!.text, /drawn from a directive/u);
    assert.equal(await count(page, `${PLANTUML}[data-plantuml-engine="builtin"]`), 2);
    const sides = await inFrame(page, (frame) => frame.evaluate(readSides, PLANTUML));
    assert.ok(centred(sides), `not centred: ${JSON.stringify(sides)}`);

    const matchesThePage = async (found: Picture[]): Promise<void> => {
      const dark = await isDark(page);
      for (const picture of found) {
        const luminance = luminanceOf(picture.textColour);
        assert.ok(dark ? luminance > 0.5 : luminance < 0.3, `${dark ? "dark" : "light"} page, text ${picture.textColour}`);
      }
    };
    await matchesThePage(first);
    await changeTheme(page);
    const second = await drawnAgain(page, PLANTUML, first);
    await matchesThePage(second);
  });
}

/** A PlantUML source of more than 1 MiB: written by the path, not kept in the repository. */
const HUGE_SOURCE = `@startuml\n${"' a comment line of the source\n".repeat(36_000)}Alice -> Bob: at the end\n@enduml\n`;

/** Path "PlantUML diagrams the built-in engine cannot draw": each shows its cause and its source. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-002#S2
async function showsWhyPlantUmlIsNotDrawn(browser: Browser, page: Page): Promise<void> {
  const recorded = record(browser, page);
  try {
    await withFixturePreview(GROUP, ["plantuml-refused.md"], async () => {
      await waitForState("the four diagrams to say why they are not drawn", () => failures(page, PLANTUML),
        (found) => found.length === 4 && found.every((each) => each.state === "unavailable" || each.state === "error"), 60_000);
      const found = await failures(page, PLANTUML);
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
      const sources = await shownSources(page);
      assert.equal(sources.length, 4, "each diagram shows its source");
      for (const [index, words] of ["Person(user", "from a URL", "at the end", "<:smile:>"].entries()) {
        assert.ok(sources[index]!.includes(words), `source ${index + 1} lacks ${words}`);
      }
      assert.deepEqual(recorded.outside(), [], "the page asked for something outside its files");
    }, { "huge.puml": HUGE_SOURCE });
  } finally {
    recorded.stop();
  }
}

/** A start of Java: how many ran at once, and how it ended and what it wrote, once it did. */
type JavaStart = { -readonly [Key in keyof ProgramOutcome]: ProgramOutcome[Key] } & { atOnce: number };

/** Every program the window starts from now on whose command is Java. */
function recordJavaStarts(): { starts: JavaStart[]; stop(): void } {
  const starts: JavaStart[] = [];
  const original = childProcess.spawn;
  let running = 0;
  // The bundle reads `spawn` from the module at each start.
  childProcess.spawn = ((...parameters: unknown[]) => {
    const child = (original as (...values: unknown[]) => childProcess.ChildProcess)(...parameters);
    const command = String(parameters[0]);
    if (/java(?:\.exe)?$/iu.test(command)) {
      running += 1;
      const start: JavaStart = {
        command, args: (parameters[1] as string[]).map(String), atOnce: running, status: null, stdout: "", stderr: "",
      };
      starts.push(start);
      child.stdout?.on("data", (chunk) => { start.stdout = `${start.stdout}${String(chunk)}`.slice(0, 500); });
      child.stderr?.on("data", (chunk) => { start.stderr = `${start.stderr}${String(chunk)}`.slice(0, 2_000); });
      child.once("error", (error) => { start.error = error.message; });
      child.once("close", (status, signal) => {
        running -= 1;
        Object.assign(start, { status, signal });
      });
    }
    return child;
  }) as typeof childProcess.spawn;
  return { starts, stop: () => { childProcess.spawn = original; } };
}

/** Path "draw PlantUML with a local JAR": the user's two settings, and one Java run per diagram. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-003#S1
async function drawsPlantUmlWithTheJar(page: Page): Promise<void> {
  const jar = findPlantUmlJar();
  if ("missing" in jar) {
    if (process.env.CI) assert.fail(jar.missing);
    console.log(`SKIPPED diag-003-s1: ${jar.missing}`);
    return;
  }
  console.log(`diag-003-s1: java ${jar.java}, JAR ${jar.jar}, version ${jar.version}`);
  const settings = () => vscode.workspace.getConfiguration(SETTINGS);
  await withFixturePreview(GROUP, ["plantuml-jar.md"], async () => {
    const builtIn = await drawn(page, PLANTUML, 3);
    assert.equal(await count(page, `${PLANTUML}[data-plantuml-engine="builtin"]`), 3);
    const recorded = recordJavaStarts();
    try {
      await settings().update("jarPath", jar.jar, vscode.ConfigurationTarget.Global);
      await settings().update("useJar", true, vscode.ConfigurationTarget.Global);
      // The host's drawings carry no mark of the built-in engine.
      await waitForState("the preview to leave the built-in engine",
        () => count(page, `${PLANTUML}:not([data-plantuml-engine]) img`), (images) => images === 3, 60_000);
      const fromJar = await drawn(page, PLANTUML, 3);
      for (const [index, word] of ["One", "Two", "Three"].entries()) {
        assert.match(fromJar[index]!.text, new RegExp(`Jar${word}Caller`, "u"),
          `picture ${index + 1} is not its diagram's, it reads: ${fromJar[index]!.text.slice(0, 200)}`);
        assert.notEqual(fromJar[index]!.source, builtIn[index]!.source, `picture ${index + 1} is still the built-in engine's`);
      }
      assert.equal(recorded.starts.length, 3, "one start of Java per diagram");
      for (const start of recorded.starts) {
        assert.ok(startsJarHeadless(start.args, jar.jar),
          `not a headless start of ${jar.jar}: ${start.command} ${start.args.join(" ")}`);
        assert.ok(start.atOnce <= 2, `${start.atOnce} programs at once`);
      }
    } catch (error) {
      const said = await failures(page, PLANTUML);
      throw new Error(`${(error as Error).message}\nThe diagrams say: ${JSON.stringify(said)}\n`
        + recorded.starts.map(describeRun).join("\n"), { cause: error });
    } finally {
      console.log(`diag-003-s1: ${recorded.starts.length} starts, `
        + `at once: ${recorded.starts.map((start) => start.atOnce).join(", ")}`);
      recorded.stop();
      await settings().update("useJar", undefined, vscode.ConfigurationTarget.Global);
      await settings().update("jarPath", undefined, vscode.ConfigurationTarget.Global);
    }
  });
}

/** Path "include a file in a PlantUML diagram": the picture follows the file. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-004#S1
async function followsAnIncludedFile(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["plantuml-include.md", "shared.puml"], async (document) => {
    await drawn(page, PLANTUML, 1, ([picture]) => picture!.text.includes("text of the included file"));
    writeBeside(document, "shared.puml", "Alice -> Bob: the file was rewritten\n");
    await drawn(page, PLANTUML, 1, ([picture]) =>
      picture!.text.includes("the file was rewritten") && !picture!.text.includes("text of the included file"));
  });
}

/** Path "draw PlantUML files": a `{uml}` directive and an image link name them. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-004#S2
async function drawsPlantUmlFiles(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["plantuml-files.md", "sequence.puml", "classes.puml"], async () => {
    const found = await drawn(page, PLANTUML, 2);
    assert.match(found[0]!.text, /from the sequence file/u);
    assert.match(found[1]!.text, /ClassFromTheFile/u);
  });
}

/** Path "show SVG pictures": inline, inert, in the theme's colours, and editable by a click. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-005#S2
async function showsSvgPicturesInline(browser: Browser, page: Page): Promise<void> {
  const recorded = record(browser, page);
  try {
    await withFixturePreview(GROUP, ["svg.md"], async () => {
      const picture = ".myst-svg-figure svg";
      await waitForState("the two pictures", () => count(page, picture), (found) => found === 2);
      assert.equal(await count(page, ".myst-svg-figure :is(script, image)"), 0);
      assert.equal(await inFrame(page, (frame) =>
        frame.evaluate(() => String((window as unknown as { hostileRan?: unknown }).hostileRan))), "undefined");
      assert.deepEqual(recorded.outside(), [], "the page asked for something outside its files");

      // The fill of each picture's text, and the colour its figure takes from the theme for text. The
      // window's VS Code theme is the machine's, so no lightness of it is assumed.
      const colours = (): Promise<Array<{ fill: string; theme: string }>> =>
        inFrame(page, (frame) => frame.locator(`${CONTENT} ${picture} text`).evaluateAll((texts) => texts.map((text) =>
          ({ fill: getComputedStyle(text).fill, theme: getComputedStyle(text.closest("figure")!).color }))));
      const host = vscode.workspace.getConfiguration("workbench").get<string>("colorTheme");
      let shown = await waitForState(`the pictures in the text colour of the "${host}" theme`, colours,
        (found) => found.length === 2 && found.every(({ fill, theme }) => fill === theme));
      // The button selects the palettes of Studio, whose text is light on dark and dark on light.
      for (let themes = 0; themes < 2; themes += 1) {
        await changeTheme(page);
        const dark = await isDark(page);
        const before = shown;
        shown = await waitForState(`the pictures in the text colour of the ${dark ? "dark" : "light"} palette, under "${host}"`,
          colours, (found) => found.length === 2 && found.every(({ fill, theme }, index) => fill === theme
            && fill !== before[index]!.fill && (dark ? luminanceOf(fill) > 0.5 : luminanceOf(fill) < 0.3)));
      }

      await setEditMode(page, true);
      for (const [index, label] of ["From a fence", "From raw markup"].entries()) {
        await inFrame(page, (frame) => frame.locator(`${CONTENT} ${picture}`).nth(index).click());
        await waitForState("the editor of the block", () => count(page, EDITOR), (editors) => editors === 1);
        assert.match(await inFrame(page, (frame) => frame.locator(EDITOR).inputValue()),
          new RegExp(`aria-label="${label}"`, "u"));
        await page.keyboard.press("Escape");
        await waitForState("the editor to close", () => count(page, EDITOR), (editors) => editors === 0);
      }
    });
  } finally {
    recorded.stop();
  }
}

/** Path "draw Excalidraw scenes": with their fonts, and again on a new theme or scene. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-006#S1
async function drawsExcalidrawScenes(browser: Browser, page: Page): Promise<void> {
  const recorded = record(browser, page);
  try {
    await withFixturePreview(GROUP, ["excalidraw.md"], async (document) => {
      const first = await drawn(page, EXCALIDRAW, 2);
      assert.match(first[0]!.text, /Write, then review/u);
      assert.match(first[1]!.text, /Then merge/u);
      for (const picture of first) assert.match(markupOf(picture), /@font-face[^}]*url\(\s*["']?data:/u, "a picture lacks its font");

      await changeTheme(page);
      assert.match((await drawnAgain(page, EXCALIDRAW, first))[0]!.text, /Write, then review/u);
      await replaceInDocument(document, "Write, then review", "Write, then ship");
      await drawn(page, EXCALIDRAW, 2, ([picture]) => picture!.text.includes("Write, then ship"));

      assert.deepEqual(recorded.workers, [], "a worker was started");
      assert.deepEqual(recorded.violations, [], "the page broke its policy");
      assert.deepEqual(recorded.outside(), [], "the page asked for something outside its files");
      await recorded.prove();
    });
  } finally {
    recorded.stop();
  }
}

/** Path "draw Excalidraw files": in the theme's colours, inside a link to the file. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-006#S2
async function drawsExcalidrawFiles(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["excalidraw-file.md", "scene.excalidraw"], async () => {
    const first = await drawn(page, EXCALIDRAW, 2);
    for (const picture of first) assert.match(picture.text, /Kept in a file/u);
    await waitForState("each drawing inside a link to the file",
      () => count(page, `a.myst-diagram-file[data-sphinx-preview-navigation="scene.excalidraw"] > ${EXCALIDRAW}`), (linked) => linked === 2);
    // In the theme's colours, whichever the window starts in: the file's own on a light page, turned
    // over on a dark one.
    const startsDark = await isDark(page);
    for (const picture of first) {
      assert.deepEqual(excalidrawLook(picture), { fileFill: true, turnedForDark: startsDark, fonts: true });
    }
    await changeTheme(page);
    for (const picture of await drawnAgain(page, EXCALIDRAW, first)) {
      assert.deepEqual(excalidrawLook(picture), { fileFill: true, turnedForDark: !startsDark, fonts: true });
    }
  });
}

/** Path "draw diagram files": as figures that follow the files that change or appear. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-007#S1
async function drawsDiagramFiles(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["diagram-files.md", "flow.mmd", "greeting.puml"], async (document) => {
    await drawn(page, MERMAID, 1, ([picture]) => picture!.text.includes("Client"));
    await drawn(page, PLANTUML, 1, ([picture]) => picture!.text.includes("welcome"));
    assert.equal(await count(page, "figure.myst-diagram-figure"), 2, "each file is a figure");
    assert.deepEqual(await inFrame(page, (frame) => frame.locator(`${CONTENT} .myst-diagram-file-message`).allTextContents()),
      ["Mermaid file not found: later.mmd."]);

    writeBeside(document, "flow.mmd", "flowchart LR\n  A[Browser] --> B[Server]\n");
    await drawn(page, MERMAID, 1, ([picture]) => picture!.text.includes("Browser"));
    // Once the change is drawn, so that the render of the appearance is its own.
    writeBeside(document, "later.mmd", "flowchart LR\n  C[Late] --> D[Arrival]\n");
    await drawn(page, MERMAID, 2, ([first, third]) => first!.text.includes("Browser") && third!.text.includes("Late"));
    assert.equal(await count(page, ".myst-diagram-file-message"), 0);
  });
}

/** Path "set the options of a diagram directive": the page shows each of them. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-007#S2
async function showsTheOptionsOfADiagram(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["diagram-options.md", "flow.mmd", "pages.drawio"], async (document) => {
    await drawn(page, MERMAID, 1);
    await drawn(page, DRAWIO, 1, ([picture]) => picture!.text.includes("OverviewStart"));
    await replaceInDocument(document, "```{mermaid} flow.mmd\n```", [
      "```{mermaid} flow.mmd", ":alt: A client asks a server", ":width: 50%", ":align: right",
      ":caption: The flow of a request", ":label: request-flow", "```",
    ].join("\n"));
    await replaceInDocument(document, "```{drawio} pages.drawio\n```", "```{drawio} pages.drawio\n:page: Flow\n```");
    await drawn(page, DRAWIO, 1, ([picture]) =>
      picture!.text.includes("FlowBegin") && !picture!.text.includes("OverviewStart"));
    await waitForState("the caption", () => count(page, "figure.myst-mermaid-figure figcaption"), (found) => found === 1);
    await drawn(page, MERMAID, 1);

    await inFrame(page, async (frame) => {
      const figure = frame.locator(`${CONTENT} figure.myst-mermaid-figure`);
      assert.match(await figure.locator("figcaption").textContent() ?? "", /The flow of a request/u);
      assert.equal(await figure.locator("img").getAttribute("alt"), "A client asks a server");
      assert.equal(await frame.locator("#request-flow").count(), 1, "the label is an anchor of the page");
    });
    const shape = await inFrame(page, (frame) => frame.evaluate(readFigureShape, "figure.myst-mermaid-figure"));
    assert.equal(shape.float, "right");
    assert.ok(Math.abs(shape.figure - shape.column / 2) <= 2, `not half the column: ${JSON.stringify(shape)}`);
    assert.ok(Math.abs(shape.picture - shape.figure) <= 2, `the picture does not fill it: ${JSON.stringify(shape)}`);
  });
}

/** The labels of the open editor tabs. */
const openTabs = (): string[] => vscode.window.tabGroups.all.flatMap((group) => group.tabs.map((tab) => tab.label));

/** Path "click a diagram": the file opens in reading mode, the source editor of the block in edit mode. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-007#S3
async function opensWhatADiagramComesFrom(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["diagram-click.md", "flow.mmd"], async () => {
    await drawn(page, MERMAID, 1);
    assert.ok(!openTabs().includes("flow.mmd"), "the diagram file is open before the click");
    // On an element, here the arrow at the centre: it offers a comment, and the file stays closed.
    await inFrame(page, async (frame) => {
      const picture = frame.locator(`${CONTENT} ${MERMAID} img`);
      await picture.hover();
      await frame.locator("[data-okf-comment-pick-outline]").first().waitFor();
      await picture.click();
      await frame.locator("button[data-okf-comment-create=\"element\"]").waitFor();
    });
    assert.ok(!openTabs().includes("flow.mmd"), "a click on an element opened the file");

    // Beside every element: the corner of the drawing is its margin.
    await inFrame(page, (frame) => frame.locator(`${CONTENT} ${MERMAID} img`).click({ position: { x: 3, y: 3 } }));
    await waitForState("the diagram file to open", openTabs, (tabs) => tabs.includes("flow.mmd"));
    const tabs = openTabs();

    await setEditMode(page, true);
    await inFrame(page, (frame) => frame.locator(`${CONTENT} ${MERMAID} img`).click());
    await waitForState("the editor of the block", () => count(page, EDITOR), (editors) => editors === 1);
    assert.equal((await inFrame(page, (frame) => frame.locator(EDITOR).inputValue())).trim(), "```{mermaid} flow.mmd\n```");
    assert.deepEqual(openTabs(), tabs, "a click in edit mode opened a tab");
  });
  await setEditMode(page, false);
  await opensWhatAPlantUmlFileComesFrom(page);
}

/** The same path with a PlantUML diagram kept in a `.puml` file, in reading mode. */
async function opensWhatAPlantUmlFileComesFrom(page: Page): Promise<void> {
  await withPreviewOf(GROUP, {
    "puml-click.md": "# Click\n\n```{uml} parts.puml\n```\n",
    "parts.puml": "@startuml\n[Web] --> [Renderer of the pages]\n@enduml\n",
  }, "puml-click.md", async () => {
    await drawn(page, PLANTUML, 1);
    assert.ok(!openTabs().includes("parts.puml"), "the diagram file is open before the click");
    await inFrame(page, async (frame) => {
      const picture = frame.locator(`${CONTENT} ${PLANTUML} img`);
      await picture.hover();
      await frame.locator("[data-okf-comment-pick-outline]").first().waitFor();
      await picture.click();
      await frame.locator("button[data-okf-comment-create=\"element\"]").waitFor();
    });
    assert.ok(!openTabs().includes("parts.puml"), "a click on an element opened the file");

    await inFrame(page, (frame) => frame.locator(`${CONTENT} ${PLANTUML} img`).click({ position: { x: 3, y: 3 } }));
    await waitForState("the diagram file to open", openTabs, (tabs) => tabs.includes("parts.puml"));
  });
}

/** Path "draw draw.io diagrams": from the bundled shapes, running nothing, following theme and text. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-008#S1
async function drawsDrawioDiagrams(browser: Browser, page: Page): Promise<void> {
  const recorded = record(browser, page);
  try {
    await withFixturePreview(GROUP, ["drawio.md", "box.drawio"], async (document) => {
      const first = await drawn(page, DRAWIO, 4);
      for (const [index, words] of [/FenceStart.*Sure\?/su, /BodyBox/u, /FileBox/u, /FileBox/u].entries()) {
        assert.match(first[index]!.text, words, `diagram ${index + 1}`);
      }
      // The decision is a shape of the bundled library: without it, the cell is a rectangle and no path.
      assert.match(markupOf(first[0]!), /<path\b/u);
      assert.doesNotMatch(markupOf(first[0]!), /<script|\sonerror=/u);
      assert.equal(await inFrame(page, (frame) =>
        frame.evaluate(() => String((window as unknown as { hostileRan?: unknown }).hostileRan))), "undefined");

      await changeTheme(page);
      await drawnAgain(page, DRAWIO, first);
      await replaceInDocument(document, "FenceStart", "FenceOther");
      await drawn(page, DRAWIO, 4, ([picture]) => picture!.text.includes("FenceOther"));

      assert.deepEqual(recorded.workers, [], "a worker was started");
      assert.deepEqual(recorded.violations, [], "the page broke its policy");
      assert.deepEqual(recorded.outside(), [], "the page asked for something outside its files");
      await recorded.prove();
    });
  } finally {
    recorded.stop();
  }
}

/** Path "choose a page of a draw.io file": each diagram shows the page it asks for. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-008#S2
async function showsTheAskedPage(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["drawio-pages.md", "pages.drawio"], async () => {
    const found = await drawn(page, DRAWIO, 3);
    const pages = ["OverviewStart", "FlowBegin", "NetworkNode"];
    for (const [index, picture] of found.entries()) {
      assert.deepEqual(pages.filter((words) => picture.text.includes(words)), [pages[index]], `diagram ${index + 1}`);
    }
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  const paths: ReadonlyArray<readonly [string, () => Promise<void>]> = [
    ["diag-001-s1-mermaid-action", () => addsAMermaidDiagram(page)],
    ["diag-001-s2-mermaid-mistake", () => showsAMermaidMistake(page)],
    ["diag-002-s1-plantuml-built-in", () => drawsPlantUmlWithTheBuiltInEngine(page)],
    ["diag-002-s2-plantuml-refused", () => showsWhyPlantUmlIsNotDrawn(browser, page)],
    ["diag-003-s1-plantuml-jar", () => drawsPlantUmlWithTheJar(page)],
    ["diag-004-s1-plantuml-include", () => followsAnIncludedFile(page)],
    ["diag-004-s2-plantuml-files", () => drawsPlantUmlFiles(page)],
    ["diag-005-s2-svg", () => showsSvgPicturesInline(browser, page)],
    ["diag-006-s1-excalidraw-scenes", () => drawsExcalidrawScenes(browser, page)],
    ["diag-006-s2-excalidraw-files", () => drawsExcalidrawFiles(page)],
    ["diag-007-s1-diagram-files", () => drawsDiagramFiles(page)],
    ["diag-007-s2-diagram-options", () => showsTheOptionsOfADiagram(page)],
    ["diag-007-s3-diagram-click", () => opensWhatADiagramComesFrom(page)],
    ["diag-008-s1-drawio-diagrams", () => drawsDrawioDiagrams(browser, page)],
    ["diag-008-s2-drawio-pages", () => showsTheAskedPage(page)],
  ];
  const failed: string[] = [];
  try {
    for (const [name, walk] of paths) {
      try {
        // Each path starts from the same workspace choices, whatever the one before chose.
        await pinStoredWorkspaceChoices();
        await step(name, walk);
      } catch (error) {
        console.error(`PATH FAILED: ${name}`, error);
        failed.push(`${name}: ${String(error).slice(0, 300)}`);
      }
    }
    assert.deepEqual(failed, [], "paths of the diagram use cases failed");
  } finally {
    await browser.close();
  }
}
