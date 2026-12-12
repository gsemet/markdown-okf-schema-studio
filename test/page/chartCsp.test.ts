/**
 * Requirement test of the chart runtime in a real page: the document goes through the render
 * pipeline and the page builder (Content Security Policy included), headless Chromium opens it, and
 * both a Vega-Lite and a Vega chart (with a CSV file next to the document and expressions) are drawn
 * as live SVG views with no policy violation, with a hover detail. Skipped, with a message, when no
 * Chromium can start here.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { build } from "esbuild";
import type { Browser, Page } from "playwright-core";

import type { ExportSnapshot } from "../../src/core/export/exportSnapshot";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { chartCategories, chartThemeFrom } from "../../src/page/modules/chartTheme";
import { CHART_DATA, CHART_DOCUMENT, CHART_EXPORT_DOCUMENT, CHART_SHOWCASE_DOCUMENT, openChartPage, openPreviewPage, type ChartPage } from "./chartPage";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-124#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-124#S2
test("a Vega-Lite and a Vega chart are drawn under the page's Content Security Policy, with no eval violation", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, { "data/series.csv": CHART_DATA }, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, csp, problems } = opened;
    assert.match(csp, /script-src [^;]*'nonce-/u);
    assert.doesNotMatch(csp, /unsafe-eval|unsafe-inline/u, "the policy keeps no eval");
    assert.match(csp, /connect-src 'none'/u);

    await page.waitForFunction(() => document.querySelectorAll(".myst-vega-diagram[data-render-state]").length === 4, undefined, { timeout: 30_000 });
    const states = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".myst-vega-diagram")].map((chart) => ({
      state: chart.dataset.renderState,
      view: chart.querySelector(":scope > .myst-vega-view > svg") !== null,
      image: chart.querySelector("img") !== null,
      label: chart.getAttribute("aria-label"),
      kind: chart.getAttribute("data-myst-chart-kind"),
      error: chart.querySelector(".myst-vega-error pre")?.textContent,
    })));
    assert.deepEqual(states.map((state) => state.state), ["rendered", "rendered", "rendered", "error"]);
    // Changed for CR-503: the chart is a live SVG in a view now, not a data-URL image.
    assert.deepEqual(states.slice(0, 3).map((state) => [state.view, state.image, state.label]), Array.from({ length: 3 }, () => [true, false, "Chart diagram"]),
      "each drawn chart is .myst-vega-diagram > .myst-vega-view > svg and keeps its label (the grouped bar chart was added by CR-502)");
    assert.deepEqual(states.slice(0, 3).map((state) => state.kind), ["vega-lite", "vega", "vega-lite"], "the data attributes stay");
    assert.match(states[3]!.error ?? "", /neither valid JSON nor valid YAML/u, "the error shows in place of the chart");

    // The drawn pictures are real SVG with the axis text and the CSV rows.
    const svgs = await drawnSvgs(page);
    assert.match(svgs[0]!, /Revenue by region/u);
    assert.match(svgs[0]!, /South/u);
    assert.doesNotMatch(svgs[0]!, /North/u, "the expression filter ran (28000 is not above 30000)");
    assert.match(svgs[1]!, /Jun/u, "the Vega chart drew the rows of data/series.csv");
    assert.equal(await page.evaluate(() => document.querySelectorAll(".myst-vega-figure details.myst-vega-source").length), 4, "four charts since CR-502 added the grouped bar chart");

    const violations = await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
    assert.deepEqual(violations, [], "no Content Security Policy violation");
    assert.deepEqual(problems, [], "no console error and no uncaught exception");

    // The control: this page really refuses code built from a string, and the detector sees it.
    await page.evaluate(() => { setTimeout("window.__evalRan = true", 0); }); // nosemgrep: js-string-timer -- the control of this test: the page's Content Security Policy refuses it
    await page.waitForFunction(() => (window as unknown as { __violations: string[] }).__violations.length > 0, undefined, { timeout: 5_000 });
    assert.equal(await page.evaluate(() => (window as unknown as { __evalRan?: boolean }).__evalRan), undefined);
    assert.match((await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations))[0]!, /^script-src/u);
  } finally {
    await opened.close();
  }
});

const FILES = { "data/series.csv": CHART_DATA };

const VIEW_SVG = ".myst-vega-diagram > .myst-vega-view > svg";

/** The outer HTML of every drawn chart view, in document order. */
const drawnSvgs = (page: Page): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg")]
  .map((svg) => svg.outerHTML));

