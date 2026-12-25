/**
 * Requirement test of the Excalidraw figures in a real page (headless Chromium, the shipped drawer
 * bundle, the page's own stylesheet and policy): the look follows the page's theme and comes back from
 * the cache, a scene that cannot be drawn leaves the figure in the error state with its source shown,
 * a drawer that never comes leaves it unavailable, and the drawn picture fills a floated figure.
 * Skipped, with a message, when no Chromium starts.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { build } from "esbuild";
import type { Page } from "playwright-core";

import { openPreviewPage } from "./chartPage";
import { EXCALIFONT, sampleScene, sceneText, textElement } from "./excalidrawScenes";
import { withPageState } from "./pageWait";

const SKIP = "no Chromium can start here (run `just dev` to install it)";
type Opened = NonNullable<Awaited<ReturnType<typeof openPreviewPage>>>;

const fence = (scene: string): string => `\`\`\`excalidraw\n${scene}\n\`\`\`\n`;

const stateCount = (page: Page, state: string, count: number): Promise<unknown> => withPageState(page, page.waitForFunction(
  ({ wanted, expected }) => document.querySelectorAll(`.myst-excalidraw-diagram[data-render-state="${wanted}"]`).length === expected,
  { wanted: state, expected: count }, { timeout: 60_000 }));

const firstSvg = (page: Page): Promise<string> => page.evaluate(() => {
  const image = document.querySelector<HTMLImageElement>(".myst-excalidraw-diagram > img")!;
  return decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1));
});

async function withPage(
  t: TestContext, markdown: string, themeId: string, mode: string | undefined,
  options: Parameters<typeof openPreviewPage>[5], run: (opened: Opened) => Promise<void>,
): Promise<void> {
  const opened = await openPreviewPage(markdown, {}, themeId, mode, "excalidraw", { pageRuntime: true, ...options });
  if (!opened) {
    t.skip(SKIP);
    return;
  }
  try {
    await run(opened);
  } finally {
    await opened.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-031#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-031#S2
test("a drawing follows the page's theme, is transparent, and a return to the first theme shows the first picture again", async (t) => {
  await withPage(t, fence(sampleScene()), "light", "cream", {}, async ({ page, problems }) => {
    await stateCount(page, "rendered", 1);
    const light = await firstSvg(page);
    assert.doesNotMatch(light, /filter=/u, "the light look has no inversion filter");
    assert.doesNotMatch(light, /<rect x="0" y="0"/u, "no background rectangle: the picture is transparent");

    await page.evaluate(() => document.body.style.setProperty("background-color", "#1f1f1f"));
    await page.waitForFunction(() => /filter=/u.test(decodeURIComponent((document.querySelector<HTMLImageElement>(".myst-excalidraw-diagram > img")?.src ?? ""))), undefined, { timeout: 30_000 });
    const dark = await firstSvg(page);
    assert.match(dark, /filter="invert\(\d+%\) hue-rotate\(180deg\)"/u, "the dark look is Excalidraw's own inversion");
    assert.doesNotMatch(dark, /<rect x="0" y="0"/u, "the dark picture is transparent too");

    await page.evaluate(() => document.body.style.setProperty("background-color", "#ffffff"));
    await page.waitForFunction(() => !/filter=/u.test(decodeURIComponent((document.querySelector<HTMLImageElement>(".myst-excalidraw-diagram > img")?.src ?? ""))), undefined, { timeout: 30_000 });
    assert.equal(await firstSvg(page), light, "the light picture comes back unchanged");
    assert.deepEqual(problems, []);
  });
});

interface Failing {
  readonly name: string;
  readonly source: string;
  readonly reason: RegExp;
}

const FAILING: readonly Failing[] = [
  { name: "text that is not JSON", source: "{not json", reason: /not valid JSON/u },
  { name: "JSON that is not an object", source: "[1, 2]", reason: /the JSON is not an object/u },
  { name: "an object of another type", source: JSON.stringify({ type: "mermaid", elements: [] }), reason: /"type" is "mermaid", not "excalidraw"/u },
  { name: "an object with no elements list", source: JSON.stringify({ type: "excalidraw" }), reason: /no "elements" list/u },
  { name: "a scene with no element", source: sceneText([]), reason: /The Excalidraw drawing is empty\./u },
  { name: "a scene whose only elements are deleted", source: sceneText([{ ...textElement({ text: "x", fontFamily: EXCALIFONT, y: 0 }), isDeleted: true }]), reason: /The Excalidraw drawing is empty\./u },
];

// @tests_req SwRS-MDOKFSTUDIO-DIAG-032#S1
test("a scene that cannot be drawn leaves its figure in the error state with the reason and the source shown, beside one that is drawn", async (t) => {
  const markdown = [...FAILING.map((failing) => fence(failing.source)), fence(sampleScene())].join("\n");
  await withPage(t, markdown, "light", "cream", {}, async ({ page, problems }) => {
    await stateCount(page, "error", FAILING.length);
    await stateCount(page, "rendered", 1);
    const figures = await page.evaluate(() => [...document.querySelectorAll(".myst-excalidraw-figure")].map((figure) => {
      const source = figure.querySelector<HTMLElement>(":scope > details.myst-diagram-source")!;
      const diagram = figure.querySelector(".myst-excalidraw-diagram")!;
      return {
        state: diagram.getAttribute("data-render-state"),
        message: diagram.querySelector(".myst-diagram-error > p")?.textContent ?? "",
        reason: diagram.querySelector(".myst-diagram-error pre")?.textContent ?? "",
        sourceDisplay: window.getComputedStyle(source).display,
        sourceHasText: (source.querySelector("pre")?.textContent ?? "").length > 0,
        pictures: diagram.querySelectorAll("img").length,
      };
    }));
    assert.equal(figures.length, FAILING.length + 1);
    FAILING.forEach((failing, index) => {
      const figure = figures[index]!;
      assert.equal(figure.state, "error", failing.name);
      assert.equal(figure.message, "Unable to render Excalidraw diagram. Its source remains available below.", failing.name);
      assert.match(figure.reason, failing.reason, failing.name);
      assert.equal(figure.sourceDisplay, "block", `${failing.name}: the source is shown`);
      assert.equal(figure.sourceHasText, true, `${failing.name}: the source panel holds the text`);
      assert.equal(figure.pictures, 0, `${failing.name}: no picture`);
    });
    const drawn = figures[FAILING.length]!;
    assert.equal(drawn.state, "rendered");
    assert.equal(drawn.sourceDisplay, "none", "a drawn figure keeps its source folded away");
    assert.equal(drawn.pictures, 1);
    assert.deepEqual(problems, [], "a refused scene is a figure state, not a console error");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-029#S1
test("the fence example of the writing skill and of the user guide really draws", async (t) => {
  const root = path.resolve(__dirname, "../../..");
  for (const file of ["skills/writing-for-markdown-okf-schema-studio/references/examples.md", "docs/user/excalidraw.md"]) {
    const example = /^```excalidraw\r?\n([\s\S]*?)\r?\n```$/mu.exec(fs.readFileSync(path.join(root, file), "utf8"))?.[1];
    assert.ok(example, `${file} holds an excalidraw fence`);
    await withPage(t, fence(example), "light", "cream", {}, async ({ page }) => {
      await stateCount(page, "rendered", 1);
      assert.match(await firstSvg(page), /Review/u, `${file}: the drawn scene shows its text`);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-032#S1
test("an Excalidraw file that cannot be drawn shows its error, and its source panel is shown after the link of the file", async (t) => {
  const files = { "drawings/bad.excalidraw": "{not json", "drawings/good.excalidraw": sampleScene() };
  const markdown = ["```{excalidraw} drawings/bad.excalidraw", "```", "", "```{excalidraw} drawings/good.excalidraw", "```", ""].join("\n");
  const opened = await openPreviewPage(markdown, files, "light", "cream", "excalidraw", { pageRuntime: true });
  if (!opened) {
    t.skip(SKIP);
    return;
  }
  try {
    const { page, problems } = opened;
    await stateCount(page, "error", 1);
    await stateCount(page, "rendered", 1);
    const figures = await page.evaluate(() => [...document.querySelectorAll(".myst-excalidraw-figure")].map((figure) => {
      const source = figure.querySelector<HTMLElement>(":scope > details.myst-diagram-source")!;
      return {
        state: figure.querySelector(".myst-excalidraw-diagram")!.getAttribute("data-render-state"),
        linked: figure.querySelectorAll(":scope > a.myst-diagram-file > .myst-excalidraw-diagram").length,
        sourceDisplay: window.getComputedStyle(source).display,
        sourceText: source.querySelector("pre")?.textContent ?? "",
      };
    }));
    assert.deepEqual(figures.map((figure) => [figure.state, figure.linked]), [["error", 1], ["rendered", 1]], "both drawings of a file sit inside the link of their file");
    assert.equal(figures[0]!.sourceDisplay, "block", "the source of the file that cannot be drawn is shown");
    assert.equal(figures[0]!.sourceText, "{not json", "the source panel holds the text of the file");
    assert.equal(figures[1]!.sourceDisplay, "none", "the drawn file keeps its source folded away");
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-032#S1
test("a scene the engine throws on is an error figure, and the figures after it are still drawn", async (t) => {
  const broken = JSON.stringify({ type: "excalidraw", version: 2, elements: [null], appState: {}, files: {} });
  await withPage(t, [fence(broken), fence(sampleScene())].join("\n"), "light", "cream", {}, async ({ page }) => {
    await stateCount(page, "error", 1);
    await stateCount(page, "rendered", 1);
    const states = await page.evaluate(() => [...document.querySelectorAll(".myst-excalidraw-diagram")].map((diagram) => diagram.getAttribute("data-render-state")));
    assert.deepEqual(states, ["error", "rendered"]);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-032#S2
test("when the drawer script is missing, empty or not served, the figure is unavailable with its source shown", async (t) => {
  for (const drawerScript of ["missing", "empty", "not-served"] as const) {
    await withPage(t, fence(sampleScene()), "light", "cream", { drawerScript }, async ({ page }) => {
      await stateCount(page, "unavailable", 1);
      const shown = await page.evaluate(() => {
        const figure = document.querySelector(".myst-excalidraw-figure")!;
        return {
          message: figure.querySelector(".myst-diagram-error > p")?.textContent ?? "",
          sourceDisplay: window.getComputedStyle(figure.querySelector<HTMLElement>(":scope > details.myst-diagram-source")!).display,
        };
      });
      assert.equal(shown.message, "The Excalidraw renderer is not available. Its source remains available below.", drawerScript);
      assert.equal(shown.sourceDisplay, "block", `${drawerScript}: the source is shown`);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S3
test("a floated Excalidraw figure takes its :width: and the picture fills it", async (t) => {
  const markdown = ["```{excalidraw}", ":align: right", ":width: 40%", "", sampleScene(), "```", "", "A paragraph that wraps around the figure."].join("\n");
  await withPage(t, markdown, "light", "cream", {}, async ({ page }) => {
    await stateCount(page, "rendered", 1);
    const sizes = await page.evaluate(() => {
      const figure = document.querySelector<HTMLElement>(".myst-excalidraw-figure")!;
      const image = figure.querySelector<HTMLImageElement>(".myst-excalidraw-diagram > img")!;
      const parent = window.getComputedStyle(figure.parentElement!);
      return {
        figure: figure.getBoundingClientRect().width, image: image.getBoundingClientRect().width,
        content: figure.parentElement!.clientWidth - parseFloat(parent.paddingLeft) - parseFloat(parent.paddingRight),
        float: window.getComputedStyle(figure).float,
      };
    });
    assert.equal(sizes.float, "right");
    assert.ok(Math.abs(sizes.figure - sizes.content * 0.4) <= 2, `the figure is 40% wide (${sizes.figure} of ${sizes.content})`);
    assert.ok(Math.abs(sizes.image - sizes.figure) <= 2, `the picture fills the figure (${sizes.image} in ${sizes.figure})`);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-030#S2
test("the page's own FontFace and setAttribute are back after a drawing, an overlapping one and a drawing that throws", async (t) => {
  await withPage(t, "A page.\n", "light", "cream", {}, async ({ page }) => {
    const bundled = await build({
      stdin: { contents: 'import { underPagePolicy } from "./src/page/modules/excalidrawPlatform"; globalThis.__under = underPagePolicy;', resolveDir: path.resolve(__dirname, "../.."), loader: "ts" },
      bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
    });
    await page.evaluate(bundled.outputFiles[0]!.text);
    const seen = await page.evaluate(async () => {
      const under = (globalThis as unknown as { __under: <T>(build: () => Promise<T>) => Promise<T> }).__under;
      const native = (value: unknown): boolean => /\[native code\]/u.test(String(value));
      const pause = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 20); });
      const snapshot = (): { fontFace: boolean; setAttribute: boolean } => ({ fontFace: native(window.FontFace), setAttribute: native(Element.prototype.setAttribute) });
      const before = snapshot();
      const inside: Array<{ fontFace: boolean; setAttribute: boolean }> = [];
      const style = document.createElementNS("http://www.w3.org/2000/svg", "text");
      const first = under(async () => { await pause(); inside.push(snapshot()); style.setAttribute("style", "white-space: pre;"); await pause(); });
      const second = under(async () => { await pause(); await pause(); await pause(); inside.push(snapshot()); });
      await first;
      const afterFirst = snapshot();
      await second;
      const afterBoth = snapshot();
      const failure = await under(async () => { throw new Error("boom"); }).catch((error: Error) => error.message);
      const afterFailure = snapshot();
      const created = new FontFace("x", "local(Arial)");
      return { before, inside, afterFirst, afterBoth, afterFailure, failure, style: style.getAttribute("style"), realFace: created instanceof FontFace && typeof created.load === "function" };
    });
    assert.deepEqual(seen.before, { fontFace: true, setAttribute: true }, "the page starts with the browser's own functions");
    assert.deepEqual(seen.inside, [{ fontFace: false, setAttribute: false }, { fontFace: false, setAttribute: false }], "during a drawing the package gets the harmless ones");
    assert.deepEqual(seen.afterFirst, { fontFace: false, setAttribute: false }, "while a second drawing runs they stay");
    assert.deepEqual(seen.afterBoth, { fontFace: true, setAttribute: true }, "after the last drawing the page's own are back");
    assert.deepEqual(seen.afterFailure, { fontFace: true, setAttribute: true }, "and after a drawing that throws");
    assert.equal(seen.failure, "boom", "the error of the drawing comes through");
    assert.equal(seen.style, "white-space: pre;", "a style set during a drawing is the same attribute");
    assert.equal(seen.realFace, true, "the page can make real font faces again");
  });
});
