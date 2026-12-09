import assert from "node:assert/strict";
import { test } from "node:test";

import { displaySize, drawnSize } from "../../../src/page/modules/mermaidDisplaySize";

const imageOf = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S8
test("the size of a drawing is the size of its viewBox, whatever its origin", () => {
  assert.deepEqual(drawnSize(imageOf('<svg id="x" viewBox="0 0 661.5 554">')), { width: 661.5, height: 554 });
  assert.deepEqual(drawnSize(imageOf('<svg viewBox="-8 -12.5 400 200">')), { width: 400, height: 200 });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S8
test("a drawing with no usable viewBox has no size, and is shown as drawn", () => {
  assert.equal(drawnSize(imageOf("<svg>nothing</svg>")), undefined);
  assert.equal(drawnSize(imageOf('<svg viewBox="0 0 0 0">')), undefined);
  assert.equal(displaySize(imageOf("<svg>nothing</svg>"), 0.7), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S8
test("the display size is the drawing's size times the scale, in whole pixels", () => {
  assert.deepEqual(displaySize(imageOf('<svg viewBox="0 0 661 554">'), 0.7), { width: 463, height: 388 });
  assert.deepEqual(displaySize(imageOf('<svg viewBox="0 0 100 100">'), 1), { width: 100, height: 100 });
});
