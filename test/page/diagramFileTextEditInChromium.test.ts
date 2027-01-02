/**
 * The field that edits the text of a box or of a labelled arrow of a diagram kept in a `.mmd` file
 * (CR 765), on the real page in Chromium, as a host that saves files builds it: where a double-click
 * opens it, what the clicks beside it still do, and that no field opens on a drawing from before the
 * text just written. The Mermaid engine is the built one of `out/bundle`, which `npm run bundle`
 * writes; the host is the test, which answers the page's request. Skipped, with a message, when no
 * Chromium starts or the engine is not built (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { type TestContext, test } from "node:test";

import type { Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { buildPage, closePages, drawn, fileBrowser, openPage, TIMEOUT_MS } from "./chromiumPage";
import { answer, posted } from "./diagramPickPage";

const ENGINES = "http://engines.test";
const BUNDLE = path.resolve(__dirname, "../../bundle");

const chart = (stored: string, sends: string): string => `flowchart LR\n  A[${stored}] -->|${sends}| B[Kept]\n`;
const CHART = chart("Stored", "sends");

/** One file in each form a document names it in, then the diagrams that are not edited. */
const DOCUMENT = [
  "# Review", "",
  "```{mermaid} flow.mmd", "```", "",
  "![Flow](flow.mmd)", "",
  "```{figure} flow.mmd", "The flow.", "```", "",
  "```{mermaid} flow.txt", "```", "",
  "```{include} part.md", "```", "",
  "```{uml} flow.puml", "```", "",
].join("\n");
const FILES = { "flow.mmd": CHART, "flow.txt": CHART, "part.md": "```{mermaid} flow.mmd\n```\n",
  "flow.puml": "@startuml\nrectangle Stored\n@enduml\n",
};
/** The diagrams of {@link DOCUMENT}, in page order. */
const DIRECTIVE = 0;
const IMAGE = 1;
const FIGURE = 2;
const OTHER_EXTENSION = 3;
const INCLUDED = 4;
const PLANTUML = 5;
const FORMS = [[DIRECTIVE, "the directive"], [IMAGE, "the image"], [FIGURE, "the figure"]] as const;

/** Where the parts of the chart stand, as fractions of the width of its picture. */
const BOX_A = 0.1;
const ARROW = 0.52;
const BOX_B = 0.9;
/** The top left corner of the picture: beside every element. */
const BESIDE = 0.005;

const FIELD = "[data-okf-diagram-text-field]";
const INPUT = `${FIELD} textarea`;
const COMMENT = "button[data-okf-comment-create=\"element\"]";
const EDIT = "button[data-okf-diagram-edit]";
const TOOLTIP = "[data-okf-diagram-tooltip]";

const settle = async (page: Page): Promise<void> => {
  await drawn(page);
  await page.waitForTimeout(60);
};

