import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { type ConsoleMessage, type Frame, type Page } from "playwright-core";

import { luminanceOf, readPageColour, readPictures } from "../../shared/diagramPictures";
import { withDocument } from "./common";
import {
  openStudioEditor,
  waitFor,
  waitForRender,
  withCurrentFrame,
  type Evidence,
} from "./harness";

const CHART_DOCUMENT = [
  "# Live chart",
  "",
  "A Vega-Lite bar chart:",
  "",
  "```vega-lite",
  JSON.stringify({
    title: "Revenue by region",
    data: { values: [{ region: "North", revenue: 28 }, { region: "South", revenue: 55 }, { region: "East", revenue: 43 }] },
    mark: "bar",
    encoding: {
      x: { field: "region", type: "nominal", title: "Region" },
      y: { field: "revenue", type: "quantitative", title: "Revenue" },
    },
  }, null, 2),
  "```",
  "",
].join("\n");

/** The charts in their other forms: a Vega chart, a directive with a CSV file beside it and an image link. */
const FIXTURES = path.resolve(__dirname, "../../../..", "test", "integration", "fixtures", "acceptance", "diagrams");
const fixture = (name: string): string => fs.readFileSync(path.join(FIXTURES, name), "utf8");

const CHART_SVG = ".myst-vega-diagram .myst-vega-view > svg";
const TOOLTIP = ".myst-vega-tooltip:not([hidden])";

