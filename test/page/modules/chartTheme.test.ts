import * as assert from "node:assert/strict";
import { test } from "node:test";

import { type ChartTheme, chartCategories, chartThemeFrom, contrastRatio, labelColourOn } from "../../../src/page/modules/chartTheme";

const LIGHT = chartThemeFrom(() => "", "rgb(255, 255, 255)");
const DARK = chartThemeFrom(() => "", "rgb(30, 30, 30)");

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("contrastRatio is the WCAG ratio, symmetric, and 0 for a colour that cannot be read", () => {
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.equal(contrastRatio("#ffffff", "#000000"), 21);
  assert.equal(contrastRatio("rgb(255, 255, 255)", "#fff"), 1);
  assert.equal(contrastRatio("#2f6db5", "#ffffff").toFixed(2), "5.28");
  assert.equal(contrastRatio("nonsense", "#ffffff"), 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S4
test("the page theme gives its background as #rrggbb, with a light or dark fallback", () => {
  assert.equal(DARK.background, "#1e1e1e");
  assert.equal(chartThemeFrom(() => "", "rgb(31, 31, 31)").background, "#1f1f1f");
  assert.equal(chartThemeFrom(() => "", "rgba(10, 20, 30, 0.5)").background, "#0a141e");
  assert.equal(chartThemeFrom(() => "", "rgba(0, 0, 0, 0)").background, "#ffffff", "transparent counts as light");
  assert.equal(chartThemeFrom(() => "", "").background, "#ffffff");
  assert.equal(chartThemeFrom(() => "", "color(srgb 0 0 0)").background, "#1e1e1e", "an opaque dark colour that cannot be read");
});

/** The label colour and its contrast on each colour of the palette. */
function labels(theme: ChartTheme): Array<{ colour: string; label: string; ratio: string }> {
  return chartCategories(theme).map((colour) => {
    const label = labelColourOn(colour, theme);
    return { colour, label, ratio: contrastRatio(label, colour).toFixed(2) };
  });
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("the label colour on each light palette colour is the best of white, foreground and background", () => {
  assert.deepEqual(labels(LIGHT), [
    { colour: "#2f6db5", label: "#ffffff", ratio: "5.28" },
    { colour: "#d9822b", label: "#1f1f1f", ratio: "5.63" },
    { colour: "#3f9a68", label: "#1f1f1f", ratio: "4.74" },
    { colour: "#b6455f", label: "#ffffff", ratio: "5.24" },
    { colour: "#7a5ab8", label: "#ffffff", ratio: "5.27" },
    { colour: "#2e9aa6", label: "#1f1f1f", ratio: "4.94" },
    { colour: "#a08a1f", label: "#1f1f1f", ratio: "4.83" },
    { colour: "#6b7280", label: "#ffffff", ratio: "4.83" },
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("the label colour on each dark palette colour is the editor background", () => {
  assert.deepEqual(labels(DARK), [
    { colour: "#6aa7e8", label: "#1e1e1e", ratio: "6.59" },
    { colour: "#f0a85c", label: "#1e1e1e", ratio: "8.30" },
    { colour: "#6fcf97", label: "#1e1e1e", ratio: "8.77" },
    { colour: "#e57a93", label: "#1e1e1e", ratio: "5.98" },
    { colour: "#a78bda", label: "#1e1e1e", ratio: "5.83" },
    { colour: "#5cc8d4", label: "#1e1e1e", ratio: "8.47" },
    { colour: "#d8c35a", label: "#1e1e1e", ratio: "9.43" },
    { colour: "#9ca3af", label: "#1e1e1e", ratio: "6.57" },
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("every label reaches 4.5:1, with the fallback accents and with VS Code's default accents", () => {
  const lightDefault = { ...LIGHT, accent: "#006ab1" };
  const darkDefault = { ...DARK, accent: "#3794ff" };
  for (const theme of [LIGHT, DARK, lightDefault, darkDefault]) {
    for (const { colour, ratio } of labels(theme)) assert.ok(Number(ratio) >= 4.5, `${colour}: ${ratio}`);
  }
  assert.equal(labels(lightDefault)[0]!.ratio, "5.68");
  assert.equal(labels(darkDefault)[0]!.ratio, "5.43");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("a candidate that cannot be read is skipped, and the label is always #rrggbb", () => {
  assert.equal(labelColourOn("#2f6db5", { ...LIGHT, foreground: "var(--x)", background: "nonsense" }), "#ffffff");
  assert.equal(labelColourOn("#d9822b", { ...LIGHT, foreground: "rgb(31, 31, 31)" }), "#1f1f1f", "rgb() candidate, as hex");
  assert.equal(labelColourOn("not a colour", LIGHT), "#ffffff", "nothing to measure against: white");
});
