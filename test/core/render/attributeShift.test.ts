import * as assert from "node:assert/strict";
import { test } from "node:test";

import { shiftAttributes } from "../../../src/core/render/attributeShift";

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S11
test("shiftAttributes renumbers the line, identifier and block attributes of start tags", () => {
  const html = [
    '<p data-line="10" data-end-line="12" data-sphinx-source-line="10" data-sphinx-preview-block="source-block-4">x</p>',
    '<button id="myst-tab-20-1" aria-controls="myst-tabpanel-20-1"></button>',
    '<span id="myst-radio-30" aria-labelledby="myst-radio-30-label" data-myst-radio-group="myst-radio-group-30"></span>',
  ].join("\n");
  const shifted = shiftAttributes(html, { lines: 5, blocks: 2 });
  assert.match(shifted, /data-line="15" data-end-line="17" data-sphinx-source-line="15" data-sphinx-preview-block="source-block-6"/u);
  assert.match(shifted, /id="myst-tab-25-1" aria-controls="myst-tabpanel-25-1"/u);
  assert.match(shifted, /id="myst-radio-35" aria-labelledby="myst-radio-35-label" data-myst-radio-group="myst-radio-group-35"/u);
  assert.equal(shiftAttributes(shifted, { lines: -5, blocks: -2 }), html, "a shift back restores the text");
  assert.equal(shiftAttributes(html, { lines: 0, blocks: 0 }), html, "no shift is the same text");
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S11
test("shiftAttributes leaves alone the same words anywhere but in the named attributes", () => {
  const html = [
    '<p data-line="3" title="data-line=&quot;5&quot; myst-tab-20-0 source-block-3">data-line="5" myst-tab-20-0 myst-radio-5 source-block-3</p>',
    '<pre><code data-line="4">&lt;p data-line="5" id="myst-tab-20-0"&gt; studio-math-style-2</code></pre>',
    '<!-- <p data-line="5" data-sphinx-preview-block="source-block-3"> -->',
    '<a href="#myst-tab-20-0" data-line="x" id="myst-tab-20-0 notes" data-sphinx-preview-block="source-block-x">a > b</a>',
  ].join("\n");
  const shifted = shiftAttributes(html, { lines: 7, blocks: 7 });
  const expected = html
    .replace('data-line="3"', 'data-line="10"')
    .replace('data-line="4"', 'data-line="11"')
    .replace('id="myst-tab-20-0 notes"', 'id="myst-tab-27-0 notes"');
  assert.equal(shifted, expected);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S11
test("shiftAttributes reads a start tag whose quoted value holds a greater-than sign", () => {
  const html = '<p title="a > b" data-line="3">x</p>';
  assert.equal(shiftAttributes(html, { lines: 1 }), '<p title="a > b" data-line="4">x</p>');
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S11
test("shiftAttributes renames math style classes by token, in class attributes only", () => {
  const html = '<span class="katex studio-math-style-0" data-line="2">studio-math-style-0</span><span class="studio-math-style-1x"></span>';
  const renamed = shiftAttributes(html, { mathClasses: new Map([["studio-math-style-0", "studio-math-style-3"]]) });
  assert.equal(renamed, '<span class="katex studio-math-style-3" data-line="2">studio-math-style-0</span><span class="studio-math-style-1x"></span>');
});
