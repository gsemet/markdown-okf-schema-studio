import * as assert from "node:assert/strict";
import { test } from "node:test";

import { previewHtml } from "../mapping/rawCopyFrames";

// The render takes no palette mode: a construct a mode does not offer to insert is rendered all the same.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S9
test("a chart, a PlantUML diagram and a tab set are rendered whatever the palette offers", async () => {
  const source = [
    "```vega-lite", "{\"data\": {\"values\": []}, \"mark\": \"bar\"}", "```", "",
    "```plantuml", "@startuml", "Alice -> Bob: Hello", "@enduml", "```", "",
    "::::{tab-set}", ":::{tab-item} One", "Content", ":::", "::::", "",
  ].join("\n");
  const html = await previewHtml(source);
  assert.match(html, /class="myst-diagram-figure myst-vega-figure"/u);
  assert.match(html, /class="myst-diagram-figure myst-plantuml-figure"/u);
  assert.match(html, /class="myst-tab-set"/u);
  assert.match(html, /class="myst-tab-panel"/u);
});
