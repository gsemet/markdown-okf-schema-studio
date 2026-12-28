/**
 * Requirement test of the compact Mermaid diagram (CR-572, SwRS DIAG-001 S4, DIAG-045 S1 S2 and DIAG-005
 * S8): the page draws the diagram and shows it as an SVG image, and this test measures the image as
 * the browser draws it (the shown SVG opened as a document of its own, like `mermaidLabelFit.test.ts`).
 *
 * A diagram is drawn with `MERMAID_FONT_SIZE` and shown scaled down by `MERMAID_DISPLAY_SCALE`, so
 * "natural" below is the size the image is drawn at and "displayed" the size the reader sees.
 *
 * The two diagrams are the ones of the owner's screenshots (a state diagram and a flowchart). Checks:
 * smaller than before, the text centred in its node, an edge label drawn on the page background and
 * over its line, borders of at most 1 px, a lighter shadow, a size the author sets, a `:width:` that
 * changes the shown width only, and no cut label. Skipped, with a message, when no Chromium can
 * start here.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { measureEdgeLabelContrast, type EdgeLabelContrast } from "../shared/mermaidEdgeLabelContrast";
import { MERMAID_DISPLAY_SCALE, MERMAID_FONT_SIZE } from "../../src/core/render/mermaidFont";
import { cutLabels, measureMermaidImageLabels } from "../shared/mermaidImageLabels";
import { openPreviewPage } from "./chartPage";

const STATE = [
  "stateDiagram-v2",
  "  [*] --> Disabled",
  "  Disabled --> NeedsLogin: enable",
  "  Disabled --> Ready: enable, no sign-in needed",
  "  NeedsLogin --> Disabled: disable",
  "  NeedsLogin --> Ready: sign-in succeeds",
  "  Ready --> NeedsLogin: token rejected or refresh fails",
  "  Ready --> Disabled: disable",
].join("\n");

const FLOW = [
  "flowchart TD",
  "  A[A connector needs sign-in] --> B{Running as a relay?}",
  "  B -->|yes| C[Ask the desktop router: sign-in]",
  "  B -->|no| D{Browser available?}",
  "  D -->|yes| E[Open the browser sign-in]",
  "  D -->|no| F[Use the device code flow]",
  "  C --> G[Connector signed in]",
  "  E --> G",
  "  F --> G",
].join("\n");

/** The labels of each diagram: its nodes with a text and its edge labels. */
const LABELS = { state: 9, flow: 11 } as const;

/**
 * The size (px) of the two diagrams on `main` at commit 970f3d09, before this change (labels
 * at 16px, Mermaid's own spacings), as Chromium draws them on Windows with the pinned system font
 * (`MERMAID_FONT_FAMILY`). A font changes a text-sized box, so the comparison runs where these were
 * measured: other systems check the rest.
 */
const MAIN_COMMIT = "970f3d09";
const MAIN_SIZES = { state: { width: 564, height: 462 }, flow: { width: 501, height: 916 } } as const;
const MEASURED_ON = "win32";
/** What CR-572 asks of the natural size: at least 20 % smaller than on `main`, in width and in height. */
const ASKED_SHRINK = 0.2;

interface Shape {
  readonly label: string;
  /** The offset of the middle of the text from the middle of the node shape. */
  readonly offsetX: number;
  readonly offsetY: number;
}

interface Drawing {
  readonly natural: { readonly width: number; readonly height: number };
  /** The size the reader sees: the box of the image, in a column wider than the diagram. */
  readonly displayed: { readonly width: number; readonly height: number };
  readonly shown: { readonly width: number };
  readonly pageBackground: string;
  readonly nodes: readonly Shape[];
  /** The computed colour and opacity of each edge label's background box, whether it covers its text, and its offset from it. */
  readonly edgeLabels: ReadonlyArray<{
    readonly label: string;
    readonly colour: string;
    readonly opacity: number;
    readonly covers: boolean;
    readonly offset: { readonly x: number; readonly y: number };
  }>;
  /** The computed stroke width (px) of every node shape, cluster and edge label box that has a stroke. */
  readonly strokes: readonly number[];
  /** The computed `filter` values that apply to each node: on the node, its shapes or an element above it. */
  readonly nodeFilters: ReadonlyArray<{ readonly label: string; readonly filters: readonly string[] }>;
  /** The contrast of the text of each edge label, as `measureEdgeLabelContrast` measures it in the page. */
  readonly contrasts: readonly EdgeLabelContrast[];
  /** The computed font size (px) of the node labels. */
  readonly fontSizes: readonly number[];
  /** How many labels were measured for {@link cut}: none cut says nothing when none is found. */
  readonly labels: number;
  readonly cut: readonly unknown[];
  readonly unexpected: readonly string[];
}