/** Records, in the preview frame, every `securitypolicyviolation` the page raises from now on. */
async function listenForViolations(frame: Frame): Promise<void> {
  await frame.evaluate(() => {
    const holder = window as unknown as { __chartViolations?: string[] };
    if (holder.__chartViolations) return;
    holder.__chartViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      holder.__chartViolations!.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
}

const violationsOf = (frame: Frame): Promise<string[] | undefined> =>
  frame.evaluate(() => (window as unknown as { __chartViolations?: string[] }).__chartViolations);

/** Each chart's text is dark on a light page and light on a dark one. */
async function assertPageColours(frame: Frame): Promise<void> {
  const page = luminanceOf(await frame.evaluate(readPageColour));
  for (const chart of await frame.evaluate(readPictures, ".myst-vega-diagram")) {
    const text = luminanceOf(chart.textColour);
    assert.ok(page < 0.3 ? text > 0.5 : text < 0.3, `a page of luminance ${page}, text ${chart.textColour}`);
  }
}

/**
 * CR-503 (real VS Code window): a Vega-Lite chart in the Studio editor is a live `.myst-vega-view > svg`;
 * after one theme change (a redraw under a `securitypolicyviolation` listener) it is still one, the pointer
 * on a bar shows the hover detail with its fields and the page recorded no violation. The window is shot
 * with the box shown (`live-chart-hover.png` in the evidence folder), then captured as the registry asks.
 * A second document then holds the other forms of a chart: each is a live svg in the page's colours.
 * The refusals of the policy are also read from the console from before the documents open, so that the
 * first draw of each chart is listened to, when no listener stands in its page yet.
 * @accepts_req StRS-MDOKFSTUDIO-DIAG-005#S1
 * @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S2
 * @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S4
 */
export async function scenarioLiveChart(page: Page, evidence: Evidence): Promise<void> {
  const refused: string[] = [];
  const onConsole = (message: ConsoleMessage): void => {
    if (/Content Security Policy/iu.test(message.text()) && !message.location().url.startsWith("vscode-file:")) {
      refused.push(message.text());
    }
  };
  page.on("console", onConsole);
  try {
    await showsLiveCharts(page, evidence, refused);
  } finally {
    page.off("console", onConsole);
  }
}

/** The two documents of {@link scenarioLiveChart}; `refused` holds what the console says the policy refused. */
async function showsLiveCharts(page: Page, evidence: Evidence, refused: readonly string[]): Promise<void> {
  await withDocument("realinput-live-chart", CHART_DOCUMENT, async (document) => {
    await openStudioEditor(document.uri);
    await waitForRender(document);
    await waitFor("the chart to be drawn as a live svg", async () => await withCurrentFrame(page, async (frame) =>
      await frame.locator(CHART_SVG).count() === 1));

    await withCurrentFrame(page, listenForViolations);
    const before = await withCurrentFrame(page, (frame) => frame.locator(CHART_SVG).evaluate((svg) => svg.outerHTML));

    // One theme change: the chart is drawn again (a redraw under the listener).
    await withCurrentFrame(page, async (frame) => {
      await frame.locator("[data-sphinx-preview-theme-toggle]").click();
    });
    await waitFor("the chart to be drawn again in the new colours", async () => await withCurrentFrame(page, async (frame) => {
      const count = await frame.locator(CHART_SVG).count();
      return count === 1 && await frame.locator(CHART_SVG).evaluate((svg, was) => svg.outerHTML !== was, before);
    }));
    await withCurrentFrame(page, async (frame) => {
      assert.equal(await frame.locator(".myst-vega-diagram .myst-vega-view").count(), 1, "one live view in the chart");
      assert.equal(await frame.locator(".myst-vega-diagram img").count(), 0, "the chart is not an image");
      assert.deepEqual(await violationsOf(frame), [], "the redraw recorded no policy violation");
      await assertPageColours(frame);
    });

    // The pointer on a bar: the hover detail shows its fields.
    const bar = await withCurrentFrame(page, (frame) => frame.locator(`${CHART_SVG} g.mark-rect.role-mark path`).first().boundingBox());
    assert.ok(bar, "the chart has a bar");
    await page.mouse.move(bar.x + bar.width / 2 - 4, bar.y + bar.height / 2 - 4);
    await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
    await waitFor("the hover detail to show", async () => await withCurrentFrame(page, async (frame) =>
      await frame.locator(TOOLTIP).count() === 1));
    const rows = await withCurrentFrame(page, (frame) => frame.locator(`${TOOLTIP} .myst-vega-tooltip-row`).evaluateAll((elements) =>
      elements.map((element) => [...element.children].map((cell) => cell.textContent ?? ""))));
    assert.deepEqual(rows.map((row) => row[0]), ["Region", "Revenue"], `the hover detail lists the encoded fields: ${JSON.stringify(rows)}`);
    assert.ok(rows.every((row) => (row[1] ?? "") !== ""), `every row has a value: ${JSON.stringify(rows)}`);
    await withCurrentFrame(page, async (frame) => {
      assert.deepEqual(await violationsOf(frame), [], "the hover recorded no policy violation");
    });

    // The window with the box shown, taken here since `evidence.capture` moves the pointer away first.
    const hoverShot = path.join(evidence.directory, "diagrams", "live-chart-hover.png");
    fs.mkdirSync(path.dirname(hoverShot), { recursive: true });
    await page.screenshot({ path: hoverShot });

    await withCurrentFrame(page, async (frame) => {
      await evidence.capture(page, frame, "diagrams/r01-live-chart-hover",
        "A Vega-Lite chart in the Studio editor is a live SVG; after a theme change it is drawn again with no policy violation.");
      assert.deepEqual(await violationsOf(frame), [], "no policy violation at the end");
    });
  });
  await withDocument("realinput-live-chart-forms", fixture("charts.md"), async (document) => {
    await openStudioEditor(document.uri);
    await waitForRender(document);
    await waitFor("the four charts to be drawn as live svgs", async () => await withCurrentFrame(page, async (frame) =>
      await frame.locator(CHART_SVG).count() === 4));
    // One theme change, so that each form is drawn again under the listener.
    await withCurrentFrame(page, listenForViolations);
    const before = await withCurrentFrame(page, (frame) => frame.evaluate(readPictures, ".myst-vega-diagram"));
    await withCurrentFrame(page, async (frame) => {
      await frame.locator("[data-sphinx-preview-theme-toggle]").click();
    });
    await waitFor("the four charts to be drawn again", async () => await withCurrentFrame(page, async (frame) => {
      const charts = await frame.evaluate(readPictures, ".myst-vega-diagram");
      return charts.length === 4 && charts.every((chart, index) => chart.drawn && chart.source !== before[index]!.source);
    }));
    await withCurrentFrame(page, async (frame) => {
      assert.equal(await frame.locator(".myst-vega-diagram .myst-vega-view").count(), 4, "one live view in each chart");
      assert.equal(await frame.locator(".myst-vega-diagram img").count(), 0, "no chart is an image");
      const texts = (await frame.evaluate(readPictures, ".myst-vega-diagram")).map((chart) => chart.text);
      for (const [index, title] of ["Revenue by region", "Parcels by depot", "Sales from a file", "Bars by letter"].entries()) {
        assert.ok(texts[index]!.includes(title), `chart ${index + 1} is not "${title}"`);
      }
      assert.match(texts[2]!, /January/u, "the chart of the CSV file has its values");
      await assertPageColours(frame);
      assert.deepEqual(await violationsOf(frame), [], "the charts broke no policy");
    });
    // A copy: the assertion would otherwise narrow `refused` to an empty array for the lines below.
    assert.deepEqual([...refused], [], "no chart broke the policy, from its first draw on");
    // The console recorder sees a refusal: an image from elsewhere, made on purpose.
    const probe = "https://example.invalid/probe.png";
    await withCurrentFrame(page, (frame) => frame.evaluate((address) => {
      window.document.body.append(Object.assign(new Image(), { src: address }));
    }, probe));
    await waitFor("the console to say the refusal made on purpose", () => refused.some((text) => text.includes(probe)));
  }, undefined, { "sales.csv": fixture("sales.csv"), "letters.vl.json": fixture("letters.vl.json") });
}