/** Waits until every diagram of the page is drawn, and stands where it stays. */
async function still(page: Page, images: number): Promise<void> {
  await page.waitForFunction((all) => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
    .filter((image) => image.complete && image.naturalWidth > 0).length === all, images, { timeout: TIMEOUT_MS });
  const places = (): Promise<string> => page.evaluate(() => JSON.stringify(
    Array.from(document.querySelectorAll(".myst-diagram img"), (element) => element.getBoundingClientRect())));
  for (let step = 0, last = "", same = 0; step < 100 && same < 4; step += 1) {
    await page.waitForTimeout(100);
    const now = await places();
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

/** The page of {@link DOCUMENT} built for a host, its diagrams drawn; `beside` renders it again in the same folder. */
const build = (context: Readonly<Record<string, unknown>>, files: Record<string, string> = FILES, beside?: string,
  source = DOCUMENT): Promise<string> => buildPage(source, undefined, beside, files, undefined, { context, engines: ENGINES });

async function inPage(t: TestContext, context: Readonly<Record<string, unknown>>,
  run: (page: Page, pagePath: string) => Promise<void>, files: Record<string, string> = FILES, source = DOCUMENT,
  drawings = 6): Promise<void> {
  if (!fs.existsSync(path.join(BUNDLE, "mermaidPreview.js"))) {
    assert.notEqual(process.env.STUDIO_REQUIRE_CHROMIUM, "1", "out/bundle/ is not built (npm run bundle)");
    t.skip("out/bundle/ is not built (npm run bundle)");
    return;
  }
  const browser = await fileBrowser(t);
  if (!browser) return;
  const pagePath = await build(context, files, undefined, source);
  try {
    const page = await openPage(browser, pagePath, async (tab) => {
      await tab.route(`${ENGINES}/**`, (route) => route.fulfill({
        path: path.join(BUNDLE, new URL(route.request().url()).pathname),
        headers: { "access-control-allow-origin": "*", "content-type": "text/javascript" },
      }));
    });
    await still(page, drawings);
    await run(page, pagePath);
  } finally {
    await closePages(browser);
  }
}

/** The point of the picture of the `rank`th diagram at that fraction of its width, in the window. */
async function point(page: Page, rank: number, across: number): Promise<{ x: number; y: number }> {
  const picture = page.locator(".myst-diagram img").nth(rank);
  await picture.evaluate((image) => image.scrollIntoView({ block: "center" }));
  await settle(page);
  const box = (await picture.boundingBox())!;
  return { x: box.x + box.width * across, y: box.y + (across === BESIDE ? 2 : box.height / 2) };
}

async function click(page: Page, rank: number, across: number, modifier?: "Control" | "Meta"): Promise<void> {
  const where = await point(page, rank, across);
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.click(where.x, where.y);
  if (modifier) await page.keyboard.up(modifier);
  await settle(page);
}

async function doubleClick(page: Page, rank: number, across: number): Promise<void> {
  // A press right after the one before it counts as its next click.
  await page.waitForTimeout(600);
  const where = await point(page, rank, across);
  await page.mouse.dblclick(where.x, where.y);
  await settle(page);
}

const count = (page: Page, selector: string): Promise<number> => page.locator(selector).count();
const sent = async (page: Page, type: string): Promise<number> => (await posted(page)).filter((message) => message.type === type).length;

async function escape(page: Page): Promise<void> {
  await page.press(INPUT, "Escape");
  await settle(page);
  assert.equal(await count(page, FIELD), 0);
}

/** The field a double-click opens, and its text. */
async function opened(page: Page, rank: number, across: number, when: string): Promise<string> {
  await doubleClick(page, rank, across);
  assert.equal(await count(page, FIELD), 1, `${when}: a field`);
  return page.inputValue(INPUT);
}

async function noField(page: Page, rank: number, across: number, when: string): Promise<void> {
  await doubleClick(page, rank, across);
  assert.equal(await count(page, FIELD), 0, `${when}: no field`);
  await page.press("body", "Escape");
  await settle(page);
}

const SAVES = { diagramFileEdit: true };

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S8
test("CR 765 C1 C7: a double-click opens the field on a box and on a labelled arrow of a .mmd file, and the clicks keep what they do",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inPage(t, SAVES, async (page) => {
    for (const [rank, form] of FORMS) {
      assert.equal(await opened(page, rank, BOX_A, `${form}, a box`), "Stored");
      await escape(page);
      assert.equal(await opened(page, rank, ARROW, `${form}, the arrow`), "sends");
      await escape(page);
    }
    assert.equal(await sent(page, "previewLink"), 0, "a double-click on an element opens no file");
    assert.equal(await sent(page, "previewDiagramTextEdit"), 0);

    // A single click on an element picks it; beside every element, and with Ctrl or Cmd, the file opens.
    await page.waitForTimeout(600);
    await click(page, DIRECTIVE, BOX_B);
    assert.equal(await count(page, COMMENT), 1, "the element is picked");
    assert.equal(await sent(page, "previewLink"), 0);
    assert.ok((await page.innerText(TOOLTIP)).includes("Double-click to edit"), "the tooltip says what a double-click does");
    // Edit opens the field a double-click opens, and the file stays closed.
    await page.click(EDIT);
    await settle(page);
    assert.equal(await page.inputValue(INPUT), "Kept");
    assert.equal(await count(page, TOOLTIP), 0, "the tooltip is gone");
    assert.equal(await sent(page, "previewLink"), 0, "Edit opens no file");
    await escape(page);
    let links = 0;
    for (const [across, modifier] of [[BESIDE, undefined], [BOX_A, "Control"], [BOX_A, "Meta"]] as const) {
      await page.waitForTimeout(600);
      await click(page, DIRECTIVE, across, modifier);
      links += 1;
      assert.equal(await sent(page, "previewLink"), links, `${modifier ?? "beside"}: the file opens`);
      assert.equal(await count(page, FIELD), 0);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S6
test("CR 765 C5: no field where the first click of the double-click opened the file, with Shift or a pointer that moved",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inPage(t, SAVES, async (page) => {
    // The first click moves further than a still press, and less than a drag of the picture. The press
    // starts between two pixels and the click reports a whole one: 4 pixels from the press to the click.
    const where = await point(page, DIRECTIVE, BOX_A);
    where.x = Math.floor(where.x) + 0.5;
    await page.mouse.move(where.x, where.y);
    await page.mouse.down();
    await page.mouse.move(where.x + 3.9, where.y);
    await page.mouse.up();
    await page.mouse.move(where.x, where.y);
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    await settle(page);
    const moved = await sent(page, "previewLink");
    assert.ok(moved > 0, "a moved press: the first click opens the file");
    assert.equal(await count(page, FIELD), 0, "a moved press: no field");

    await page.waitForTimeout(600);
    await page.keyboard.down("Shift");
    await doubleClick(page, DIRECTIVE, BOX_A);
    await page.keyboard.up("Shift");
    assert.ok(await sent(page, "previewLink") > moved, "Shift: the click opens the file");
    assert.equal(await count(page, FIELD), 0, "Shift: no field");
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S7
test("CR 765 C6: after a write no field opens on a drawing of the file under another path of the document",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inPage(t, SAVES, async (page) => {
    await opened(page, 0, BOX_A, "before");
    await page.fill(INPUT, "Renamed");
    await page.press(INPUT, "Enter");
    const request = (await posted(page)).find((message) => message.type === "previewDiagramTextEdit")!;
    await answer(page, "previewDiagramTextEditResult", { editId: request.editId, ok: true });
    await settle(page);
    await noField(page, 1, BOX_A, "./flow.mmd, not drawn again");
  }, FILES, ["```{mermaid} flow.mmd", "```", "", "```{mermaid} ./flow.mmd", "```", ""].join("\n"), 2));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S1
test("CR 765 C2: a double-click opens the field on a .mmd file with a byte order mark above its frontmatter",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inPage(t, SAVES, async (page) => {
    assert.equal(await opened(page, DIRECTIVE, BOX_A, "a box"), "Stored");
    await escape(page);
    assert.equal(await opened(page, DIRECTIVE, ARROW, "the arrow"), "sends");
  }, { ...FILES, "flow.mmd": `\uFEFF---\nconfig:\n  theme: neutral\n---\n${CHART}` }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S6
test("CR 765 C5: no field on a file that is no .mmd, on included content, on a comparison card or in edit mode",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inPage(t, SAVES, async (page) => {
    await noField(page, OTHER_EXTENSION, BOX_A, "a file that is no .mmd");
    await noField(page, INCLUDED, BOX_A, "included content");
    await noField(page, PLANTUML, 0.5, "a .puml file");
    // As the page marks the old side of a comparison.
    await page.locator(".myst-diagram").nth(FIGURE).evaluate((diagram) => diagram.parentElement!.setAttribute("data-okf-sbs-card", ""));
    await noField(page, FIGURE, BOX_A, "the old side of a comparison card");
    await page.dispatchEvent("[data-sphinx-preview-edit-toggle]", "click");
    await page.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']", { timeout: TIMEOUT_MS });
    await still(page, 6);
    await noField(page, DIRECTIVE, BOX_A, "edit mode");
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S6
test("CR 765 C10: no field where comments are hidden or off, and a click on the element opens the file",
  { timeout: 6 * TIMEOUT_MS }, async (t) => {
    for (const [context, readerHides, when] of [
      [{ ...SAVES, commentsEnabled: false }, false, "comments off"],
      [SAVES, true, "the reader hid the comments"],
      [{ ...SAVES, showComments: false }, false, "preview.showComments off"],
    ] as const) {
      await inPage(t, context, async (page) => {
        if (readerHides) {
          await page.dispatchEvent("[data-sphinx-preview-comments-toggle]", "click");
          await still(page, 6);
        }
        await noField(page, DIRECTIVE, BOX_A, when);
        assert.ok(await sent(page, "previewLink") > 0, `${when}: the file opens`);
      });
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S6
test("CR 765 C10: a host that saves no file, the web Studio and the Copilot canvas, gives no field",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inPage(t, {}, async (page) => {
    await noField(page, DIRECTIVE, BOX_A, "a host that saves no file");
    await page.waitForTimeout(600);
    await click(page, IMAGE, BOX_A);
    assert.equal(await count(page, FIELD), 0);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S6
test("CR 765 C5: no field in a Studio that cannot write",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inPage(t, { ...SAVES, studioMode: "readonly" }, async (page) => {
    for (const [rank, form] of FORMS) await noField(page, rank, BOX_A, `${form}, read-only`);
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S7
test("CR 765 C6: after a write no field opens on the file until the page draws the new text, in each place it shows the file",
  { timeout: 6 * TIMEOUT_MS }, async (t) => inPage(t, SAVES, async (page, pagePath) => {
    assert.equal(await opened(page, DIRECTIVE, BOX_A, "before"), "Stored");
    await page.fill(INPUT, "Renamed");
    await page.press(INPUT, "Enter");
    const request = (await posted(page)).find((message) => message.type === "previewDiagramTextEdit")!;
    assert.equal(request.text, "Renamed");
    await answer(page, "previewDiagramTextEditResult", { editId: request.editId, ok: true });
    await settle(page);
    assert.equal(await count(page, FIELD), 0, "the field closes on the answer");
    for (const [rank, form] of FORMS) await noField(page, rank, BOX_A, `${form}, not drawn again`);

    const files = { ...FILES, "flow.mmd": chart("Renamed", "sends") };
    const next = await build(SAVES, files, pagePath);
    const patch = planContentPatch(fs.readFileSync(pagePath, "utf8"), fs.readFileSync(next, "utf8"));
    assert.ok(patch);
    await page.evaluate((contentHtml) => {
      const ready = (window as unknown as { __posted: Array<{ type: string; documentId: string; revision: number; requestId: number }> })
        .__posted.find((message) => message.type === "previewReady")!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        next: { revision: ready.revision, requestId: ready.requestId + 1 }, status: "success", label: "ok", diagnostics: [], contentHtml,
      } }));
    }, patch.contentHtml);
    await still(page, 6);
    for (const [rank, form] of FORMS) {
      assert.equal(await opened(page, rank, BOX_A, `${form}, drawn again`), "Renamed");
      await escape(page);
    }
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S7
test("CR 765 C6: a refusal keeps the field and its text, and the next double-click opens it again",
  { timeout: 4 * TIMEOUT_MS }, async (t) => inPage(t, SAVES, async (page) => {
    await opened(page, DIRECTIVE, ARROW, "before");
    await page.fill(INPUT, "gives");
    await page.press(INPUT, "Enter");
    const request = (await posted(page)).find((message) => message.type === "previewDiagramTextEdit")!;
    const reason = "Save or revert the changes of flow.mmd before editing its text here.";
    await answer(page, "previewDiagramTextEditResult", { editId: request.editId, ok: false, reason });
    await settle(page);
    assert.equal(await page.inputValue(INPUT), "gives");
    assert.equal(await page.innerText("[data-okf-diagram-text-reason]"), reason);
    await escape(page);
    assert.equal(await opened(page, DIRECTIVE, ARROW, "after a refusal"), "sends");
  }));