/** A document with one diagram: a fence, or the directive with its options (`:width: 40%`). */
function markdownOf(source: string, options: readonly string[] = []): string {
  const fence = options.length === 0 ? "```mermaid" : "```{mermaid}";
  return ["# T", "", fence, ...options, ...(options.length === 0 ? [] : [""]), source, "```", ""].join("\n");
}

async function draw(
  t: TestContext, source: string, themeId: "light" | "dark", options: readonly string[] = [],
): Promise<Drawing | undefined> {
  const opened = await openPreviewPage(markdownOf(source, options), {}, themeId, undefined, "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-compact-"));
  try {
    const { page, problems } = opened;
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".myst-mermaid-diagram")?.dataset.renderState !== undefined,
      undefined, { timeout: 60_000 });
    const image = page.locator("img.myst-mermaid-image");
    const src = await image.getAttribute("src") ?? "";
    assert.ok(src.startsWith("data:image/svg+xml"), `the diagram is shown as an SVG image: ${src.slice(0, 40)}`);
    const natural = await image.evaluate((element: HTMLImageElement) => ({ width: element.naturalWidth, height: element.naturalHeight }));
    const displayed = await image.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { width: box.width, height: box.height };
    });
    const shownWidth = displayed.width;
    const pageBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    const imagePath = path.join(folder, "diagram.svg");
    fs.writeFileSync(imagePath, decodeURIComponent(src.slice(src.indexOf(",") + 1)));
    const own = await opened.browser.newPage();
    await own.goto(pathToFileURL(imagePath).href);
    await own.evaluate(async () => { await document.fonts.ready; });
    const measured = await own.evaluate(() => {
      const shapeSelector = "rect, polygon, path, circle, ellipse";
      const middle = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
      const textBox = (element: Element): DOMRect | undefined => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        const lines: DOMRect[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          lines.push(...[...range.getClientRects()].filter((line) => line.width > 0));
        }
        if (lines.length === 0) return undefined;
        const left = Math.min(...lines.map((line) => line.left));
        const top = Math.min(...lines.map((line) => line.top));
        return new DOMRect(left, top, Math.max(...lines.map((line) => line.right)) - left, Math.max(...lines.map((line) => line.bottom)) - top);
      };
      const px = (value: string) => Number.parseFloat(value);

      const labelOf = (group: Element) => [...group.querySelectorAll("text")].map((text) => text.textContent?.trim()).join(" ").trim();
      const shapesOf = (group: Element) => [...group.querySelectorAll(shapeSelector)];
      const nodes = [...document.querySelectorAll("g.node")].flatMap((group) => {
        const text = textBox(group);
        if (!text) return [];
        const boxes = shapesOf(group).filter((shape) => getComputedStyle(shape).display !== "none").map((shape) => shape.getBoundingClientRect());
        const left = Math.min(...boxes.map((box) => box.left));
        const top = Math.min(...boxes.map((box) => box.top));
        const right = Math.max(...boxes.map((box) => box.right));
        const bottom = Math.max(...boxes.map((box) => box.bottom));
        const shape = middle(new DOMRect(left, top, right - left, bottom - top));
        const at = middle(text);
        return [{ label: labelOf(group), offsetX: at.x - shape.x, offsetY: at.y - shape.y }];
      });

      // Mermaid 13 draws an edge label as a `rect` behind a `<text>`.
      const edgeLabels = [...document.querySelectorAll("g.edgeLabel")].flatMap((group) => {
        const box = group.querySelector("rect");
        const text = textBox(group);
        if (!box || !text) return [];
        const style = getComputedStyle(box);
        const area = box.getBoundingClientRect();
        const offset = { x: middle(area).x - middle(text).x, y: middle(area).y - middle(text).y };
        return [{
          label: labelOf(group),
          colour: style.fill,
          opacity: Number.parseFloat(style.opacity) * Number.parseFloat(style.fillOpacity),
          covers: area.left <= text.left + 0.5 && area.right >= text.right - 0.5 && area.top <= text.top + 0.5 && area.bottom >= text.bottom - 0.5,
          offset,
        }];
      });

      const strokes = [...document.querySelectorAll("g.node, g.cluster, g.edgeLabel")].flatMap((group) =>
        shapesOf(group)
          .map((shape) => getComputedStyle(shape))
          .filter((style) => style.stroke !== "none" && px(style.strokeWidth) > 0)
          .map((style) => px(style.strokeWidth)));

      // The filter of a node: its own, its shapes' and those of the groups above it, up to the diagram.
      const nodeFilters = [...document.querySelectorAll("g.node")].map((group) => {
        const elements = shapesOf(group);
        for (let up: Element | null = group; up && up.tagName.toLowerCase() !== "svg"; up = up.parentElement) elements.push(up);
        return {
          label: labelOf(group) || group.getAttribute("data-id") || "",
          filters: [...new Set(elements.map((element) => getComputedStyle(element).filter).filter((filter) => filter !== "none"))],
        };
      });
      const fontSizes = [...document.querySelectorAll("g.node text")]
        .filter((element) => element.textContent?.trim())
        .map((element) => px(getComputedStyle(element).fontSize));
      return { nodes, edgeLabels, strokes, nodeFilters, fontSizes };
    });
    await own.close();

    const inPage = await page.evaluate(measureMermaidImageLabels, src);
    const contrasts = await page.evaluate(measureEdgeLabelContrast, src);
    return {
      natural,
      displayed,
      shown: { width: shownWidth },
      pageBackground,
      ...measured,
      contrasts,
      labels: inPage.length,
      cut: cutLabels(inPage),
      unexpected: problems.filter((problem) => !problem.startsWith("console: Applying inline style violates")),
    };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    await opened.close();
  }
}

