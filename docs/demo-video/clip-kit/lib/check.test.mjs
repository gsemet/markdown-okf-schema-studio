// Tests of the scenario checks: resolveChecks (defaults, refusals) and takeLines (the take's lines of check.json).
// Node built-ins only: no ffmpeg, no VS Code, no network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";

import { durationLine, resolveChecks, takeLines } from "./check.mjs";

const scenarioOf = (clip) => pathToFileURL(fileURLToPath(new URL(`../../clips/${clip}/scenario.mjs`, import.meta.url))).href;

test("resolveChecks gives the defaults and keeps what the scenario declares", () => {
  assert.deepEqual(resolveChecks(undefined), { editMode: "off", paste: true });
  assert.deepEqual(resolveChecks({}), { editMode: "off", paste: true });
  assert.deepEqual(resolveChecks({ editMode: "on", paste: false }), { editMode: "on", paste: false });
  assert.deepEqual(resolveChecks({ editMode: "on" }), { editMode: "on", paste: true });
});

test("resolveChecks refuses an unknown key and a value out of range, naming scenario.mjs", () => {
  assert.throws(() => resolveChecks({ edit: "on" }), { message: /^scenario\.mjs: checks\.edit is not a known check/u });
  assert.throws(() => resolveChecks({ editMode: "edit" }), { message: /^scenario\.mjs: checks\.editMode must be "on" or "off", got "edit"/u });
  assert.throws(() => resolveChecks({ paste: "no" }), { message: /^scenario\.mjs: checks\.paste must be true or false, got "no"/u });
  assert.throws(() => resolveChecks("on"), { message: /^scenario\.mjs: checks must be an object/u });
});

test("the shipped diagram-files-mermaid-plantuml-vega scenario is a reading mode clip with no paste", async () => {
  const diagramKinds = await import(scenarioOf("diagram-files-mermaid-plantuml-vega"));
  assert.deepEqual(resolveChecks(diagramKinds.checks), { editMode: "off", paste: false });
});

test("durationLine holds from 5 to 30 s, bounds included, and names the bounds", () => {
  for (const seconds of [5, 16, 30]) assert.equal(durationLine(seconds).ok, true, `${seconds} s is ok`);
  for (const seconds of [4.9, 30.1]) assert.equal(durationLine(seconds).ok, false, `${seconds} s is not ok`);
  assert.equal(durationLine(16).name, "mp4 duration within 5 to 30 s");
  assert.equal(durationLine(16).value, "16.000 s");
});

test("takeLines on a raw copy take gives the three lines of today, all passing", () => {
  const verify = { passed: true, notes: { readingMode: "off", pasteWidgets: 0 } };
  const lines = takeLines(verify);
  assert.deepEqual(
    lines.map((line) => line.name),
    ["scenario verify passed", "no paste-options widget after the paste", "Studio in reading mode at the start"],
  );
  assert.ok(lines.every((line) => line.ok));
  assert.deepEqual(takeLines({ ...verify, checks: { editMode: "off", paste: true } }), lines);
});

test("takeLines on a take with no paste in edit mode gives no paste line and the edit mode line", () => {
  const verify = { passed: true, checks: { editMode: "on", paste: false }, notes: { readingMode: "on" } };
  const lines = takeLines(verify);
  assert.deepEqual(
    lines.map((line) => line.name),
    ["scenario verify passed", "Studio in edit mode at the start"],
  );
  assert.ok(lines.every((line) => line.ok));
});

test("takeLines fails the start mode line when Studio was in the other mode, and the paste line on a widget", () => {
  const wrong = takeLines({ passed: true, checks: { editMode: "on", paste: false }, notes: { readingMode: "off" } });
  assert.equal(wrong.find((line) => line.name === "Studio in edit mode at the start").ok, false);
  const widget = takeLines({ passed: true, notes: { readingMode: "off", pasteWidgets: 1 } });
  assert.equal(widget.find((line) => line.name === "no paste-options widget after the paste").ok, false);
  assert.equal(takeLines({ passed: false, notes: { readingMode: "off", pasteWidgets: 0 } })[0].ok, false);
});

test("the shipped scenarios declare their checks: the drag, paste, raw copy, export, diff, grid, theme, renderings tour, radio, table, figure, frontmatter, modes, wide table, bundle frontmatter, keyboard-navigation and draw.io and Excalidraw files clips each their edit mode and paste", async () => {
  const drag = await import(scenarioOf("drag-list-item"));
  assert.deepEqual(resolveChecks(drag.checks), { editMode: "on", paste: false });
  const paste = await import(scenarioOf("paste-spreadsheet-cells"));
  assert.deepEqual(resolveChecks(paste.checks), { editMode: "on", paste: true });
  const raw = await import(scenarioOf("raw-copy-balance-edges"));
  assert.deepEqual(resolveChecks(raw.checks), { editMode: "off", paste: true });
  const exported = await import(scenarioOf("export-html"));
  assert.deepEqual(resolveChecks(exported.checks), { editMode: "off", paste: false });
  const diff = await import(scenarioOf("diff-side-by-side"));
  assert.deepEqual(resolveChecks(diff.checks), { editMode: "off", paste: false });
  const grid = await import(scenarioOf("slash-menu-grid"));
  assert.deepEqual(resolveChecks(grid.checks), { editMode: "on", paste: false });
  const theme = await import(scenarioOf("theme-switch"));
  assert.deepEqual(resolveChecks(theme.checks), { editMode: "off", paste: false });
  const tour = await import(scenarioOf("advanced-renderings-tour"));
  assert.deepEqual(resolveChecks(tour.checks), { editMode: "off", paste: false });
  const radio = await import(scenarioOf("radio-buttons"));
  assert.deepEqual(resolveChecks(radio.checks), { editMode: "off", paste: false });
  const table = await import(scenarioOf("table-anchors"));
  assert.deepEqual(resolveChecks(table.checks), { editMode: "on", paste: false });
  const figure = await import(scenarioOf("figure-editor"));
  assert.deepEqual(resolveChecks(figure.checks), { editMode: "on", paste: false });
  const frontmatter = await import(scenarioOf("okf-frontmatter"));
  assert.deepEqual(resolveChecks(frontmatter.checks), { editMode: "on", paste: false });
  const modes = await import(scenarioOf("block-editor-modes"));
  assert.deepEqual(resolveChecks(modes.checks), { editMode: "on", paste: false });
  const wide = await import(scenarioOf("wide-table-auto-width"));
  assert.deepEqual(resolveChecks(wide.checks), { editMode: "off", paste: false });
  const bundleFrontmatter = await import(scenarioOf("okf-schema-bundle-frontmatter"));
  assert.deepEqual(resolveChecks(bundleFrontmatter.checks), { editMode: "on", paste: false });
  const keyboard = await import(scenarioOf("keyboard-navigation"));
  assert.deepEqual(resolveChecks(keyboard.checks), { editMode: "off", paste: false });
  const diagramFiles = await import(scenarioOf("drawio-excalidraw-files"));
  assert.deepEqual(resolveChecks(diagramFiles.checks), { editMode: "off", paste: false });
});
