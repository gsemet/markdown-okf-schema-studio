import * as assert from "node:assert/strict";
import { test } from "node:test";

import { chartThemeFrom, rampLow } from "../../../src/page/modules/chartTheme";
import { loadVegaChart } from "./vegaBundle";

const { chartConfig, chartRuntime, createChartLoader, drawChart, sceneTooltips, vegaConfig, vegaLiteConfig } = loadVegaChart();

const LIGHT = chartThemeFrom((name) => ({ "--studio-editor-foreground": "#112233", "--studio-textLink-foreground": "#aa5500" })[name] ?? "", "rgb(255, 255, 255)");
const DARK = chartThemeFrom((name) => ({ "--studio-editor-foreground": "#ddeeff", "--studio-textLink-foreground": "#55aaff" })[name] ?? "", "rgb(30, 30, 30)");

const CONTEXT = { context: "dataflow" } as never;

const BARS = {
  data: { values: [{ category: "A", amount: 28 }, { category: "B", amount: 55 }] },
  mark: "bar",
  encoding: { x: { field: "category", type: "nominal" }, y: { field: "amount", type: "quantitative" } },
};

/** Runs `action` with `eval` and `new Function` refused, as the page's Content Security Policy does. */
async function withoutEval<T>(action: () => Promise<T>): Promise<T> {
  const original = globalThis.Function;
  const refuse = (): never => { throw new EvalError("Code generation from strings disallowed for this context"); };
  globalThis.Function = new Proxy(original, { construct: refuse, apply: refuse }) as FunctionConstructor;
  try {
    return await action();
  } finally {
    globalThis.Function = original;
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S2
test("a Vega-Lite spec draws an SVG whose text, bars and axes use the colours of the page", async () => {
  const light = await drawChart("vega-lite", JSON.stringify(BARS), LIGHT);
  assert.match(light, /^<svg[^>]*>/u);
  assert.match(light, /#112233/u, "the axis text follows the page foreground");
  assert.match(light, /#aa5500/u, "the bars follow the page accent");
  const dark = await drawChart("vega-lite", JSON.stringify(BARS), DARK);
  assert.match(dark, /#ddeeff/u);
  assert.notEqual(light, dark);
  assert.doesNotMatch(light, /<script|onload=|javascript:/iu);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S3
test("a YAML spec draws like its JSON twin", async () => {
  const yaml = "data:\n  values:\n    - {category: A, amount: 28}\n    - {category: B, amount: 55}\nmark: bar\nencoding:\n  x: {field: category, type: nominal}\n  y: {field: amount, type: quantitative}\n";
  assert.equal(await drawChart("vega-lite", yaml, LIGHT), await drawChart("vega-lite", JSON.stringify(BARS), LIGHT));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("a Vega spec draws an SVG too", async () => {
  const spec = {
    width: 120, height: 80,
    data: [{ name: "t", values: [{ k: "a", v: 3 }, { k: "b", v: 7 }] }],
    scales: [
      { name: "x", type: "band", domain: { data: "t", field: "k" }, range: "width", padding: 0.1 },
      { name: "y", domain: { data: "t", field: "v" }, nice: true, range: "height" },
    ],
    axes: [{ orient: "bottom", scale: "x" }, { orient: "left", scale: "y" }],
    marks: [{ type: "rect", from: { data: "t" }, encode: { enter: { x: { scale: "x", field: "k" }, width: { scale: "x", band: 1 }, y: { scale: "y", field: "v" }, y2: { scale: "y", value: 0 } } } }],
  };
  const svg = await drawChart("vega", JSON.stringify(spec), DARK);
  assert.match(svg, /^<svg/u);
  assert.match(svg, /#ddeeff/u, "the axis labels follow the page foreground");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-023#S1
test("charts with expressions draw with eval and new Function refused (the interpreter evaluates them)", async () => {
  const withExpressions = {
    data: { values: [{ a: 1 }, { a: 2 }, { a: 3 }] },
    transform: [{ calculate: "datum.a * 10 + length(toString(datum.a))", as: "b" }, { filter: "datum.b > 10" }],
    mark: "point",
    encoding: { x: { field: "a", type: "quantitative" }, y: { field: "b", type: "quantitative" }, size: { condition: { test: "datum.b > 20", value: 200 }, value: 50 } },
  };
  const vegaWithSignal = {
    width: 100, height: 60,
    signals: [{ name: "w", update: "width / 2" }],
    data: [{ name: "t", values: [{ v: 1 }, { v: 2 }], transform: [{ type: "formula", as: "d", expr: "datum.v * w" }] }],
    scales: [{ name: "y", domain: { data: "t", field: "d" }, range: "height" }],
    marks: [{ type: "symbol", from: { data: "t" }, encode: { enter: { y: { scale: "y", field: "d" }, size: { signal: "w + 10" } } } }],
  };
  await withoutEval(async () => {
    assert.throws(() => new Function("return 1"), EvalError, "the guard refuses new Function"); // nosemgrep: js-new-function -- the test checks that the guard refuses it
    assert.match(await drawChart("vega-lite", JSON.stringify(withExpressions), LIGHT), /^<svg/u);
    assert.match(await drawChart("vega", JSON.stringify(vegaWithSignal), LIGHT), /^<svg/u);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S3
test("an invalid spec rejects with the reason, and the draw of the next chart is not affected", async () => {
  await assert.rejects(drawChart("vega-lite", "{ not a spec", LIGHT), /neither valid JSON nor valid YAML/u);
  await assert.rejects(drawChart("vega-lite", "", LIGHT), /no specification/u);
  await assert.rejects(drawChart("vega-lite", JSON.stringify({ mark: "nonsense", data: { values: [] } }), LIGHT));
  await assert.rejects(drawChart("vega", JSON.stringify({ marks: [{ type: "rect", from: { data: "missing" } }] }), LIGHT));
  assert.match(await drawChart("vega-lite", JSON.stringify(BARS), LIGHT), /^<svg/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-021#S1
test("a chart draws the rows of a file the host read, even a CSV, with new Function refused", async () => {
  const spec = { data: { url: "data/rows.csv" }, mark: "bar", encoding: { x: { field: "category", type: "nominal" }, y: { field: "amount", type: "quantitative" } } };
  const files = { files: { "data/rows.csv": "category,amount\nAlpha,28\nBeta,55\n" } };
  const svg = await withoutEval(() => drawChart("vega-lite", JSON.stringify(spec), LIGHT, files));
  assert.match(svg, /Alpha/u);
  assert.match(svg, /Beta/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-021#S2
test("a remote url, a refused file and a file the host did not read each fail with a message", async () => {
  const draw = (url: string, chart = {}) => drawChart("vega-lite", JSON.stringify({ data: { url }, mark: "bar" }), LIGHT, chart);
  await assert.rejects(draw("https://example.com/a.csv"), /Remote chart data is not loaded: https:\/\/example\.com\/a\.csv/u);
  await assert.rejects(draw("../x.csv", { errors: { "../x.csv": "Chart data file ../x.csv is outside the folders the preview reads." } }), /outside the folders/u);
  await assert.rejects(draw("rows.csv"), /was not read by the preview/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-021#S1
test("the loader serves only the files it was given and only data images", async () => {
  const loader = createChartLoader({ files: { "a.csv": "x\n1" }, errors: { "b.csv": "refused" } });
  assert.equal(await loader.load("a.csv"), "x\n1");
  await assert.rejects(loader.load("b.csv"), /refused/u);
  await assert.rejects(loader.load("https://example.com/c.csv"), /Remote chart data is not loaded/u);
  await assert.rejects(loader.load("c.csv"), /was not read/u);
  assert.deepEqual(await loader.sanitize("data:image/png;base64,AAAA", CONTEXT), { href: "data:image/png;base64,AAAA" });
  await assert.rejects(loader.sanitize("https://example.com/i.png", CONTEXT), /Remote chart images are not loaded/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("the chart config follows the theme: dark and light palettes, page font and accent first", () => {
  const light = chartConfig(LIGHT) as { range: { category: string[] }; mark: { color: string }; font: string };
  const dark = chartConfig(DARK) as { range: { category: string[] } };
  assert.equal(light.range.category[0], "#aa5500");
  assert.equal(light.mark.color, "#aa5500");
  assert.equal(light.font, "sans-serif");
  assert.notDeepEqual(light.range.category.slice(1), dark.range.category.slice(1));
  assert.equal(chartThemeFrom(() => "", "rgb(0, 0, 0)").dark, true);
  assert.equal(chartThemeFrom(() => "", "rgba(0, 0, 0, 0)").dark, false);
});

const AT_14 = chartThemeFrom((name) => ({ "--studio-editor-foreground": "#112233" })[name] ?? "", "rgb(255, 255, 255)", "14px");
const AT_18 = chartThemeFrom((name) => ({ "--studio-editor-foreground": "#112233" })[name] ?? "", "rgb(255, 255, 255)", "18px");

type SizedConfig = {
  legend: Record<string, unknown>;
  axis: Record<string, unknown>;
  title: Record<string, unknown>;
  header: Record<string, unknown>;
  axisXDiscrete: Record<string, unknown>;
  mark: Record<string, unknown>;
};

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S6
test("the chart text sizes are ratios of the body font size: the table of values at 14 px", () => {
  const config = chartConfig(AT_14) as SizedConfig;
  assert.deepEqual(config.legend, {
    labelColor: "#112233", labelFont: "sans-serif", titleColor: "#112233", titleFont: "sans-serif",
    labelFontSize: 13, titleFontSize: 13.3, titleFontWeight: "bold",
    symbolSize: 118, symbolStrokeWidth: 2.5, rowPadding: 5.2, titlePadding: 4.8,
  });
  assert.equal(config.axis.labelFontSize, 11.9);
  assert.equal(config.axis.titleFontSize, 13.3);
  assert.equal(config.axis.titleFontWeight, "bold");
  assert.equal(config.axis.titlePadding, 6);
  assert.equal(config.title.fontSize, 16.1);
  assert.equal(config.title.fontWeight, "bold");
  assert.equal(config.title.subtitleFontSize, 12.6);
  assert.equal(config.header.labelFontSize, 11.9);
  assert.equal(config.header.titleFontSize, 13.3);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S6
test("the chart text sizes scale with the body font size (18 px)", () => {
  const config = chartConfig(AT_18) as SizedConfig;
  assert.equal(config.legend.labelFontSize, 16.7);
  assert.equal(config.axis.labelFontSize, 15.3);
  assert.equal(config.title.fontSize, 20.7);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S6
test("the body font size falls back to 13 when it is not a number above 0", () => {
  const fontSizeOf = (computed?: string): number => chartThemeFrom(() => "", "rgb(255, 255, 255)", computed).fontSize;
  assert.equal(fontSizeOf(), 13);
  assert.equal(fontSizeOf(""), 13);
  assert.equal(fontSizeOf("abc"), 13);
  assert.equal(fontSizeOf("0px"), 13);
  assert.equal(fontSizeOf("-4px"), 13);
  assert.equal(fontSizeOf("18px"), 18);
  assert.equal((chartConfig(chartThemeFrom(() => "", "rgb(255, 255, 255)", "abc")) as SizedConfig).legend.labelFontSize, 12.1);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S6
test("the subtitle takes the label colour, discrete x labels are horizontal, and there is no mark tooltip", () => {
  const config = chartConfig(AT_14) as SizedConfig;
  assert.equal(config.title.subtitleColor, "#112233");
  assert.equal(config.axisXDiscrete.labelAngle, 0);
  assert.equal(config.axisXDiscrete.labelOverlap, true);
  assert.equal("tooltip" in config.mark, false);
});

/** The opening tags of the SVG text elements whose content is `label`. */
function textTagsOf(svg: string, label: string): string[] {
  return [...svg.matchAll(/<text[^>]*>/gu)]
    .filter((match) => svg.slice(match.index + match[0].length).startsWith(label))
    .map((match) => match[0]);
}

/** The `font-size` of the SVG text elements whose content is `label`. */
function sizesOf(svg: string, label: string): string[] {
  return textTagsOf(svg, label).map((tag) => /font-size="([\d.]+)/u.exec(tag)?.[1] ?? "");
}

/** The `fill` of the SVG text elements whose content is `label`. */
function fillsOf(svg: string, label: string): string[] {
  return textTagsOf(svg, label).map((tag) => /\sfill="([^"]+)"/u.exec(tag)?.[1] ?? "");
}

/** A full Vega spec with one text mark, "Node label", with `encode` added to it and `config` to the spec. */
function textMarkSpec(encode: Record<string, unknown> = {}, config?: Record<string, unknown>): string {
  const enter = { x: { value: 10 }, y: { value: 10 }, text: { value: "Node label" }, ...encode };
  return JSON.stringify({ width: 120, height: 80, ...(config ? { config } : {}), marks: [{ type: "text", encode: { enter } }] });
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("a full Vega text mark with no colour is drawn in the page foreground and font, in light and dark", async () => {
  for (const theme of [LIGHT, DARK]) {
    const svg = await drawChart("vega", textMarkSpec(), theme);
    assert.deepEqual(fillsOf(svg, "Node label"), [theme.foreground]);
    assert.match(textTagsOf(svg, "Node label")[0]!, /font-family="sans-serif"/u);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("the fill of a full Vega text mark and the config.text.fill of the spec win over the foreground", async () => {
  const fillOf = async (spec: string): Promise<string[]> => fillsOf(await drawChart("vega", spec, DARK), "Node label");
  const marked = { fill: { value: "#ff00aa" } };
  const configured = { text: { fill: "#00aa55" } };
  assert.deepEqual(await fillOf(textMarkSpec(marked)), ["#ff00aa"]);
  assert.deepEqual(await fillOf(textMarkSpec({}, configured)), ["#00aa55"]);
  assert.deepEqual(await fillOf(textMarkSpec(marked, configured)), ["#ff00aa"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("the default fill of text marks is in the full Vega config only", () => {
  const text = { color: LIGHT.foreground, font: LIGHT.fontFamily };
  assert.deepEqual((vegaConfig(LIGHT) as Record<string, unknown>).text, { ...text, fill: LIGHT.foreground });
  assert.deepEqual((vegaLiteConfig(LIGHT) as Record<string, unknown>).text, text);
  assert.deepEqual((chartConfig(LIGHT) as Record<string, unknown>).text, text);
});

const COLOURED = {
  data: { values: [{ category: "A", amount: 28, kind: "Legend entry" }, { category: "B", amount: 55, kind: "Other entry" }] },
  mark: "bar",
  encoding: {
    x: { field: "category", type: "nominal" },
    y: { field: "amount", type: "quantitative" },
    color: { field: "kind", type: "nominal" },
  },
};

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S6
test("a Vega-Lite legend is drawn at the page-relative size, and its own config wins", async () => {
  const studio = await drawChart("vega-lite", JSON.stringify(COLOURED), AT_14);
  assert.deepEqual([...new Set(sizesOf(studio, "Legend entry"))], ["13"]);
  const own = await drawChart("vega-lite", JSON.stringify({ ...COLOURED, config: { legend: { labelFontSize: 9 } } }), AT_14);
  assert.deepEqual([...new Set(sizesOf(own, "Legend entry"))], ["9"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S6
test("a Vega legend takes the page-relative size, and a size of its own spec wins", async () => {
  const spec = (legend: Record<string, unknown>) => ({
    width: 120, height: 80,
    data: [{ name: "t", values: [{ k: "Legend entry", v: 3 }, { k: "Other entry", v: 7 }] }],
    scales: [{ name: "c", type: "ordinal", domain: { data: "t", field: "k" }, range: "category" }],
    legends: [{ fill: "c", ...legend }],
  });
  assert.deepEqual([...new Set(sizesOf(await drawChart("vega", JSON.stringify(spec({})), AT_14), "Legend entry"))], ["13"]);
  assert.deepEqual([...new Set(sizesOf(await drawChart("vega", JSON.stringify(spec({ labelFontSize: 9 })), AT_14), "Legend entry"))], ["9"]);
});

type Marked = { mark: Record<string, unknown>; events: Record<string, unknown> };

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S4
test("the Vega-Lite config gives every mark a tooltip, the Vega config none, and neither creates input widgets", () => {
  const lite = vegaLiteConfig(AT_14) as Marked;
  const full = vegaConfig(AT_14) as Marked;
  assert.equal(lite.mark.tooltip, true);
  assert.equal("tooltip" in full.mark, false, "the key cannot leak into the Vega config");
  assert.equal("tooltip" in (chartConfig(AT_14) as Marked).mark, false);
  assert.deepEqual(lite.events, { bind: "none" });
  assert.deepEqual(full.events, { bind: "none" });
  assert.equal(full.mark.color, AT_14.accent, "the Vega config keeps its mark colours");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S4
test("a Vega-Lite mark shows its encoded fields, and \"tooltip\": null on the mark shows none", async () => {
  const shown = await sceneTooltips("vega-lite", JSON.stringify(BARS), AT_14, "rect");
  assert.deepEqual(shown, [{ category: "A", amount: "28" }, { category: "B", amount: "55" }]);
  const off = await sceneTooltips("vega-lite", JSON.stringify({ ...BARS, mark: { type: "bar", tooltip: null } }), AT_14, "rect");
  assert.deepEqual(off, [null, null]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S4
test("a full Vega mark shows only the tooltip its encode defines", async () => {
  const mark = (type: string, encode: Record<string, unknown>) => ({
    type, from: { data: "t" }, encode: { enter: { x: { scale: "x", field: "k" }, y: { scale: "y", field: "v" }, ...encode } },
  });
  const spec = {
    width: 120, height: 80,
    data: [{ name: "t", values: [{ k: "a", v: 3 }, { k: "b", v: 7 }] }],
    scales: [
      { name: "x", type: "point", domain: { data: "t", field: "k" }, range: "width" },
      { name: "y", domain: { data: "t", field: "v" }, range: "height" },
    ],
    marks: [mark("symbol", { tooltip: { signal: "datum" } }), mark("line", {})],
  };
  const symbols = await sceneTooltips("vega", JSON.stringify(spec), AT_14, "symbol");
  assert.equal(symbols.length, 2);
  assert.ok(symbols.every((tooltip) => (tooltip as { k: string }).k !== undefined), "the symbol mark shows its datum");
  assert.deepEqual(await sceneTooltips("vega", JSON.stringify(spec), AT_14, "line"), [null, null], "the line mark defines none and shows none");
});

test("the runtime of a chart is the AST the headless drawing and the live view both run", async () => {
  const runtime = chartRuntime("vega-lite", JSON.stringify(BARS), AT_14);
  assert.ok(Array.isArray(runtime.operators), "a parsed runtime");
  await assert.rejects(async () => chartRuntime("vega-lite", "{ not a spec", AT_14), /neither valid JSON nor valid YAML/u);
});

type Ranged = { range: { heatmap: string[]; ramp: string[] } };
type Marks = Record<"path" | "shape" | "rule", { stroke: string }>;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("heatmap and ramp go from the near-background colour to the accent, in light and dark", () => {
  for (const theme of [LIGHT, DARK]) {
    const { range } = chartConfig(theme) as Ranged;
    assert.deepEqual(range.heatmap, [rampLow(theme), theme.accent]);
    assert.deepEqual(range.ramp, range.heatmap);
  }
  assert.equal(rampLow(chartThemeFrom(() => "", "rgb(255, 255, 255)")), "#eaf0f8", "the light theme with the fallback accent");
  assert.equal(rampLow(chartThemeFrom(() => "", "rgb(30, 30, 30)")), "#262c32", "the dark theme with the fallback accent");
  assert.deepEqual((vegaLiteConfig(LIGHT) as Ranged).range, (chartConfig(LIGHT) as Ranged).range, "Vega-Lite gets the ramps");
  assert.deepEqual((vegaConfig(DARK) as Ranged).range, (chartConfig(DARK) as Ranged).range, "full Vega gets the ramps");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("rampLow mixes 10% of the accent into the background, and falls back when a colour cannot be read", () => {
  const grey = { ...LIGHT, background: "rgb(100, 100, 100)", accent: "#c8c8c8" };
  assert.equal(rampLow(grey), "#6e6e6e", "rgb() background, #rrggbb accent");
  assert.equal(rampLow({ ...grey, background: "rgba(100, 100, 100, 0.5)" }), "#6e6e6e", "rgba() background");
  assert.equal(rampLow({ ...grey, background: "#646464", accent: "#ccc" }), "#6e6e6e", "#rrggbb background, #rgb accent");
  assert.equal(rampLow({ ...grey, accent: "#c8c8c8ff" }), "#6e6e6e", "#rrggbbaa accent");
  assert.equal(rampLow({ ...grey, accent: "rgba(200, 200, 200, 1)" }), "#6e6e6e", "rgba() accent");
  assert.equal(rampLow({ ...LIGHT, background: "rgba(0, 0, 0, 0)" }), "#eef3fa", "transparent background, light");
  assert.equal(rampLow({ ...DARK, background: "transparent" }), "#262c35", "unparsable background, dark");
  assert.equal(rampLow({ ...LIGHT, accent: "currentcolor" }), "#eef3fa", "unparsable accent, light");
  assert.equal(rampLow({ ...DARK, accent: "rgba(1, 2, 3, 0)" }), "#262c35", "transparent accent, dark");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("the links and rules of a full Vega spec are muted, and Vega-Lite config is unchanged", () => {
  const full = vegaConfig(LIGHT) as unknown as Marks;
  for (const mark of ["path", "shape", "rule"] as const) assert.equal(full[mark].stroke, LIGHT.muted, mark);
  const lite = vegaLiteConfig(LIGHT) as Record<string, unknown>;
  for (const mark of ["path", "shape", "rule"]) assert.equal(mark in lite, false, `Vega-Lite has no ${mark} config`);
  assert.equal("path" in chartConfig(LIGHT), false);
});

const HEAT = {
  data: { values: [{ x: "a", y: "u", v: 0 }, { x: "b", y: "u", v: 10 }] },
  mark: "rect",
  encoding: {
    x: { field: "x", type: "nominal" },
    y: { field: "y", type: "nominal" },
    color: { field: "v", type: "quantitative" },
  },
};

/** The cell fills of a drawn heatmap as `#rrggbb`, in the order drawn (the legend gradient is not a cell). */
function cellFills(svg: string): string[] {
  const toHex = (colour: string): string => {
    const channels = /^rgb\((\d+), ?(\d+), ?(\d+)\)$/u.exec(colour)?.slice(1).map(Number);
    return channels ? `#${channels.map((value) => value.toString(16).padStart(2, "0")).join("")}` : colour.toLowerCase();
  };
  return [...svg.matchAll(/class="mark-rect[^"]*"[\s\S]*?<\/g>/gu)]
    .flatMap((group) => [...group[0].matchAll(/<path[^>]*\sfill="([^"]+)"/gu)].map((match) => toHex(match[1]!)).filter((fill) => !fill.startsWith("url(")));
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
test("a Vega-Lite heatmap goes from the ramp's low end to the accent, and a spec's own range wins", async () => {
  const themed = cellFills(await drawChart("vega-lite", JSON.stringify(HEAT), LIGHT));
  assert.deepEqual(themed, [rampLow(LIGHT), LIGHT.accent]);
  const own = { ...HEAT, config: { range: { heatmap: ["#336699", "#ffcc00"] } } };
  assert.deepEqual(cellFills(await drawChart("vega-lite", JSON.stringify(own), LIGHT)), ["#336699", "#ffcc00"]);
});
