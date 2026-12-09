import * as assert from "node:assert/strict";
import { test } from "node:test";

import { authorFontSize } from "../../../src/page/modules/mermaidAuthorSize";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S9
test("the font size of an init directive is the author's size, as a CSS length", () => {
  assert.equal(authorFontSize("%%{init: {'themeVariables': {'fontSize': '20px'}}}%%\ngraph TD; A-->B"), "20px");
  assert.equal(authorFontSize('%%{init: {"themeVariables": {"fontSize": "18pt"}}}%%\ngraph TD'), "18pt");
  assert.equal(authorFontSize('%%{initialize: {"themeVariables": {"fontSize": 22}}}%%\ngraph TD'), "22px", "a bare number is pixels");
  assert.equal(
    authorFontSize("%%{init: {'themeVariables': {'fontSize': '10px'}}}%%\n%%{init: {'themeVariables': {'fontSize': '12px'}}}%%\ngraph TD"),
    "12px",
    "the last directive wins, as in Mermaid",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S9
test("the font size of a front matter config is the author's size", () => {
  const source = ["---", "config:", "  themeVariables:", "    fontSize: 20px", "---", "graph TD; A-->B"].join("\n");
  assert.equal(authorFontSize(source), "20px");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S9
test("no size, an unreadable directive or an unsafe value gives no size, so the pinned size applies", () => {
  assert.equal(authorFontSize("graph TD; A-->B"), undefined);
  assert.equal(authorFontSize("%%{init: not json}%%\ngraph TD"), undefined);
  assert.equal(authorFontSize("%%{init: {'themeVariables': {'primaryColor': '#fff'}}}%%\ngraph TD"), undefined);
  assert.equal(authorFontSize("%%{init: {'themeVariables': {'fontSize': 'calc(1px)'}}}%%\ngraph TD"), undefined);
  assert.equal(authorFontSize("%%{init: {'themeVariables': {'fontSize': 'red;color:blue'}}}%%\ngraph TD"), undefined);
});
