/**
 * The built-in PlantUML runtime of the page (`src/page/modules/plantumlPreview.ts`), run as bundled
 * in the fake page with the engine replaced by one that says which variant it was asked to draw.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { bundleEntry, EntryDocument, runEntry, THEME_SWITCHING } from "./entryHarness";

const ENGINE_STAND_IN = `
export const renderToString = (lines, onSuccess, onError, options) => {
  // The small drawing before each one, of another type, is no drawing of a diagram.
  if (lines[0] !== "@startjson") globalThis.engineCalls.push(options.dark);
  onSuccess("<svg>" + (options.dark ? "dark" : "light") + "</svg>");
};
`;

// The toolbar's button fades the colours: the computed background is still the old one when the
// theme attribute changes, and the end of the fade only takes the switching mark back.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-006#S6
test("after the toolbar's theme switch PlantUML draws the other variant once the colours have faded", async () => {
  const bundle = await bundleEntry("src/page/modules/plantumlPreview.ts", {
    "@plantuml/core": ENGINE_STAND_IN,
    "@plantuml/core/themes.js": "",
    "@plantuml/core/openiconic.js": "",
  });
  const document = new EntryDocument();
  const diagram = document.diagram("myst-plantuml-diagram", "Alice -> Bob");
  let background = "rgb(255, 255, 255)";
  const engineCalls: boolean[] = [];
  const run = runEntry(bundle, document, (name) => (name === "background-color" ? background : ""), { engineCalls });
  const shown = (): string => decodeURIComponent(diagram.querySelector("img")?.getAttribute("src") ?? "");
  await run.settle();
  assert.match(shown(), /light/u);

  run.changeAttribute(document, THEME_SWITCHING, "true");
  run.changeAttribute(document, "data-sphinx-preview-theme-mode", "dark");
  await run.settle();
  assert.deepEqual(engineCalls, [false], "nothing is drawn while the colours fade");
  background = "rgb(30, 30, 30)";
  run.changeAttribute(document, THEME_SWITCHING, null);
  await run.settle();
  assert.deepEqual(engineCalls, [false, true]);
  assert.match(shown(), /dark/u);
});
