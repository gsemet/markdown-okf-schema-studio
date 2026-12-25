/**
 * Requirement test of the draw.io figures in a real page (headless Chromium, the shipped drawer
 * bundle with the vendored viewer, the page's own stylesheet and policy): the page a figure shows
 * (the first, by name, by number), a compressed page, the look that follows the page's theme and
 * comes back from the cache, a file that cannot be drawn leaving the figure in the error state with
 * its source shown (one test per case), and a drawer that never comes leaving it unavailable.
 * Skipped, with a message, when no Chromium starts.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { openPreviewPage } from "./chartPage";
import {
  COMPRESSED_FILE, EMPTY_PAGE_FILE, file, model, page as pageOf, PAGES_FILE, THEME_AUTO_FILE, TWO_BOXES, vertex,
} from "./drawioScenes";
import { withPageState } from "./pageWait";

const SKIP = "no Chromium can start here (run `just dev` to install it)";
type Opened = NonNullable<Awaited<ReturnType<typeof openPreviewPage>>>;

const stateCount = (page: Page, state: string, count: number): Promise<unknown> => withPageState(page, page.waitForFunction(
  ({ wanted, expected }) => document.querySelectorAll(`.myst-drawio-diagram[data-render-state="${wanted}"]`).length === expected,
  { wanted: state, expected: count }, { timeout: 60_000 }));

const svgOf = (page: Page, index = 0): Promise<string> => page.evaluate((position) => {
  const image = document.querySelectorAll<HTMLImageElement>(".myst-drawio-diagram > img")[position]!;
  return decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1));
}, index);

async function withPage(
  t: TestContext, markdown: string, files: Readonly<Record<string, string>>, mode: string | undefined,
  options: Parameters<typeof openPreviewPage>[5], run: (opened: Opened) => Promise<void>,
  themeId = "light",
): Promise<void> {
  const opened = await openPreviewPage(markdown, files, themeId, mode, "drawio", { pageRuntime: true, ...options });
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

/** The viewer gives each drawing a random id; two drawings of one page differ only by it. */
const sameId = (svg: string): string => svg.replaceAll(/ge-svg-[\w-]+/gu, "ge-svg");

const directive = (target: string, options: readonly string[] = []): string =>
  ["```{drawio} " + target, ...options, "```", ""].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-040#S1
