/**
 * The chart runtime of the page (`src/page/modules/vegaPreview.ts`), run as bundled in the fake
 * page with the chart mount replaced by one the test ends itself, so the test decides when a
 * drawing ends.
 */
import assert from "node:assert/strict";
import { before, test } from "node:test";

import { bundleEntry, EntryDocument, runEntry, THEME_SWITCHING } from "./entryHarness";

const VEGA_VIEW_STAND_IN = `
export const mountChart = (kind, source, theme) => new Promise((resolve) => globalThis.chartCalls.push({
  dark: theme.dark,
  end: (text) => {
    const host = document.createElement("div");
    host.textContent = text;
    resolve({ view: { finalize: () => {} }, host });
  },
}));
`;

let bundle = "";
before(async () => {
  bundle = await bundleEntry("src/page/modules/vegaPreview.ts", { "./vegaView": VEGA_VIEW_STAND_IN });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S5
test("a theme change during a chart drawing is drawn after it, and the earlier drawing is kept", async () => {
  const document = new EntryDocument();
  const chart = document.diagram("myst-vega-diagram", "{\"mark\":\"bar\"}");
  let background = "#ffffff";
  const calls: Array<{ end(text: string): void }> = [];
  const run = runEntry(bundle, document, (name) => (name === "background-color" ? background : ""), { chartCalls: calls });
  const changeTheme = async (colour: string): Promise<void> => {
    background = colour;
    run.observers.forEach((notify) => notify());
    await run.settle();
  };

  await run.settle();
  await changeTheme("#101010");
  assert.equal(calls.length, 1, "the new theme is not drawn while the first drawing runs");
  calls[0]!.end("light");
  await run.settle();
  assert.equal(chart.textContent, "light", "the first drawing is shown until the new one ends");
  assert.equal(calls.length, 2, "then the new theme is drawn");
  calls[1]!.end("dark");
  await run.settle();
  assert.equal(chart.textContent, "dark");
  assert.equal(chart.dataset.renderState, "rendered");

  await changeTheme("#ffffff");
  assert.equal(calls.length, 2, "the earlier drawing was kept: it is not drawn again");
  assert.equal(chart.textContent, "light");
});

// The toolbar's button fades the colours: the page's colour variables change at once, the computed
// background only at the end of the fade, which takes the switching mark back.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S2
test("after the toolbar's theme switch a chart is drawn in the new theme once the colours have faded", async () => {
  const document = new EntryDocument();
  document.diagram("myst-vega-diagram", "{\"mark\":\"bar\"}");
  const tokens: Record<string, string> = { "background-color": "rgb(255, 255, 255)", "--studio-editor-foreground": "#1f1f1f" };
  const calls: Array<{ dark: boolean; end(text: string): void }> = [];
  const run = runEntry(bundle, document, (name) => tokens[name] ?? "", { chartCalls: calls });
  await run.settle();
  calls[0]!.end("light");
  await run.settle();

  run.changeAttribute(document, THEME_SWITCHING, "true");
  tokens["--studio-editor-foreground"] = "#e6e6e6";
  run.changeAttribute(document, "data-sphinx-preview-theme-mode", "dark");
  await run.settle();
  assert.equal(calls.length, 1, "nothing is drawn while the colours fade");
  tokens["background-color"] = "rgb(16, 16, 16)";
  run.changeAttribute(document, THEME_SWITCHING, null);
  await run.settle();
  assert.deepEqual(calls.map((call) => call.dark), [false, true]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S2
test("a chart drawn while the colours fade does not hide the theme change from the charts drawn before", async () => {
  const document = new EntryDocument();
  document.diagram("myst-vega-diagram", "{\"mark\":\"bar\"}");
  const tokens: Record<string, string> = { "background-color": "rgb(255, 255, 255)", "--studio-editor-foreground": "#1f1f1f" };
  const calls: Array<{ dark: boolean; end(text: string): void }> = [];
  const run = runEntry(bundle, document, (name) => tokens[name] ?? "", { chartCalls: calls });
  await run.settle();
  calls[0]!.end("light");
  await run.settle();

  run.changeAttribute(document, THEME_SWITCHING, "true");
  tokens["--studio-editor-foreground"] = "#e6e6e6";
  tokens["background-color"] = "rgb(16, 16, 16)";
  // A content patch near the end of the fade: the pass of its new chart already reads the new theme.
  const added = document.diagram("myst-vega-diagram", "{\"mark\":\"line\"}");
  document.fire("studio:content-replaced", { detail: { roots: [added] } });
  await run.settle();
  calls[1]!.end("new");
  await run.settle();
  run.changeAttribute(document, THEME_SWITCHING, null);
  await run.settle();
  assert.deepEqual(calls.map((call) => call.dark), [false, true, true], "the chart drawn before is drawn in the new theme");
});