/** The font sizes of the text elements of `svg` whose content starts with `label`. */
function fontSizesOf(svg: string, label: string): number[] {
  return [...svg.matchAll(/<text[^>]*>/gu)]
    .filter((match) => svg.slice(match.index + match[0].length).startsWith(label))
    .map((match) => Number(/font-size[:=]\s*"?([\d.]+)/u.exec(match[0])?.[1] ?? Number.NaN));
}

const legendSize = async (page: Page): Promise<number> => fontSizesOf((await drawnSvgs(page))[2]!, "Basic")[0]!;

const waitDrawn = (page: Page, count: number): Promise<unknown> => page.waitForFunction(
  (expected) => document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg").length === expected, count, { timeout: 30_000 });

/** Moves the mouse onto the first element of `selector` inside chart number `index`. */
async function hover(page: Page, index: number, selector: string): Promise<void> {
  const box = await page.locator(".myst-vega-diagram").nth(index).locator(selector).first().boundingBox();
  assert.ok(box, `${selector} is on the page`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x - 4, y - 4);
  await page.mouse.move(x, y);
}

/** The shown hover box as rows of [key, value], or undefined while it is hidden or absent. */
const tooltipRows = (page: Page): Promise<string[][] | undefined> => page.evaluate(() => {
  const box = document.querySelector(".myst-vega-tooltip");
  if (!box || box.hasAttribute("hidden")) return undefined;
  return [...box.querySelectorAll(".myst-vega-tooltip-row")].map((row) => [...row.children].map((cell) => cell.textContent ?? ""));
});

const shownTooltip = (page: Page): Promise<unknown> => page.waitForFunction(() => {
  const box = document.querySelector(".myst-vega-tooltip");
  return box !== null && !box.hasAttribute("hidden");
}, undefined, { timeout: 5_000 });

const hiddenTooltip = (page: Page): Promise<unknown> => page.waitForFunction(() => {
  const box = document.querySelector(".myst-vega-tooltip");
  return box === null || box.hasAttribute("hidden");
}, undefined, { timeout: 5_000 });

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S5
test("a theme change draws the charts again in the new colours, and changing back shows the same view", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    await waitDrawn(page, 3);
    const svg = (): Promise<string> => page.evaluate((selector) => document.querySelector(selector)!.outerHTML, VIEW_SVG);
    const before = await svg();
    const original = await page.evaluate(() => ["--vscode-editor-background", "--vscode-editor-foreground"].map((name) => document.body.style.getPropertyValue(name)));
    await page.evaluate((selector) => {
      (document.querySelector(selector) as unknown as { __first: boolean }).__first = true;
      document.body.style.setProperty("--vscode-editor-background", "#1f1f1f");
      document.body.style.setProperty("--vscode-editor-foreground", "#f4f4f4");
    }, VIEW_SVG);
    await page.waitForFunction(({ selector, was }) => {
      const current = document.querySelector(selector);
      return current !== null && current.outerHTML !== was;
    }, { selector: VIEW_SVG, was: before }, { timeout: 30_000 });
    assert.match(await svg(), /#f4f4f4/iu, "the axis text takes the new foreground");
    assert.equal(await page.evaluate((selector) => (document.querySelector(selector) as unknown as { __first?: boolean }).__first, VIEW_SVG), undefined, "a new view for the new theme");

    // Changing back finds the first theme's view in the cache: the same svg element returns.
    await page.evaluate(([background, foreground]) => {
      document.body.style.setProperty("--vscode-editor-background", background!);
      document.body.style.setProperty("--vscode-editor-foreground", foreground!);
    }, original);
    await page.waitForFunction((selector) => (document.querySelector(selector) as unknown as { __first?: boolean }).__first === true, VIEW_SVG, { timeout: 30_000 });
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

test("two identical charts each get their own view", async (t) => {
  const chart = CHART_DOCUMENT.slice(CHART_DOCUMENT.indexOf("```vega-lite"), CHART_DOCUMENT.indexOf("A Vega line chart"));
  const opened = await openChartPage(`${chart}\n${chart}`, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await waitDrawn(page, 2);
    assert.equal(await page.evaluate((selector) => {
      const [first, second] = [...document.querySelectorAll(selector)];
      return first !== second && first!.isConnected && second!.isConnected;
    }, VIEW_SVG), true);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S4
test("hovering a mark shows its fields, the box follows the page colours, and leaving hides it", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    await waitDrawn(page, 3);
    assert.equal(await tooltipRows(page), undefined, "no box before a hover");

    await hover(page, 2, "g.mark-rect.role-mark path");
    await shownTooltip(page);
    const rows = await tooltipRows(page);
    assert.deepEqual(rows!.map((row) => row[0]).sort(), ["Product", "Product line", "Quarter", "Revenue (k$)"]);
    assert.ok(rows!.some((row) => row[0] === "Quarter" && /^Q[1-4]$/u.test(row[1]!)));
    assert.ok(rows!.some((row) => row[0] === "Revenue (k$)" && /^\d+$/u.test(row[1]!)));
    const look = await page.evaluate(() => {
      const box = document.querySelector(".myst-vega-tooltip")!;
      const style = getComputedStyle(box);
      const probe = document.createElement("div");
      probe.style.setProperty("background-color", getComputedStyle(document.body).getPropertyValue("--studio-editor-background"));
      document.body.appendChild(probe);
      const pageBackground = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { background: style.backgroundColor, pageBackground, size: Number.parseFloat(style.fontSize), position: style.position, underBody: box.parentElement === document.body };
    });
    assert.equal(look.position, "fixed");
    assert.ok(look.underBody, "the box lives under the body");
    assert.ok(Math.abs(look.size - 13) < 1.1, `the box text size ${look.size} is the legend label size`);
    assert.equal(look.background, look.pageBackground, "the box background is the page background");

    await page.mouse.move(2, 2);
    await hiddenTooltip(page);

    // A symbol of the Vega chart shows its row, the line (no tooltip encoding) none.
    await hover(page, 1, "g.mark-symbol.role-mark path");
    await shownTooltip(page);
    assert.ok((await tooltipRows(page))!.some((row) => row[0] === "value"));
    await page.mouse.move(2, 2);
    await hiddenTooltip(page);
    await hover(page, 1, "g.mark-line.role-mark path");
    assert.equal(await tooltipRows(page), undefined, "the full Vega line has no tooltip");

    // A scroll hides a shown box.
    await hover(page, 2, "g.mark-rect.role-mark path");
    await shownTooltip(page);
    await page.evaluate(() => document.dispatchEvent(new Event("scroll")));
    await hiddenTooltip(page);

    assert.deepEqual(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations), [], "the hover broke no policy");
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S4
test("a chart with tooltip null shows no box, and the box border is stronger on a dark page", async (t) => {
  const quiet = CHART_SHOWCASE_DOCUMENT.replace('"mark": "bar",\n  "encoding"', '"mark": { "type": "bar", "tooltip": null },\n  "encoding"');
  assert.match(quiet, /"tooltip": null/u, "the first chart carries the opt-out");
  const opened = await openChartPage(quiet, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await waitDrawn(page, 3);
    await hover(page, 0, "g.mark-rect.role-mark path");
    assert.equal(await tooltipRows(page), undefined, "a chart with tooltip null shows no box");

    await hover(page, 2, "g.mark-rect.role-mark path");
    await shownTooltip(page);
    const border = (): Promise<string> => page.evaluate(() => getComputedStyle(document.querySelector(".myst-vega-tooltip")!).borderTopColor);
    const cream = await border();
    await page.mouse.move(2, 2);
    await hiddenTooltip(page);
    await page.evaluate(() => document.documentElement.setAttribute("data-sphinx-preview-theme-mode", "dark"));
    await hover(page, 2, "g.mark-rect.role-mark path");
    await shownTooltip(page);
    const dark = await border();
    assert.notEqual(dark, cream, "the dark border differs from the cream border");
    const background = await page.evaluate(() => getComputedStyle(document.querySelector(".myst-vega-tooltip")!).backgroundColor);
    assert.notEqual(dark, background, "the dark border is not the box background");
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S4
test("in the current mode the box border is stronger over a VS Code dark theme, and in the White theme it is the page border", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "current");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await waitDrawn(page, 3);
    const border = (): Promise<string> => page.evaluate(() => getComputedStyle(document.querySelector(".myst-vega-tooltip")!).borderTopColor);
    const showAndLeave = async (): Promise<string> => {
      await hover(page, 2, "g.mark-rect.role-mark path");
      await shownTooltip(page);
      const color = await border();
      await page.mouse.move(2, 2);
      await hiddenTooltip(page);
      return color;
    };
    const light = await showAndLeave();
    await page.evaluate(() => document.body.classList.add("vscode-dark"));
    const dark = await showAndLeave();
    assert.notEqual(dark, light, "the current mode over body.vscode-dark shows the dark border");
    const descriptionForeground = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.setProperty("color", getComputedStyle(document.body).getPropertyValue("--studio-descriptionForeground"));
      document.body.appendChild(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    assert.equal(dark, descriptionForeground, "the dark border is the description foreground");

    // The White theme keeps the page border, whatever the VS Code theme class says.
    await page.evaluate(() => document.documentElement.setAttribute("data-sphinx-preview-theme-mode", "white"));
    const white = await showAndLeave();
    assert.notEqual(white, dark, "the White theme does not take the dark border");
    const pageBorder = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.setProperty("border", "1px solid var(--sphinx-preview-border)");
      document.body.appendChild(probe);
      const color = getComputedStyle(probe).borderTopColor;
      probe.remove();
      return color;
    });
    assert.equal(white, pageBorder, "the White theme shows the page border");
  } finally {
    await opened.close();
  }
});

test("a chart with an input binding draws no input widget", async (t) => {
  const bound = ["```vega-lite", JSON.stringify({
    width: 200,
    height: 100,
    data: { values: [{ a: "A", b: 3 }, { a: "B", b: 7 }] },
    params: [{ name: "cutoff", value: 2, bind: { input: "range", min: 0, max: 10, step: 1 } }],
    transform: [{ filter: "datum.b > cutoff" }],
    mark: "bar",
    encoding: { x: { field: "a", type: "nominal" }, y: { field: "b", type: "quantitative" } },
  }), "```", ""].join("\n");
  const opened = await openChartPage(bound, {}, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await waitDrawn(page, 1);
    const widgets = await page.evaluate(() => ({
      inputs: document.querySelectorAll("input, select, textarea, form.vega-bindings, .vega-bind").length,
      besideSvg: document.querySelectorAll(".myst-vega-view > :not(svg)").length,
    }));
    assert.deepEqual(widgets, { inputs: 0, besideSvg: 0 }, "the bound parameter makes no widget in the page");
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S4
test("on a narrow page the scaled chart still finds the mark under the pointer and shows the box", async (t) => {
  const opened = await openPreviewPage(CHART_DOCUMENT, FILES, "light", "cream", "vega", { viewport: { width: 300, height: 1300 } });
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await waitDrawn(page, 3);
    const sizes = await page.evaluate(() => {
      const svg = document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg")[2]!;
      return { shown: svg.getBoundingClientRect().width, drawn: Number(svg.getAttribute("width")) };
    });
    assert.ok(sizes.shown < sizes.drawn, `the chart is scaled down: ${sizes.shown} of ${sizes.drawn}`);
    await hover(page, 2, "g.mark-rect.role-mark path");
    await shownTooltip(page);
    const rows = await tooltipRows(page);
    assert.ok(rows!.some((row) => row[0] === "Quarter"), "the scaled chart still names the mark under the pointer");
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S3
test("a chart in error has no view and shows no hover box", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await waitDrawn(page, 3);
    await page.waitForFunction(() => document.querySelectorAll(".myst-vega-diagram[data-render-state=error]").length === 1, undefined, { timeout: 30_000 });
    assert.equal(await page.evaluate(() => document.querySelector(".myst-vega-diagram[data-render-state=error] .myst-vega-view")), null, "the chart in error has no view");
    const box = await page.locator(".myst-vega-diagram[data-render-state=error] .myst-vega-error").first().boundingBox();
    assert.ok(box, "the error message is on the page");
    await page.mouse.move(box.x + 4, box.y + 4);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await tooltipRows(page), undefined, "the error message shows no box");
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S6
test("the chart text follows the page text size, and the Quarter labels are horizontal", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    await waitDrawn(page, 3);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).fontSize), "14px");
    assert.equal(await legendSize(page), 13, "the legend label is 0.93 of the 14 px body text");
    const grouped = (await drawnSvgs(page))[2]!;
    assert.deepEqual(fontSizesOf(grouped, "Q1"), [11.9], "the axis label is 0.85 of the body text");
    const quarter = [...grouped.matchAll(/<text[^>]*>(?=Q[1-4]<)/gu)].map((match) => match[0]);
    assert.equal(quarter.length, 4);
    assert.ok(quarter.every((text) => !/rotate/u.test(text)), "the Quarter labels carry no rotation");

    // The Markdown font size redraws the charts with bigger text.
    await page.evaluate(() => document.documentElement.style.setProperty("--studio-markdown-font-size", "18px"));
    await page.waitForFunction(() => getComputedStyle(document.body).fontSize === "18px");
    await page.waitForFunction(() => /font-size[:=]\s*"?16\.7/u.test(document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg")[2]!.outerHTML), undefined, { timeout: 30_000 });
    assert.equal(await legendSize(page), 16.7);
    assert.deepEqual(fontSizesOf((await drawnSvgs(page))[2]!, "Q1"), [15.3]);
    // The zoom buttons belong to the toolbar, which this page has not; viewControls sets this variable.
    await page.evaluate(() => document.documentElement.style.setProperty("--sphinx-preview-zoom", "1.5"));
    await page.waitForFunction(() => getComputedStyle(document.body).fontSize === "27px");
    await page.waitForFunction(() => /font-size[:=]\s*"?25/u.test(document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg")[2]!.outerHTML), undefined, { timeout: 30_000 });
    assert.equal(await legendSize(page), 25.1);

    // The subtitle takes the label colour of the page.
    const foreground = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--studio-editor-foreground").trim());
    const subtitle = /<text[^>]*>(?=Grouped bars, in k\$<)/u.exec((await drawnSvgs(page))[2]!)?.[0] ?? "";
    assert.ok(subtitle.toLowerCase().includes(foreground.toLowerCase()), `the subtitle is drawn in ${foreground}: ${subtitle}`);
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

/** The Chart source sections of the fixture's three drawn charts and of its broken one. */
const CHART_SOURCES = [
  ...Array.from({ length: 3 }, () => ({ open: false, display: "none" })),
  { open: false, display: "block" },
];

/** How each Chart source section of `page` shows, in document order. */
function chartSources(page: Page): Promise<Array<{ open: boolean; display: string }>> {
  return page.evaluate(() => [...document.querySelectorAll<HTMLDetailsElement>("details.myst-vega-source")]
    .map((source) => ({ open: source.open, display: getComputedStyle(source).display })));
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S3
test("only the broken chart shows its Chart source section, closed, in reading and edit mode, under its message", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    await page.waitForFunction(() => document.querySelectorAll(".myst-vega-diagram[data-render-state]").length === 4, undefined, { timeout: 30_000 });
    const states = await page.evaluate(() => [...document.querySelectorAll(".myst-vega-diagram")].map((chart) => chart.getAttribute("data-render-state")));
    assert.deepEqual(states, ["rendered", "rendered", "rendered", "error"]);
    assert.deepEqual(await chartSources(page), CHART_SOURCES, "reading mode");
    await page.evaluate(() => document.documentElement.setAttribute("data-sphinx-preview-edit-mode", "true"));
    assert.deepEqual(await chartSources(page), CHART_SOURCES, "edit mode");
    const error = await page.evaluate(() => ({
      message: document.querySelector(".myst-vega-error > p")?.textContent,
      reason: document.querySelector(".myst-vega-error pre")?.textContent,
    }));
    assert.equal(error.message, "Unable to render the chart.");
    assert.match(error.reason ?? "", /neither valid JSON nor valid YAML/u);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S4
test("the HTML export shows only the Chart source section of the broken chart, closed, and keeps the charts as inline SVG", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, browser } = opened;
    await page.waitForFunction(() => document.querySelectorAll(".myst-vega-diagram[data-render-state]").length === 4, undefined, { timeout: 30_000 });
    const snapshot = await page.evaluate(() => ({
      contentHtml: document.querySelector("#sphinx-myst-preview-content")!.outerHTML,
      rootAttributes: {} as Record<string, string>,
      tokens: {} as Record<string, string>,
      mathStyles: "",
      shownTabs: [] as number[],
    }));
    const { html } = buildHtmlExport(snapshot, { stem: "chart", maxContentWidth: 0, imageData: () => undefined });
    const exported = await browser.newPage();
    await exported.setContent(html);
    assert.deepEqual(await chartSources(exported), CHART_SOURCES);
    assert.equal(await exported.evaluate(() => document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg").length), 3);
  } finally {
    await opened.close();
  }
});

/** The export snapshot of the page as the real `takeExportSnapshot` takes it, run in the page. */
async function takeSnapshot(page: Page): Promise<ExportSnapshot> {
  const taken = await build({
    stdin: { contents: 'import { takeExportSnapshot } from "./src/page/modules/exportSnapshot"; globalThis.__snapshot = () => takeExportSnapshot(document, window);', resolveDir: path.resolve(__dirname, "../.."), loader: "ts" },
    bundle: true, write: false, platform: "browser", format: "iife", logLevel: "silent",
  });
  return await page.evaluate(`${taken.outputFiles[0]!.text}\n__snapshot()`) as ExportSnapshot;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-128#S1
test("the HTML export keeps each chart as inline SVG with local gradients, no hover box and no script", async (t) => {
  const opened = await openChartPage(CHART_EXPORT_DOCUMENT, FILES, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, browser } = opened;
    await waitDrawn(page, 4);
    // Hover once so the page owns a hover box: the export must not carry it.
    await hover(page, 2, "g.mark-rect.role-mark path");
    await shownTooltip(page);
    const snapshot = await takeSnapshot(page);
    assert.doesNotMatch(snapshot.contentHtml, /url\([^)#]+#gradient_/u, "no gradient reference keeps the page URL");
    const { html } = buildHtmlExport(snapshot, { stem: "chart", maxContentWidth: 0, imageData: () => undefined });
    assert.doesNotMatch(html, /<script/iu, "the export carries no script");
    assert.doesNotMatch(html, /<[^>]*myst-vega-tooltip/u, "the export carries no hover box element");
    const exported = await browser.newPage();
    await exported.setContent(html);
    const state = await exported.evaluate(() => {
      const references = [...document.querySelectorAll(".myst-vega-view svg [fill], .myst-vega-view svg [stroke]")]
        .flatMap((element) => [element.getAttribute("fill"), element.getAttribute("stroke")])
        .filter((value): value is string => value !== null && value.startsWith("url("));
      const area = document.querySelector(".myst-vega-view g.mark-area.role-mark path");
      return {
        views: document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg").length,
        references,
        defined: references.every((reference) => document.getElementById(/^url\(#([^)]+)\)$/u.exec(reference)![1]!) !== null),
        areaFill: area ? getComputedStyle(area).fill : undefined,
      };
    });
    assert.equal(state.views, 4);
    assert.ok(state.references.length > 0, "the area chart has a gradient reference");
    assert.ok(state.references.every((reference) => /^url\(#[^)]+\)$/u.test(reference)), `local references: ${state.references.join(" ")}`);
    assert.ok(state.defined, "every referenced gradient is in the same file");
    assert.match(state.areaFill ?? "", /^url\(.*#gradient_/u, "the area is painted with its gradient");
  } finally {
    await opened.close();
  }
});

/** `[red, green, blue]` of a CSS colour in any form, as Chromium normalises it. */
const rgbOf = (page: Page, colour: string): Promise<number[]> => page.evaluate((value) => {
  const probe = document.createElement("span");
  probe.style.color = value;
  document.body.append(probe);
  const channels = (getComputedStyle(probe).color.match(/[\d.]+/gu) ?? []).slice(0, 3).map(Number);
  probe.remove();
  return channels;
}, colour);

const HEATMAP_DOCUMENT = `# Heatmap

\`\`\`vega-lite
${JSON.stringify({
  width: 160,
  height: 100,
  data: { values: [
    { day: "Mon", hour: "am", load: 1 }, { day: "Mon", hour: "pm", load: 4 },
    { day: "Tue", hour: "am", load: 7 }, { day: "Tue", hour: "pm", load: 10 },
  ] },
  mark: "rect",
  encoding: {
    x: { field: "day", type: "nominal" },
    y: { field: "hour", type: "nominal" },
    color: { field: "load", type: "quantitative" },
  },
})}
\`\`\`
`;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-128#S1
test("the exported heatmap legend gradient goes from the near-background colour to the accent, with a local reference", async (t) => {
  for (const themeId of ["light", "dark"]) {
    const opened = await openChartPage(HEATMAP_DOCUMENT, {}, themeId);
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    try {
      const { page, browser, problems } = opened;
      await waitDrawn(page, 1);
      // The colours the page gives the chart, read in the page: the ramp is built from these.
      const given = await page.evaluate(() => ({
        accent: getComputedStyle(document.body).getPropertyValue("--studio-textLink-foreground").trim(),
        background: getComputedStyle(document.body).backgroundColor,
      }));
      const accent = await rgbOf(page, given.accent);
      const background = await rgbOf(page, given.background);
      // The expected low end, from the rule of the SwRS (10% of the accent over the background),
      // not from the function under test.
      const low = background.map((channel, index) => channel * 0.9 + accent[index]! * 0.1);

      const snapshot = await takeSnapshot(page);
      const { html } = buildHtmlExport(snapshot, { stem: "heatmap", maxContentWidth: 0, imageData: () => undefined });
      const exported = await browser.newPage();
      await exported.setContent(html);
      const legend = await exported.evaluate(() => {
        const view = document.querySelector(".myst-vega-diagram > .myst-vega-view > svg");
        const reference = [...(view?.querySelectorAll("[fill]") ?? [])].map((element) => element.getAttribute("fill") ?? "")
          .find((value) => /^url\(#gradient_/u.test(value));
        const gradient = reference ? document.getElementById(/^url\(#([^)]+)\)$/u.exec(reference)![1]!) : null;
        const stops = [...(gradient?.querySelectorAll("stop") ?? [])].map((stop) => stop.getAttribute("stop-color") ?? "");
        return { reference, stops, cells: [...(view?.querySelectorAll("g.mark-rect.role-mark path") ?? [])].length };
      });
      assert.match(legend.reference ?? "", /^url\(#gradient_\d+\)$/u, `${themeId}: the legend rectangle references a gradient of the same file: ${legend.reference}`);
      assert.ok(legend.stops.length >= 2, `${themeId}: the gradient has stops`);
      const first = await rgbOf(exported, legend.stops[0]!);
      const last = await rgbOf(exported, legend.stops.at(-1)!);
      const near = (actual: number[], expected: number[]): boolean => actual.length === 3 && actual.every((channel, index) => Math.abs(channel - expected[index]!) <= 2);
      assert.ok(near(first, low), `${themeId}: the first stop ${legend.stops[0]} is the low end ${low.map(Math.round)}, got ${first}`);
      assert.ok(near(last, accent), `${themeId}: the last stop ${legend.stops.at(-1)} is the accent ${accent}, got ${last}`);
      assert.equal(legend.cells, 4);
      assert.deepEqual(problems, []);
    } finally {
      await opened.close();
    }
  }
});

const SANKEY_DOCUMENT = `# Energy

\`\`\`mermaid
sankey-beta

Solar,Grid,40
Wind,Grid,35
Grid,Homes,50
Grid,Industry,25
\`\`\`
`;

/** d3's Tableau10, the colours Mermaid's Sankey draws with when nothing recolours it. */
const TABLEAU10 = ["#4e79a7", "#f28e2c", "#e15759", "#76b7b2", "#59a14f", "#edc949", "#af7aa1", "#ff9da7", "#9c755f", "#bab0ab"];

/** The SVG documents of the drawn Mermaid images of `opened`, decoded from their `data:` URLs. */
async function mermaidImages(opened: ChartPage): Promise<string[]> {
  const { page } = opened;
  await page.waitForFunction(() => {
    const diagrams = [...document.querySelectorAll(".myst-mermaid-diagram")];
    return diagrams.length > 0 && diagrams.every((diagram) => diagram.getAttribute("data-render-state") !== null);
  }, undefined, { timeout: 60_000 });
  const drawn = await page.evaluate(() => [...document.querySelectorAll(".myst-mermaid-diagram")].map((diagram) => ({
    state: diagram.getAttribute("data-render-state"),
    src: diagram.querySelector("img.myst-mermaid-image")?.getAttribute("src") ?? "",
  })));
  assert.deepEqual(drawn.map((diagram) => diagram.state), drawn.map(() => "rendered"));
  return drawn.map((diagram) => decodeURIComponent(diagram.src.slice(diagram.src.indexOf(",") + 1)));
}

/** The chart palette and foreground the page asks for, from the tokens it holds. */
async function pagePalette(page: Page): Promise<{ categories: string[]; foreground: string }> {
  const read = await page.evaluate(() => {
    const style = getComputedStyle(document.body);
    return {
      tokens: Object.fromEntries(["--studio-editor-foreground", "--studio-descriptionForeground", "--sphinx-preview-border", "--studio-textLink-foreground"]
        .map((name) => [name, style.getPropertyValue(name).trim()])),
      background: style.backgroundColor,
    };
  });
  const theme = chartThemeFrom((name) => read.tokens[name] ?? "", read.background);
  return { categories: chartCategories(theme), foreground: theme.foreground };
}

/**
 * Mermaid draws in the page with inline styles the policy refuses (it measures there, see
 * `mermaidLabelFit.test.ts`): those are the only reports allowed. Anything else, a script, an image
 * or a connection, is a violation.
 */
async function assertOnlyMeasureStyleReports(opened: ChartPage, label: string): Promise<void> {
  const violations = await opened.page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
  assert.deepEqual(violations.filter((violation) => !/^style-src/u.test(violation)), [], `${label}: no violation but the style ones of the measuring`);
  assert.deepEqual(opened.problems.filter((problem) => !problem.startsWith("console: Applying inline style violates")), [],
    `${label}: no console error and no exception but the style reports of the measuring`);
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
// @tests_req SwRS-MDOKFSTUDIO-DIAG-128#S1
test("a Mermaid Sankey is drawn in the chart palette, with no Tableau10 colour and links not multiplied, and no script or image is refused", async (t) => {
  for (const themeId of ["light", "dark"]) {
    const opened = await openPreviewPage(SANKEY_DOCUMENT, {}, themeId, undefined, "mermaid");
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "sankey-theme-"));
    try {
      const [svg] = await mermaidImages(opened);
      const { categories } = await pagePalette(opened.page);
      assert.match(svg!, /<svg\b[^>]*aria-roledescription="sankey"/u, `${themeId}: the image is a Sankey`);
      for (const colour of TABLEAU10) assert.ok(!svg!.toLowerCase().includes(colour), `${themeId}: no ${colour} (Tableau10) left in the image`);

      // The image as its own document, like the image the page shows: no page style sheet, only the diagram's own.
      const imagePath = path.join(folder, "sankey.svg");
      fs.writeFileSync(imagePath, svg!);
      const image = await opened.browser.newPage();
      await image.goto(pathToFileURL(imagePath).href);
      const parsed = await image.evaluate(() => ({
        nodes: [...document.querySelectorAll("rect")].map((rect) => rect.getAttribute("fill") ?? ""),
        stops: [...document.querySelectorAll("stop")].map((stop) => stop.getAttribute("stop-color") ?? ""),
        linkStyles: [...document.querySelectorAll("g.link")].map((link) => link.getAttribute("style") ?? ""),
        linkBlend: [...document.querySelectorAll("g.link")].map((link) => getComputedStyle(link).mixBlendMode),
      }));
      await image.close();
      assert.deepEqual(parsed.nodes.map((fill) => fill.toLowerCase()), categories.slice(0, 5).map((colour) => colour.toLowerCase()),
        `${themeId}: the five node rectangles take the first five colours of the palette, in order`);
      assert.ok(parsed.stops.length >= 8, `${themeId}: the gradients have stops (${parsed.stops.length})`);
      const palette = new Set(categories.map((colour) => colour.toLowerCase()));
      assert.deepEqual(parsed.stops.filter((stop) => !palette.has(stop.toLowerCase())), [], `${themeId}: every gradient stop is a palette colour`);
      assert.equal(parsed.linkStyles.length, 4);
      assert.ok(parsed.linkStyles.every((style) => !/multiply/u.test(style)), `${themeId}: no link style multiplies: ${parsed.linkStyles.join(" | ")}`);
      assert.deepEqual(parsed.linkBlend, ["normal", "normal", "normal", "normal"], `${themeId}: no link is blended as shown`);
      await assertOnlyMeasureStyleReports(opened, themeId);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
      await opened.close();
    }
  }
});

const TREEMAP_DOCUMENT = `# Budget

\`\`\`mermaid
treemap-beta
"Fruit"
    "Apple": 30
    "Pear": 20:::pear
"Vegetables":::shaded
    "Leek": 25
classDef pear fill:#00aa00,color:#ffffff
classDef shaded fill:#aa0000,color:#ffffff
\`\`\`
`;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("a Mermaid treemap has its default labels in the foreground, its author's classDef keeps fill and colour, and no script or image is refused", async (t) => {
  for (const themeId of ["light", "dark"]) {
    const opened = await openPreviewPage(TREEMAP_DOCUMENT, {}, themeId, undefined, "mermaid");
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "treemap-theme-"));
    try {
      const { page } = opened;
      const [svg] = await mermaidImages(opened);
      const { foreground, categories } = await pagePalette(page);
      assert.match(svg!, /<svg\b[^>]*aria-roledescription="treemap"/u, `${themeId}: the image is a treemap`);

      // The image as its own document, like the image the page shows: its inline styles and its own
      // style sheet apply, the page's do not. What each text and rectangle shows is its computed style.
      const imagePath = path.join(folder, "treemap.svg");
      fs.writeFileSync(imagePath, svg!);
      const image = await opened.browser.newPage();
      await image.goto(pathToFileURL(imagePath).href);
      const shown = await image.evaluate(() => {
        const visible = (element: Element): boolean => getComputedStyle(element).display !== "none";
        const texts = [...document.querySelectorAll(".treemapLabel, .treemapValue, .treemapSectionLabel, .treemapSectionValue")].filter(visible).map((element) => ({
          kind: ["treemapLabel", "treemapValue", "treemapSectionLabel", "treemapSectionValue"].find((name) => element.classList.contains(name)) ?? "",
          text: element.textContent?.trim() ?? "",
          fill: getComputedStyle(element).fill,
          // The inline fills the text carries, in order, with their `!important` flag as written.
          inline: [...(element.getAttribute("style") ?? "").matchAll(/(?:^|;)\s*fill\s*:\s*([^;]*)/giu)].map((match) => match[1]!.trim()),
        }));
        const rects = [...document.querySelectorAll("rect.treemapSection, rect.treemapLeaf")].filter(visible).map((rect) => ({
          section: rect.classList.contains("treemapSection"),
          attribute: rect.getAttribute("fill") ?? "",
          fill: getComputedStyle(rect).fill,
          opacity: getComputedStyle(rect).fillOpacity,
        }));
        return { texts, rects };
      });
      await image.close();
      const colourOf = async (colour: string): Promise<string> => `rgb(${(await rgbOf(page, colour)).join(", ")})`;
      const wanted = await colourOf(foreground);

      // The default labels, of the four kinds, are in the foreground; the author's section keeps its colour.
      const byText = (text: string) => shown.texts.filter((entry) => entry.text === text);
      const authors = shown.texts.filter((entry) => entry.text === "Vegetables" || (entry.kind === "treemapSectionValue" && entry.text === "25"));
      assert.equal(authors.length, 2, `${themeId}: the label and the value of the author's section are drawn`);
      for (const entry of authors) {
        assert.equal(entry.fill, "rgb(255, 255, 255)", `${themeId}: the author's colour of "${entry.text}" is kept: ${JSON.stringify(entry)}`);
        assert.ok(entry.inline.some((fill) => /!\s*important/iu.test(fill)), `${themeId}: it is kept as the !important fill Mermaid wrote: ${entry.inline}`);
      }
      const defaults = shown.texts.filter((entry) => !authors.includes(entry));
      for (const kind of ["treemapLabel", "treemapValue", "treemapSectionLabel", "treemapSectionValue"]) {
        assert.ok(defaults.some((entry) => entry.kind === kind), `${themeId}: a default ${kind} was checked (${defaults.map((entry) => entry.kind)})`);
      }
      for (const entry of defaults) {
        assert.equal(entry.fill, wanted, `${themeId}: the default ${entry.kind} "${entry.text}" is in the foreground: ${JSON.stringify(entry)}`);
        assert.ok(entry.inline.every((fill) => fill === foreground), `${themeId}: no other fill is left inline on the default ${entry.kind} "${entry.text}": ${entry.inline}`);
      }
      assert.equal(byText("Apple").length, 1);

      // The rectangles: the author's classDef keeps its fills, the others take the palette in lighter tints.
      const sections = shown.rects.filter((rect) => rect.section);
      assert.equal(sections.length, 2, `${themeId}: two visible sections`);
      const palette = new Set(await Promise.all(categories.map((colour) => colourOf(colour))));
      const started = await Promise.all(sections.map((rect) => colourOf(rect.attribute)));
      assert.ok(started.every((colour) => palette.has(colour)), `${themeId}: each section starts from a palette colour: ${started}`);
      assert.deepEqual(sections.map((rect) => rect.fill), [sections[0]!.fill, "rgb(170, 0, 0)"], `${themeId}: the author's section keeps its fill`);
      assert.ok(shown.rects.some((rect) => !rect.section && rect.fill === "rgb(0, 170, 0)"), `${themeId}: the author's leaf keeps its fill: ${JSON.stringify(shown.rects)}`);
      assert.deepEqual(sections.map((rect) => rect.opacity), ["0.25", "0.25"], `${themeId}: the section tint is the lighter one`);
      assert.ok(shown.rects.filter((rect) => !rect.section).every((rect) => rect.opacity === "0.2"), `${themeId}: the leaf tint is the lighter one`);
      await assertOnlyMeasureStyleReports(opened, themeId);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
      await opened.close();
    }
  }
});

const posted = (page: Page): Promise<Array<{ type: string; activation?: string }>> => page.evaluate(() => (window as unknown as { __posted: Array<{ type: string; activation?: string }> }).__posted);

// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S6
test("in the page runtime a chart redraws with the zoom, opens the editor in edit mode and reveals in reading mode", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "cream", { pageRuntime: true });
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    await waitDrawn(page, 3);
    const before = await legendSize(page);
    assert.equal(before, 13);
    for (let click = 0; click < 12 && await page.evaluate(() => document.documentElement.style.getPropertyValue("--sphinx-preview-zoom") !== "1.5"); click += 1) {
      await page.locator("[data-sphinx-preview-zoom-in]").click();
    }
    await page.waitForFunction(() => getComputedStyle(document.body).fontSize === "21px", undefined, { timeout: 10_000 });
    await page.waitForFunction(() => /font-size[:=]\s*"?19\.5/u.test(document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg")[2]!.outerHTML), undefined, { timeout: 30_000 });
    assert.ok(await legendSize(page) > before, "the legend grew with the zoom");
    await hover(page, 2, "g.mark-rect.role-mark path");
    await shownTooltip(page);
    const boxSize = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.querySelector(".myst-vega-tooltip")!).fontSize));
    assert.ok(boxSize > 13, `the hover box text grew with the zoom: ${boxSize}`);

    // Reading mode: a click on the chart asks the host to reveal its source.
    await page.mouse.click(5, 5);
    const sent = (await posted(page)).length;
    await hover(page, 2, "g.mark-rect.role-mark path");
    await page.locator(".myst-vega-diagram").nth(2).locator("svg").click({ position: { x: 4, y: 4 } });
    await page.waitForFunction((count) => (window as unknown as { __posted: unknown[] }).__posted.length > count, sent, { timeout: 5_000 });
    assert.ok((await posted(page)).slice(sent).some((message) => message.type === "previewReveal"), "reading mode reveals the source");
    assert.ok(!(await posted(page)).some((message) => message.type === "previewEditOpen"));

    // Edit mode: the same click opens the block editor.
    await page.locator("[data-sphinx-preview-edit-toggle]").click();
    const afterToggle = (await posted(page)).length;
    await page.locator(".myst-vega-diagram").nth(2).locator("svg").click({ position: { x: 4, y: 4 } });
    await page.waitForFunction((count) => (window as unknown as { __posted: Array<{ type: string }> }).__posted.slice(count).some((message) => message.type === "previewEditOpen"), afterToggle, { timeout: 5_000 });
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-009#S3
test("in the page runtime the find skips the chart text, and a content patch keeps the drawn views", async (t) => {
  const opened = await openChartPage(CHART_DOCUMENT, FILES, "light", "cream", { pageRuntime: true });
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems, html } = opened;
    await waitDrawn(page, 3);
    await page.keyboard.press("Control+F");
    const field = page.locator("[data-find-input]");
    await field.waitFor({ timeout: 5_000 });
    const count = async (word: string): Promise<string> => {
      await field.fill(word);
      await page.waitForFunction((expected) => document.querySelector("[data-find-count]")!.textContent !== "" && document.querySelector("[data-find-input]")!.getAttribute("aria-invalid") === "false" && expected !== undefined, word, { timeout: 5_000 });
      return page.evaluate(() => document.querySelector("[data-find-count]")!.textContent ?? "");
    };
    assert.match(await count("Product line"), /^No results/iu, "a word only in a chart legend finds nothing");
    assert.match(await count("Sales"), /^1 of 1/u, "a word of the page text finds its match");
    await page.keyboard.press("Escape");

    // A content patch with one more paragraph keeps the drawn views of the unchanged charts.
    const content = /<main\s+id="sphinx-myst-preview-content"[^>]*>([\s\S]*)<\/main>/u.exec(html)![1]!;
    await page.evaluate((selector) => {
      document.querySelectorAll(selector).forEach((svg, index) => { (svg as unknown as { __kept: number }).__kept = index + 1; });
    }, VIEW_SVG);
    await page.evaluate((contentHtml) => {
      const ready = (window as unknown as { __posted: Array<{ type: string; documentId: string }> }).__posted.find((message) => message.type === "previewReady")!;
      const identity = { documentId: ready.documentId, revision: 1, requestId: 1 };
      window.dispatchEvent(new MessageEvent("message", {
        data: { type: "previewContentPatch", ...identity, next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [] },
      }));
    }, `${content}<p id="added-by-patch">Added by a patch.</p>`);
    await page.waitForFunction(() => document.getElementById("added-by-patch") !== null, undefined, { timeout: 10_000 });
    assert.deepEqual(await page.evaluate((selector) => [...document.querySelectorAll(selector)].map((svg) => (svg as unknown as { __kept?: number }).__kept), VIEW_SVG), [1, 2, 3], "the unchanged charts keep their view");
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

test("Opening a chart page closes the browser when its setup fails", async (t) => {
  const kept: { browser?: Browser } = {};
  try {
    let opened: Awaited<ReturnType<typeof openPreviewPage>>;
    try {
      // A theme that does not exist fails the setup after the launch, the new page and the goto.
      opened = await openPreviewPage(CHART_DOCUMENT, { "data/series.csv": CHART_DATA }, "no-such-theme", undefined, "vega", {
        launched: (browser) => { kept.browser = browser; },
      });
    } catch {
      assert.ok(kept.browser, "the browser was launched before the setup failed");
      assert.equal(kept.browser.isConnected(), false, "openPreviewPage closed the browser when its setup failed");
      return;
    }
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    await opened.close();
    assert.fail("a theme that does not exist was accepted");
  } finally {
    if (kept.browser?.isConnected()) await kept.browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S3
test("a drawn chart says what it shows and takes the width it asked for; a failed chart shows the shared error box with its source closed", async (t) => {
  const chart = '{"data":{"values":[{"a":"x","b":3},{"a":"y","b":5}]},"mark":"bar","encoding":{"x":{"field":"a","type":"nominal"},"y":{"field":"b","type":"quantitative"}}}';
  const markdown = [
    "```{vega-lite} one.vl.json",
    ":alt: Bars of b by a",
    ":width: 40%",
    "```",
    "",
    "![Linked bars](one.vl.json)",
    "",
    "```vega-lite",
    chart,
    "```",
    "",
    "```{vega-lite} bad.vl.json",
    "```",
    "",
  ].join("\n");
  const opened = await openChartPage(markdown, { "one.vl.json": chart, "bad.vl.json": '{ "mark": "bar", "data": { "values": [ }' }, "light", "cream");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    await waitDrawn(page, 3);
    await page.waitForFunction(() => document.querySelector(".myst-vega-diagram[data-render-state=\"error\"]") !== null, undefined, { timeout: 30_000 });
    const drawn = await page.evaluate(() => [...document.querySelectorAll<SVGElement>(".myst-vega-diagram > .myst-vega-view > svg")].map((svg) => ({
      role: svg.getAttribute("role"),
      label: svg.getAttribute("aria-label"),
      width: svg.getAttribute("data-okf-width"),
      styled: svg.style.width,
    })));
    assert.deepEqual(drawn.map((svg) => [svg.role, svg.label]), [["img", "Bars of b by a"], ["img", "Linked bars"], ["img", "Chart diagram"]]);
    assert.deepEqual(drawn.map((svg) => [svg.width, svg.styled]), [["40%", "40%"], [null, ""], [null, ""]], "only the chart that asked for a width has one");

    const failed = await page.evaluate(() => {
      const box = document.querySelector(".myst-vega-diagram .myst-vega-error");
      return {
        classes: box?.getAttribute("class"),
        open: box?.querySelector("details")?.hasAttribute("open"),
        reason: box?.querySelector("pre")?.textContent,
      };
    });
    assert.match(failed.classes ?? "", /\bmyst-diagram-error\b/u);
    assert.equal(failed.open, false, "the reason starts closed, as every diagram error does");
    assert.match(failed.reason ?? "", /neither valid JSON nor valid YAML/u);
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S2
test("a Vega-Lite and a Vega chart drawn again after a theme change keep their label, role and width, new view or reused one", async (t) => {
  const lite = '{"data":{"values":[{"a":"x","b":3},{"a":"y","b":5}]},"mark":"bar","encoding":{"x":{"field":"a","type":"nominal"},"y":{"field":"b","type":"quantitative"}}}';
  const vega = '{"$schema":"https://vega.github.io/schema/vega/v5.json","width":120,"height":60,"marks":[{"type":"rect","encode":{"enter":{"x":{"value":0},"y":{"value":0},"width":{"value":60},"height":{"value":30},"fill":{"value":"steelblue"}}}}]}';
  const markdown = [
    "```{vega-lite} lite.vl.json", ":alt: Bars of b by a", ":width: 40%", "```", "",
    "```{vega} plain.vg.json", ":alt: A blue rectangle", ":width: 50%", "```", "",
  ].join("\n");
  const opened = await openChartPage(markdown, { "lite.vl.json": lite, "plain.vg.json": vega }, "light");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    await waitDrawn(page, 2);
    const drawn = (): Promise<string[][]> => page.evaluate((selector) => [...document.querySelectorAll<SVGElement>(selector)]
      .map((svg) => [svg.getAttribute("role") ?? "", svg.getAttribute("aria-label") ?? "", svg.getAttribute("data-okf-width") ?? "", svg.style.width]), VIEW_SVG);
    const expected = [["img", "Bars of b by a", "40%", "40%"], ["img", "A blue rectangle", "50%", "50%"]];
    assert.deepEqual(await drawn(), expected, "the first drawing");

    const original = await page.evaluate(() => ["--vscode-editor-background", "--vscode-editor-foreground"].map((name) => document.body.style.getPropertyValue(name)));
    await page.evaluate((selector) => {
      document.querySelectorAll(selector).forEach((svg) => { (svg as unknown as { __first: boolean }).__first = true; });
      document.body.style.setProperty("--vscode-editor-background", "#1f1f1f");
      document.body.style.setProperty("--vscode-editor-foreground", "#f4f4f4");
    }, VIEW_SVG);
    await page.waitForFunction((selector) => {
      const views = [...document.querySelectorAll(selector)];
      return views.length === 2 && views.every((svg) => (svg as unknown as { __first?: boolean }).__first === undefined);
    }, VIEW_SVG, { timeout: 30_000 });
    assert.deepEqual(await drawn(), expected, "the views drawn for the new theme");

    // Changing back shows the cached views: the same svg elements return, with the same label and width.
    await page.evaluate(([background, foreground]) => {
      document.body.style.setProperty("--vscode-editor-background", background!);
      document.body.style.setProperty("--vscode-editor-foreground", foreground!);
    }, original);
    await page.waitForFunction((selector) => {
      const views = [...document.querySelectorAll(selector)];
      return views.length === 2 && views.every((svg) => (svg as unknown as { __first?: boolean }).__first === true);
    }, VIEW_SVG, { timeout: 30_000 });
    assert.deepEqual(await drawn(), expected, "the views taken back from the cache");
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-012#S3
test("a code-split Mermaid diagram type is drawn under a script-src with no host source, with no violation", async (t) => {
  const markdown = [
    "# Mermaid under the page policy",
    "",
    "```mermaid",
    "sequenceDiagram",
    "  Alice->>Bob: Hello",
    "  Bob-->>Alice: Hi",
    "```",
    "",
    "```mermaid",
    "gantt",
    "  title Plan",
    "  dateFormat YYYY-MM-DD",
    "  section A",
    "  Task :a1, 2026-01-01, 3d",
    "```",
    "",
  ].join("\n");
  const opened = await openPreviewPage(markdown, {}, "light", "cream", "mermaid");
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, csp, problems } = opened;
    const scriptSrc = /script-src ([^;]*)/u.exec(csp)?.[1] ?? "";
    assert.doesNotMatch(scriptSrc, /file:|vscode-webview|https?:/u, "script-src holds no host source");
    assert.match(scriptSrc, /'nonce-/u);
    await page.waitForFunction(
      () => document.querySelectorAll(".myst-mermaid-diagram").length === 2
        && [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")].every((diagram) => diagram.dataset.renderState === "rendered"),
      undefined, { timeout: 90_000 },
    );
    // Proved by running it: the chunks of the code-split bundle load with the nonce of the entry script
    // (a module's imports inherit it), so `'strict-dynamic'` is not needed. Mermaid's own inline styles
    // are style-src violations of this page and not the subject here.
    const violations = await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
    assert.deepEqual(violations.filter((violation) => violation.startsWith("script-src")), [], "no script-src violation");
    assert.deepEqual(problems.filter((problem) => /script-src|Failed to fetch dynamically imported/u.test(problem)), []);
  } finally {
    await opened.close();
  }
});