test("a figure shows the first page, the page named by :page: or the page of that number, each drawn natively as an image", async (t) => {
  const markdown = [
    directive("pages.drawio"),
    directive("pages.drawio", [":page: Flow"]),
    directive("pages.drawio", [":page: 3"]),
    directive("pages.drawio", [":page: Network"]),
  ].join("\n");
  await withPage(t, markdown, { "pages.drawio": PAGES_FILE }, "cream", {}, async ({ page, problems }) => {
    await stateCount(page, "rendered", 4);
    const [first, byName, byNumber, byNameAgain] = await Promise.all([0, 1, 2, 3].map((index) => svgOf(page, index)));
    assert.match(first!, /Start/u, "no :page: shows the first page");
    assert.doesNotMatch(first!, /Begin|Router/u);
    assert.match(byName!, /Begin/u, ":page: by name");
    assert.doesNotMatch(byName!, /Start|Router/u);
    assert.match(byNumber!, /Router/u, ":page: by number");
    assert.equal(sameId(byNumber!), sameId(byNameAgain!), "a page by number and by name is the same drawing");
    assert.match(first!, /^<svg\b/u, "the drawing is a complete SVG document");
    assert.deepEqual(problems, [], "drawing runs nothing the page's policy refuses");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-040#S1
test("a page stored compressed (deflate and base64) is drawn like a plain one", async (t) => {
  await withPage(t, directive("c.drawio"), { "c.drawio": COMPRESSED_FILE }, "cream", {}, async ({ page, problems }) => {
    await stateCount(page, "rendered", 1);
    assert.match(await svgOf(page), /Start/u);
    assert.deepEqual(problems, []);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-040#S1
test("a bare mxGraphModel (a fence with no file around it) is drawn as one page", async (t) => {
  await withPage(t, `\`\`\`drawio\n${TWO_BOXES}\n\`\`\`\n`, {}, "cream", {}, async ({ page, problems }) => {
    await stateCount(page, "rendered", 1);
    assert.match(await svgOf(page), /End/u);
    assert.deepEqual(problems, []);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-027#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-039#S2
test("the drawing follows the page's theme and a return to the first theme shows the first picture again", async (t) => {
  await withPage(t, directive("t.drawio"), { "t.drawio": THEME_AUTO_FILE }, "cream", {}, async ({ page, problems }) => {
    await stateCount(page, "rendered", 1);
    const light = await svgOf(page);
    assert.doesNotMatch(light, /color-scheme:\s*dark/u, "the light look is not marked dark");
    assert.match(light, /color-scheme:\s*light/u, "the light look says so on its root");

    await page.evaluate(() => document.body.style.setProperty("background-color", "#1f1f1f"));
    await page.waitForFunction(
      () => /color-scheme(?::|%3A)\s*dark/u.test(decodeURIComponent(document.querySelector<HTMLImageElement>(".myst-drawio-diagram > img")?.src ?? "")),
      undefined, { timeout: 30_000 });
    assert.match(await svgOf(page), /color-scheme:\s*dark/u, "the dark look is marked dark");

    await page.evaluate(() => document.body.style.setProperty("background-color", "#ffffff"));
    await page.waitForFunction(
      () => !/color-scheme:\s*dark/u.test(decodeURIComponent(document.querySelector<HTMLImageElement>(".myst-drawio-diagram > img")?.src ?? "")),
      undefined, { timeout: 30_000 });
    assert.equal(sameId(await svgOf(page)), sameId(light), "the light picture comes back unchanged");
    assert.deepEqual(problems, []);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-039#S3
test("a background the file declares is not drawn: the picture is transparent in every theme", async (t) => {
  const painted = file(pageOf("Painted", model(vertex("a", "Boxed", "rounded=0;whiteSpace=wrap;html=1;", 40, 40), ' background="#ff00ff" pageColor="#ff00ff"')));
  await withPage(t, directive("p.drawio"), { "p.drawio": painted }, "cream", {}, async ({ page }) => {
    await stateCount(page, "rendered", 1);
    const svg = await svgOf(page);
    assert.match(svg, /Boxed/u);
    assert.doesNotMatch(svg, /#ff00ff|rgb\(255,\s*0,\s*255\)/iu, "no background colour of the file is in the picture");
  });
});

interface Failing {
  readonly name: string;
  readonly files: Readonly<Record<string, string>>;
  readonly options?: readonly string[];
  readonly reason: RegExp;
}

const BAD_COMPRESSED = '<mxfile><diagram name="Packed" id="p">this is not base64 data !!</diagram></mxfile>';

const FAILING: readonly Failing[] = [
  { name: "text that is not XML", files: { "f.drawio": "not xml at all" }, reason: /Not a draw\.io file: /u },
  { name: "XML that is not closed", files: { "f.drawio": "<mxfile><diagram name=\"A\">" }, reason: /Not a draw\.io file: .*not closed/u },
  { name: "an end tag that closes nothing", files: { "f.drawio": "<mxfile></diagram></mxfile>" }, reason: /Not a draw\.io file: the end tag <\/diagram> does not close <mxfile>\./u },
  { name: "XML of another root", files: { "f.drawio": "<svg xmlns=\"http://www.w3.org/2000/svg\"/>" }, reason: /Not a draw\.io file: the root element is svg\./u },
  { name: "an mxfile with no page", files: { "f.drawio": "<mxfile></mxfile>" }, reason: /Not a draw\.io file: it has no page\./u },
  { name: "a page that does not exist", files: { "f.drawio": PAGES_FILE }, options: [":page: Missing"], reason: /The draw\.io file has no page "Missing"\. Its pages: Overview, Flow, Network\./u },
  { name: "a page number out of range", files: { "f.drawio": PAGES_FILE }, options: [":page: 4"], reason: /The draw\.io file has no page "4"\. Its pages: Overview, Flow, Network\./u },
  { name: "a compressed page that cannot be read", files: { "f.drawio": BAD_COMPRESSED }, reason: /The draw\.io page "Packed" could not be read/u },
  { name: "a page with no cell", files: { "f.drawio": EMPTY_PAGE_FILE }, reason: /The draw\.io page "Blank" is empty\./u },
];

for (const failing of FAILING) {
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-032#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-040#S3
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-041#S1
  test(`${failing.name} leaves its figure in the error state with the reason and the source shown, beside one that is drawn`, async (t) => {
    const markdown = [directive("f.drawio", failing.options), directive("good.drawio")].join("\n");
    const files = { ...failing.files, "good.drawio": file(pageOf("Good", TWO_BOXES)) };
    await withPage(t, markdown, files, "cream", {}, async ({ page, problems }) => {
      await stateCount(page, "error", 1);
      await stateCount(page, "rendered", 1);
      const shown = await page.evaluate(() => [...document.querySelectorAll(".myst-drawio-figure")].map((figure) => {
        const source = figure.querySelector<HTMLElement>(":scope > details.myst-diagram-source")!;
        const diagram = figure.querySelector(".myst-drawio-diagram")!;
        return {
          state: diagram.getAttribute("data-render-state"),
          message: diagram.querySelector(".myst-diagram-error > p")?.textContent ?? "",
          reason: diagram.querySelector(".myst-diagram-error pre")?.textContent ?? "",
          sourceDisplay: window.getComputedStyle(source).display,
          sourceHasText: (source.querySelector("pre")?.textContent ?? "").length > 0,
          pictures: diagram.querySelectorAll("img").length,
        };
      }));
      assert.equal(shown.length, 2);
      assert.equal(shown[0]!.state, "error");
      assert.equal(shown[0]!.message, "Unable to render draw.io diagram. Its source remains available below.");
      assert.match(shown[0]!.reason, failing.reason);
      assert.equal(shown[0]!.sourceDisplay, "block", "the source is shown");
      assert.equal(shown[0]!.sourceHasText, true, "the source panel holds the text");
      assert.equal(shown[0]!.pictures, 0, "no picture");
      assert.equal(shown[1]!.state, "rendered");
      assert.equal(shown[1]!.sourceDisplay, "none", "a drawn figure keeps its source folded away");
      assert.deepEqual(problems, [], "a refused file is a figure state, not a console error or a policy violation");
    });
  });
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-032#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-041#S2
test("when the drawer script is missing, empty or not served, the figure is unavailable with its source shown", async (t) => {
  for (const drawerScript of ["missing", "empty", "not-served"] as const) {
    await withPage(t, directive("a.drawio"), { "a.drawio": PAGES_FILE }, "cream", { drawerScript }, async ({ page }) => {
      await stateCount(page, "unavailable", 1);
      const shown = await page.evaluate(() => {
        const figure = document.querySelector(".myst-drawio-figure")!;
        return {
          message: figure.querySelector(".myst-diagram-error > p")?.textContent ?? "",
          sourceDisplay: window.getComputedStyle(figure.querySelector<HTMLElement>(":scope > details.myst-diagram-source")!).display,
        };
      });
      assert.equal(shown.message, "The draw.io renderer is not available. Its source remains available below.", drawerScript);
      assert.equal(shown.sourceDisplay, "block", `${drawerScript}: the source is shown`);
    });
  }
});
