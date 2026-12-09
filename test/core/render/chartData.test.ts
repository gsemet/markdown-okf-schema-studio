import * as assert from "node:assert/strict";
import { test } from "node:test";

import { chartDataUrls, chartKindOf, isRemoteDataUrl, parseChartSource } from "../../../src/core/render/chartData";
import { inlineChartFiles, parseDelimited } from "../../../src/core/render/chartInline";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S2
test("chartKindOf names the chart of a vega-lite or vega fence, directive or image link and nothing else", () => {
  assert.equal(chartKindOf({ type: "code", lang: "vega-lite" }), "vega-lite");
  assert.equal(chartKindOf({ type: "code", lang: "Vega" }), "vega");
  assert.equal(chartKindOf({ type: "code", lang: "json" }), undefined);
  assert.equal(chartKindOf({ type: "code" }), undefined);
  assert.equal(chartKindOf({ type: "mystDirective", name: "vega-lite" }), "vega-lite");
  assert.equal(chartKindOf({ type: "mystDirective", name: "Vega" }), "vega");
  assert.equal(chartKindOf({ type: "mystDirective", name: "mermaid" }), undefined);
  assert.equal(chartKindOf({ type: "image", url: "c.vl.json" }), "vega-lite");
  assert.equal(chartKindOf({ type: "image", url: "dir/C.VG.JSON" }), "vega");
  assert.equal(chartKindOf({ type: "image", url: "d.json" }), undefined);
  assert.equal(chartKindOf({ type: "image", url: "https://x/c.vl.json" }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S3
test("parseChartSource reads a JSON or YAML object and gives the reason for anything else", () => {
  const json = parseChartSource('{ "mark": "bar", "data": { "values": [{ "a": 1 }] } }');
  assert.ok(json.ok && json.spec.mark === "bar");
  const yaml = parseChartSource("mark: bar\ndata:\n  values:\n    - a: 1\n");
  assert.ok(yaml.ok);
  assert.deepEqual(yaml.spec.data, { values: [{ a: 1 }] });
  for (const bad of ["", "   \n", "[1, 2]", "just text", "{ \"mark\": ", "a: [unclosed"]) {
    const result = parseChartSource(bad);
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.ok((result as { error: string }).error.length > 0);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S2
test("chartDataUrls lists the url of every data source, nested views and lookups included", () => {
  const spec = {
    data: { url: "data/main.csv" },
    layer: [{ data: { url: "data/layer.json" }, mark: "line" }, { mark: "point" }],
    transform: [{ lookup: "id", from: { data: { url: "data/lookup.csv" }, key: "id" } }],
    datasets: { inline: [{ url: "not-a-source" }] },
  };
  assert.deepEqual(chartDataUrls(spec), ["data/main.csv", "data/layer.json", "data/lookup.csv"]);
  assert.deepEqual(chartDataUrls({ data: [{ name: "a", url: "a.csv" }, { name: "b", values: [] }, { name: "c", url: "a.csv" }] }), ["a.csv"]);
  assert.deepEqual(chartDataUrls({ data: { values: [{ x: 1 }] } }), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S2
test("isRemoteDataUrl is true for a scheme or a protocol-relative url and false for a path", () => {
  for (const url of ["https://example.com/a.csv", "http://x/y", "file:///etc/passwd", "//cdn/x.json", "data:text/csv,a", "HTTPS://X"]) {
    assert.equal(isRemoteDataUrl(url), true, url);
  }
  for (const url of ["a.csv", "data/a.csv", "./a.csv", "../a.csv", "/abs/a.csv"]) {
    assert.equal(isRemoteDataUrl(url), false, url);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S1
test("parseDelimited reads quoted fields, CRLF and a byte order mark, and types numbers and booleans", () => {
  const rows = parseDelimited('﻿name,count,flag,note\r\n"Smith, J",3,true,"say ""hi"""\r\nLee,4.5e1,false,\r\n\r\n', ",");
  assert.deepEqual(rows, [
    { name: "Smith, J", count: 3, flag: true, note: 'say "hi"' },
    { name: "Lee", count: 45, flag: false, note: null },
  ]);
  assert.deepEqual(parseDelimited("a\tb\n1\t2", "\t"), [{ a: 1, b: 2 }]);
  assert.deepEqual(parseDelimited("", ","), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S2
test("inlineChartFiles puts the rows of each read file into values and leaves no url", () => {
  const spec = { data: { url: "d.csv" }, layer: [{ data: { url: "j.json", format: { type: "json", property: "rows" } } }] };
  const out = inlineChartFiles(spec, { files: { "d.csv": "x,y\n1,2\n", "j.json": '{"rows":[{"k":1}]}' } }) as typeof spec & Record<string, never>;
  assert.deepEqual(out.data, { values: [{ x: 1, y: 2 }] });
  assert.deepEqual(out.layer[0]!.data, { values: { rows: [{ k: 1 }] }, format: { type: "json", property: "rows" } });
  assert.equal(JSON.stringify(out).includes("url"), false);
  assert.equal(spec.data.url, "d.csv", "the parsed spec is not changed");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S2
test("inlineChartFiles refuses a remote url, a refused file, an unread file and a format it does not read", () => {
  assert.throws(() => inlineChartFiles({ data: { url: "https://example.com/a.csv" } }, {}), /Remote chart data is not loaded: https:\/\/example\.com\/a\.csv/u);
  assert.throws(() => inlineChartFiles({ data: { url: "//cdn/a.json" } }, { files: { "//cdn/a.json": "[]" } }), /Remote chart data is not loaded/u);
  assert.throws(() => inlineChartFiles({ data: { url: "../x.csv" } }, { errors: { "../x.csv": "Chart data file ../x.csv is outside the folders the preview reads." } }), /outside the folders/u);
  assert.throws(() => inlineChartFiles({ data: { url: "a.csv" } }, {}), /was not read by the preview/u);
  assert.throws(() => inlineChartFiles({ data: { url: "a.dat", format: { type: "topojson" } } }, { files: { "a.dat": "{}" } }), /format topojson, which the preview does not read/u);
  assert.throws(() => inlineChartFiles({ data: { url: "a.json" } }, { files: { "a.json": "{oops" } }), /is not valid JSON/u);
});

const SELF_REFERENCE = "A chart specification cannot contain itself: a YAML alias points back into its own anchor.";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S6
test("parseChartSource refuses a spec whose YAML alias points into its own anchor, a single loop included", { timeout: 10_000 }, () => {
  for (const source of ["a: &a\n  b: *a\n  c: *a\n", "a: &a\n  - *a\n  - *a\n", "a: &a\n  b: *a\n"]) {
    assert.deepEqual(parseChartSource(source), { ok: false, error: SELF_REFERENCE }, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S6
test("parseChartSource still accepts an anchor reused elsewhere, with the same value", { timeout: 10_000 }, () => {
  const result = parseChartSource("base: &b {mark: bar}\nlayer: [*b, *b]\n");
  assert.ok(result.ok);
  assert.deepEqual(result.spec.layer, [{ mark: "bar" }, { mark: "bar" }]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-121#S6
test("chartDataUrls returns at once on a cyclic object and keeps the urls it reaches", { timeout: 10_000 }, () => {
  const cyclic: Record<string, unknown> = { data: { url: "a.csv" } };
  const layer: Record<string, unknown> = { data: { url: "b.csv" } };
  layer.a = cyclic;
  layer.b = cyclic;
  cyclic.layer = [layer, layer];
  assert.deepEqual(chartDataUrls(cyclic), ["a.csv", "b.csv"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S1
test("chartDataUrls lists an acyclic spec in order, a shared object included", () => {
  const shared = { data: { url: "s.csv" } };
  const spec = { data: { url: "first.csv" }, layer: [shared, { data: [{ url: "second.json" }], layer: [shared] }] };
  assert.deepEqual(chartDataUrls(spec), ["first.csv", "s.csv", "second.json"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S5
test("inlineChartFiles gives the rows of a data file as written, even one that names itself", { timeout: 10_000 }, () => {
  const text = '{"data":[{"url":"a.json"},{"url":"a.json"},{"url":"a.json"},{"url":"a.json"}]}';
  const inlined = inlineChartFiles({ data: { url: "a.json" } }, { files: { "a.json": text } });
  assert.deepEqual((inlined.data as { values: unknown }).values, JSON.parse(text));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S5
test("inlineChartFiles keeps a row field that looks like a data source as written", { timeout: 10_000 }, () => {
  const text = '[{"x":1,"data":{"url":"other.json"}}]';
  const inlined = inlineChartFiles({ data: { url: "rows.json" } }, { files: { "rows.json": text } });
  assert.deepEqual((inlined.data as { values: unknown }).values, JSON.parse(text));
});