const drawings = new Map<string, Promise<Drawing | undefined>>();
/** One drawing per diagram and theme: the checks below share it (a drawing takes seconds). */
function drawn(t: TestContext, name: "state" | "flow", themeId: "light" | "dark"): Promise<Drawing | undefined> {
  const key = `${name}/${themeId}`;
  if (!drawings.has(key)) drawings.set(key, draw(t, name === "state" ? STATE : FLOW, themeId));
  return drawings.get(key)!;
}

const percent = (now: number, before: number): string => `${((1 - now / before) * 100).toFixed(1)} %`;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S1
test(`a diagram is drawn at ${MERMAID_FONT_SIZE} and its text reads at 14px once shown, at least 12px`, async (t) => {
  for (const name of ["state", "flow"] as const) {
    const light = await drawn(t, name, "light");
    if (!light) return;
    assert.ok(light.fontSizes.length > 0, `${name}: node labels were found`);
    assert.deepEqual([...new Set(light.fontSizes)], [Number.parseFloat(MERMAID_FONT_SIZE)], `${name}: the labels are drawn at ${MERMAID_FONT_SIZE}`);
    const effective = light.fontSizes[0]! * (light.displayed.width / light.natural.width);
    assert.ok(effective >= 12, `${name}: the text reads at ${effective.toFixed(2)}px, not under 12px`);
    assert.ok(Math.abs(effective - 14) < 0.2, `${name}: the text reads at 14px: ${effective.toFixed(2)}px`);
    assert.ok(Math.abs(light.displayed.width / light.natural.width - MERMAID_DISPLAY_SCALE) < 0.01, `${name}: shown at the display scale`);
    assert.ok(Math.abs(light.displayed.height / light.natural.height - MERMAID_DISPLAY_SCALE) < 0.01, `${name}: both axes`);
  }
});

// CR-572 asks for the size the reader sees to be at least 20 % smaller than on `main`, in width and in
// height. The drawing is made larger and shown at one constant scale, with compact spacings.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S1
test(`a diagram is shown at least 20 % smaller than on main (${MAIN_COMMIT}) in width and in height`, async (t) => {
  if (process.platform !== MEASURED_ON) {
    t.skip(`the sizes of main were measured on ${MEASURED_ON}`);
    return;
  }
  for (const name of ["state", "flow"] as const) {
    const light = await drawn(t, name, "light");
    if (!light) return;
    const before = MAIN_SIZES[name];
    assert.ok(light.displayed.width <= before.width * (1 - ASKED_SHRINK) && light.displayed.height <= before.height * (1 - ASKED_SHRINK),
      `${name}: ${light.displayed.width.toFixed(0)}x${light.displayed.height.toFixed(0)} shown against ${before.width}x${before.height} on main: `
      + `${percent(light.displayed.width, before.width)} narrower, ${percent(light.displayed.height, before.height)} lower`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
test("the text of every node is centred in its shape, within 2px, in both themes", async (t) => {
  for (const name of ["state", "flow"] as const) {
    for (const themeId of ["light", "dark"] as const) {
      const drawing = await drawn(t, name, themeId);
      if (!drawing) return;
      assert.ok(drawing.nodes.length >= 3, `${name} ${themeId}: the nodes were found`);
      const off = drawing.nodes.filter((node) => Math.abs(node.offsetX) > 2 || Math.abs(node.offsetY) > 2);
      assert.deepEqual(off, [], `${name} ${themeId}: no text is more than 2px from the middle of its node`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
test("an edge label is drawn whole on the page background, with no offset frame, in both themes", async (t) => {
  for (const name of ["state", "flow"] as const) {
    for (const themeId of ["light", "dark"] as const) {
      const drawing = await drawn(t, name, themeId);
      if (!drawing) return;
      assert.ok(drawing.edgeLabels.length >= 2, `${name} ${themeId}: the edge labels were found`);
      for (const label of drawing.edgeLabels) {
        assert.equal(label.colour, drawing.pageBackground, `${name} ${themeId}: the background of "${label.label}" is the page background`);
        assert.equal(label.opacity, 1, `${name} ${themeId}: it hides the line under its text`);
        assert.ok(label.covers, `${name} ${themeId}: the background of "${label.label}" covers its text`);
        assert.ok(Math.abs(label.offset.x) <= 2 && Math.abs(label.offset.y) <= 2,
          `${name} ${themeId}: the background of "${label.label}" is not offset from its text: ${JSON.stringify(label.offset)}`);
      }
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
test("the text of every edge label reaches a 4.5:1 contrast on its background, in both themes", async (t) => {
  for (const name of ["state", "flow"] as const) {
    for (const themeId of ["light", "dark"] as const) {
      const drawing = await drawn(t, name, themeId);
      if (!drawing) return;
      assert.equal(drawing.contrasts.length, drawing.edgeLabels.length, `${name} ${themeId}: a contrast is measured for every edge label`);
      assert.ok(drawing.contrasts.length >= 2, `${name} ${themeId}: the edge labels were found`);
      for (const label of drawing.contrasts) {
        assert.ok(label.ratio >= 4.5,
          `${name} ${themeId}: "${label.label}" is ${label.ratio.toFixed(2)}:1, ${label.text} on ${label.background}`);
      }
    }
  }
});

const ENTITY = ["erDiagram", "  ORDER {", "    int id PK", "    string name", "    date due", "  }"].join("\n");

/** The contrast of each text of an attribute row on the row, in the picture opened as a document. */
async function rowContrasts(
  t: TestContext, themeId: "light" | "dark",
): Promise<Array<{ text: string; ratio: number; paint: string }> | undefined> {
  const opened = await openPreviewPage(markdownOf(ENTITY), {}, themeId, undefined, "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
  try {
    await opened.page.waitForFunction(() => document.querySelector<HTMLElement>(".myst-mermaid-diagram")?.dataset.renderState !== undefined,
      undefined, { timeout: 60_000 });
    const src = await opened.page.locator("img.myst-mermaid-image").getAttribute("src") ?? "";
    const own = await opened.browser.newPage();
    await own.setContent(decodeURIComponent(src.slice(src.indexOf(",") + 1)));
    return await own.evaluate(() => {
      // A computed colour, painted on a pixel: any syntax the browser computes, as red, green, blue, alpha.
      const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const channels = (colour: string): number[] => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data];
      };
      const luminance = (colour: number[]): number => {
        const [red, green, blue] = colour.slice(0, 3).map((channel) => {
          const unit = channel / 255;
          return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
        }) as [number, number, number];
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      };
      return [...document.querySelectorAll("g.row-rect-odd, g.row-rect-even")].flatMap((row) => {
        const behind = getComputedStyle(row.querySelector("rect")!).fill;
        return [...row.querySelectorAll("text")].filter((text) => text.textContent?.trim()).map((text) => {
          const fill = getComputedStyle(text).fill;
          const [top, below] = [channels(fill), channels(behind)];
          const alpha = top[3]! / 255;
          const shown = [0, 1, 2].map((index) => top[index]! * alpha + below[index]! * (1 - alpha));
          const [light, dark] = [luminance(shown), luminance(below)].sort((a, b) => b - a) as [number, number];
          return { text: text.textContent!.trim(), ratio: (light + 0.05) / (dark + 0.05), paint: `${fill} on ${behind}` };
        });
      });
    });
  } finally {
    await opened.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
test("the text of every attribute row of an entity reaches a 4.5:1 contrast on its row, in both themes", async (t) => {
  for (const themeId of ["light", "dark"] as const) {
    const texts = await rowContrasts(t, themeId);
    if (!texts) return;
    assert.deepEqual(texts.map((row) => row.text), ["int", "id", "PK", "string", "name", "date", "due"], `${themeId}: every attribute text was found`);
    assert.deepEqual(texts.filter((row) => row.ratio < 4.5), [], `${themeId}: every attribute is readable`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
test("node and cluster borders are at most 1px and the shadow is a light one, in both themes", async (t) => {
  for (const name of ["state", "flow"] as const) {
    for (const themeId of ["light", "dark"] as const) {
      const drawing = await drawn(t, name, themeId);
      if (!drawing) return;
      assert.ok(drawing.strokes.length > 0, `${name} ${themeId}: bordered shapes were found`);
      assert.ok(Math.max(...drawing.strokes) <= 1, `${name} ${themeId}: the widest border is ${Math.max(...drawing.strokes)}px`);
      // Mermaid's own shadow is `drop-shadow(1px 2px 2px rgb(185 185 185))`: lighter is a shorter
      // offset and a smaller blur, in a translucent colour. Every node carries one.
      assert.ok(drawing.nodeFilters.length >= 3, `${name} ${themeId}: the nodes were found`);
      for (const node of drawing.nodeFilters) {
        assert.ok(node.filters.length > 0, `${name} ${themeId}: the node "${node.label}" keeps a shadow`);
        for (const filter of node.filters) {
          const match = /drop-shadow\((rgba?\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px\)/u.exec(filter);
          assert.ok(match, `${name} ${themeId}: "${node.label}" has a drop shadow: ${filter}`);
          assert.ok(Math.abs(Number(match[2])) <= 1 && Number(match[3]) <= 1 && Number(match[4]) <= 1,
            `${name} ${themeId}: the shadow of "${node.label}" is lighter than Mermaid's: ${filter}`);
          assert.match(match[1]!, /^rgba\(.*, 0?\.\d+\)$/u, `${name} ${themeId}: in a translucent colour: ${filter}`);
        }
      }
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S4
test("no label is cut in the image, in both themes, and the page logs no error", async (t) => {
  for (const name of ["state", "flow"] as const) {
    for (const themeId of ["light", "dark"] as const) {
      const drawing = await drawn(t, name, themeId);
      if (!drawing) return;
      assert.equal(drawing.labels, LABELS[name], `${name} ${themeId}: every label was measured`);
      assert.deepEqual(drawing.cut, [], `${name} ${themeId}: every label fits its box`);
      assert.deepEqual(drawing.unexpected, [], `${name} ${themeId}: no other console error and no uncaught exception`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S2
test("a diagram that sets its font size to 28px is drawn and shown at 28px, larger than the default, with no label cut", async (t) => {
  const own = await draw(t, ["%%{init: {'themeVariables': {'fontSize': '28px'}}}%%", FLOW].join("\n"), "light");
  if (!own) return;
  const standard = await drawn(t, "flow", "light");
  assert.ok(own.fontSizes.length > 0 && own.fontSizes.every((size) => size === 28), `the labels are drawn at 28px: ${JSON.stringify(own.fontSizes)}`);
  assert.ok(Math.abs(own.displayed.width - own.natural.width) < 1 && Math.abs(own.displayed.height - own.natural.height) < 1,
    `and shown as drawn, with no display scale on a size the author sets: ${JSON.stringify(own.displayed)} against ${JSON.stringify(own.natural)}`);
  assert.ok(own.displayed.width > standard!.displayed.width && own.displayed.height > standard!.displayed.height,
    `larger than the default drawing: ${own.displayed.width}x${own.displayed.height} against ${standard!.displayed.width}x${standard!.displayed.height}`);
  assert.equal(own.labels, LABELS.flow, "every label was measured");
  assert.deepEqual(own.cut, [], "every label fits its box at the size the author set");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S2
test("the width of a diagram sets its shown width only: the drawing has the same natural size", async (t) => {
  const plain = await drawn(t, "flow", "light");
  if (!plain) return;
  const narrow = await draw(t, FLOW, "light", [":width: 40%"]);
  if (!narrow) return;
  assert.deepEqual(narrow.natural, plain.natural, "the same drawing, whatever the width");
  assert.ok(plain.fontSizes.length > 0, "node labels were found");
  assert.deepEqual(narrow.fontSizes, plain.fontSizes, "the same label size");
  assert.ok(narrow.shown.width < plain.shown.width, `only the shown width changes: ${narrow.shown.width}px against ${plain.shown.width}px`);
  assert.equal(narrow.labels, LABELS.flow, "every label was measured");
  assert.deepEqual(narrow.cut, []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S6
test("a picture wider than the column is shown at the column width, a narrower one keeps its size and is centred", async (t) => {
  const wide = ["flowchart LR", ...Array.from({ length: 16 }, (_, index) => `  N${index}[Station number ${index}] --> N${index + 1}[Station number ${index + 1}]`)].join("\n");
  const source = [markdownOf("flowchart TD\n  A --> B"), "```mermaid", wide, "```", ""].join("\n");
  const opened = await openPreviewPage(source, {}, "light", undefined, "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await page.waitForFunction(() => document.querySelectorAll(".myst-mermaid-diagram[data-render-state='rendered']").length === 2
      && [...document.querySelectorAll<HTMLImageElement>("img.myst-mermaid-image")].every((image) => image.complete),
    undefined, { timeout: 60_000 });
    const [narrow, broad] = await page.locator("img.myst-mermaid-image").evaluateAll((images) => images.map((element) => {
      const image = element as HTMLImageElement;
      const box = image.getBoundingClientRect();
      const column = image.parentElement!.getBoundingClientRect();
      return {
        width: box.width, height: box.height, column: column.width,
        givenWidth: Number(image.getAttribute("width")), drawnRatio: image.naturalWidth / image.naturalHeight,
        before: box.left - column.left, after: column.right - box.right,
      };
    }));
    assert.ok(broad!.givenWidth > broad!.column, `the wide picture is wider than the column: ${broad!.givenWidth}px against ${broad!.column}px`);
    assert.ok(Math.abs(broad!.width - broad!.column) <= 1, `it is shown at the column width: ${broad!.width}px of ${broad!.column}px`);
    assert.ok(Math.abs(broad!.width / broad!.height / broad!.drawnRatio - 1) < 0.02,
      `its height is scaled in proportion: ${broad!.width}x${broad!.height}`);
    assert.ok(narrow!.givenWidth < narrow!.column, `the narrow picture is narrower than the column: ${narrow!.givenWidth}px`);
    assert.ok(Math.abs(narrow!.width - narrow!.givenWidth) <= 1, `it is not enlarged: ${narrow!.width}px for ${narrow!.givenWidth}px`);
    assert.ok(Math.abs(narrow!.before - narrow!.after) <= 1, `it is centred: ${narrow!.before}px before, ${narrow!.after}px after`);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S5
test("a map keeps every edge label of its source, readable, in the dark theme and with no host colour", async (t) => {
  const source = fs.readFileSync(path.resolve(__dirname, "../../../test/visual/fixtures/06-mermaid-map.md"), "utf8");
  const expected = [...source.matchAll(/-\.->\|([^|]+)\|/gu)].map((match) => match[1]!.trim()).sort();
  assert.equal(expected.length, 7, "the map labels seven edges");
  for (const themeId of ["dark", "fallback"]) {
    const opened = await openPreviewPage(source, {}, themeId, undefined, "mermaid");
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    try {
      const { page } = opened;
      await page.waitForFunction(() => document.querySelector<HTMLElement>(".myst-mermaid-diagram")?.dataset.renderState === "rendered",
        undefined, { timeout: 60_000 });
      const src = await page.locator("img.myst-mermaid-image").getAttribute("src") ?? "";
      const contrasts = await page.evaluate(measureEdgeLabelContrast, src);
      assert.deepEqual(contrasts.map((label) => label.label.trim()).sort(), expected, `${themeId}: the labels of the source`);
      for (const label of contrasts) {
        assert.ok(label.ratio >= 4.5,
          `${themeId}: "${label.label}" is ${label.ratio.toFixed(2)}:1, ${label.text} on ${label.background}`);
      }
    } finally {
      await opened.close();
    }
  }
});
