import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  insertPointAfterLine,
  linkPanelOf,
  openBlockEditorWithSource,
  paletteButton,
  paletteOf,
  plainClick,
  sourceReply,
  stubExecCommand,
} from "./runtimeTestSupport";

/** The edition palette actions that rewrite the current line, the caret measure after a key, and where the palette sits. */

test("T25: Checkbox and HTML table edit the text box as one undo step each", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "buy milk";
  textarea.setSelectionRange(3, 3);
  paletteButton(harness, "checkbox").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "- [ ] buy milk");
  assert.equal(calls.length, 1);
  paletteButton(harness, "checkbox").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "- buy milk");
  textarea.value = "| a | b |\n| :--- | ---: |\n| 1 | 2 |";
  textarea.setSelectionRange(2, 2);
  calls.length = 0;
  paletteButton(harness, "htmlTable").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value.startsWith("<table>\n  <thead>"), true);
  assert.equal(textarea.value.includes('<td align="right">2</td>'), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, "insertText");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-130#S5
test("Option turns the line into an option item and back as one undo step each", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "pick one";
  textarea.setSelectionRange(3, 3);
  paletteButton(harness, "option").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "- ( ) pick one");
  assert.equal(calls.length, 1);
  paletteButton(harness, "option").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "- pick one");
  assert.equal(calls.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S5
test("the key release of a typed key does not measure the caret again; a caret move does", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph!";
  textarea.setSelectionRange(17, 17);
  textarea.dispatch("input");
  // The caret is measured with a mirror of the text box, which reads the box itself.
  const afterInput = textarea.rectReadCount;
  assert.ok(afterInput > 0, "typing measures the caret");
  textarea.dispatch("keyup", { key: "!" });
  assert.equal(textarea.rectReadCount, afterInput, "same text, caret and scroll: no second measure");
  textarea.setSelectionRange(3, 3);
  textarea.dispatch("keyup", { key: "ArrowLeft" });
  assert.ok(textarea.rectReadCount > afterInput, "a caret move measures again");
});

/** An open editor with a small sticky palette, 14 px being the line its stylesheet gives it. */
function openStickyPalette() {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const frame = textarea.parentElement!;
  const palette = paletteOf(harness)!;
  const host = palette.parentElement!;
  palette.computedStyle = { position: "sticky", top: "14px" };
  palette.height = 30;
  return { harness, textarea, frame, palette, host };
}

const rootPadding = (harness: RuntimeHarness): string =>
  harness.documentElement.style.getPropertyValue("scroll-padding-top");

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S3
test("a frame taller than the viewport sticks its palette under the sticky band as it shows", () => {
  const { harness, frame, palette, host } = openStickyPalette();
  const line = () => [
    host.getAttribute("data-sphinx-palette-top"),
    host.style.getPropertyValue("--sphinx-preview-palette-top"),
  ];
  const resize = () => harness.dispatchWindow("resize");
  resize();
  assert.deepEqual(line(), [null, ""], "a frame that fits the viewport has no line of its own");
  frame.height = 400;
  resize();
  assert.deepEqual(line(), ["true", "0px"], "the band is hidden: the top of the viewport");
  harness.stickyHeadings.hidden = false;
  harness.stickyHeadings.height = 20;
  harness.dispatchWindow("scroll");
  assert.deepEqual(line(), ["true", "136px"], "measured again when the band shows: its visible bottom");

  // A button under the floating toolbar keeps the line below the toolbar.
  harness.stickyHeadings.hidden = true;
  harness.toolbar.rectProvider = () => ({ top: 12, height: 40, bottom: 52, left: 0, width: 200 });
  resize();
  assert.deepEqual(line(), ["true", "0px"], "no button shares columns with the toolbar");
  const button = { getBoundingClientRect: () => ({ top: 0, left: 10, right: 30, width: 20, height: 20 }) };
  Object.assign(palette, { querySelectorAll: () => [button] });
  harness.dispatchWindow("scroll");
  assert.deepEqual(line(), ["true", "0px"], "a plain scroll does not measure the line again");
  palette.height = 31;
  resize();
  assert.deepEqual(line(), [null, ""], "measured again when the bar changes");

  Object.assign(palette, { querySelectorAll: () => [] });
  palette.height = 30;
  resize();
  assert.deepEqual(line(), ["true", "0px"]);
  frame.height = 50;
  resize();
  assert.deepEqual(line(), [null, ""], "a frame short again gives the line back");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S6
test("the root keeps a scroll padding only while a small palette is stuck over the box", () => {
  const { harness, frame, palette } = openStickyPalette();
  const scroll = () => harness.dispatchWindow("scroll");
  const calc = (extra: number) => "calc(max(var(--sphinx-preview-reading-offset, 0px), "
    + `var(--sphinx-preview-toolbar-bottom, 0px)) + ${extra}px)`;
  frame.top = 10;
  palette.top = 0;
  scroll();
  assert.equal(rootPadding(harness), calc(42), "stuck over the box: the line, the bar and 12 px");
  frame.top = 33;
  harness.dispatchWindow("resize");
  assert.equal(rootPadding(harness), "", "a palette above the frame");
  frame.top = 10;
  scroll();
  assert.equal(rootPadding(harness), calc(42), "on every scroll");
  palette.height = 60;
  scroll();
  assert.equal(rootPadding(harness), "", "a tall palette");

  // A tall frame: the line under the sticky band (the top of the pane here), the bar and 8 px.
  palette.height = 30;
  frame.height = 400;
  scroll();
  assert.equal(rootPadding(harness), "52px");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S8
test("a panel that opens scrolls no further than where the host's top meets the usable top", () => {
  const harness = createRuntimeHarness();
  harness.windowState.scrollY = 200;
  harness.dispatchWindow("scroll");
  harness.flushFrames();
  const textarea = openBlockEditorWithSource(harness);
  const host = paletteOf(harness)!.parentElement!;
  const frame = textarea.parentElement!;
  const scrolledAt = harness.windowState.scrollY;
  const frameTop = frame.getBoundingClientRect().top;
  frame.rectProvider = () => ({
    top: frameTop - (harness.windowState.scrollY - scrolledAt), height: 40, bottom: frameTop + 40, left: 0, width: 200,
  });
  // The usable top is the reading offset, 116 px here: the host has 20 px of room, the frame far more.
  assert.ok(frameTop >= 156, `the frame has more room above it than the host: ${frameTop}`);
  host.rectProvider = () => ({ top: 136, height: 100, bottom: 236 });
  // The panel goes in above the text box and pushes it 40 px down.
  textarea.rectProvider = () => ({ top: linkPanelOf(harness)?.parentElement ? 140 : 100, height: 40 });
  const before = harness.windowState.scrollY;
  paletteButton(harness, "link").dispatch("click", plainClick());
  assert.ok(linkPanelOf(harness), "the link panel is open");
  assert.equal(harness.windowState.scrollY - before, 20, "the room ends at the host's top, not the frame's");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S2
test("an insertion editor, from an insert point or from Start writing, has the palette above it", () => {
  const places: Array<[string, RuntimeHarness, number]> = [
    ["insert point", createRuntimeHarness({ savedState: { editMode: true } }), 52],
    ["Start writing", createRuntimeHarness({
      emptyBody: true, previewStatus: "success", savedState: { editMode: true },
    }), 0],
  ];
  for (const [name, harness, line] of places) {
    insertPointAfterLine(harness, line).childElements[0].dispatch("click", plainClick());
    sourceReply(harness, "");
    const palette = paletteOf(harness);
    assert.ok(palette, name);
    const siblings: RuntimeElement[] = [...palette.parentElement!.childElements];
    assert.equal(siblings[0], palette, name + ": above");
    assert.equal(siblings[1].getAttribute("data-sphinx-preview-block-editor"), "true", name + ": the frame");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-130#S4
test("Checkbox edits the text box as one undo step each way", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "buy milk";
  textarea.setSelectionRange(3, 3);
  paletteButton(harness, "checkbox").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "- [ ] buy milk");
  assert.equal(calls.length, 1);
  paletteButton(harness, "checkbox").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "- buy milk");
  assert.equal(calls.length, 2);
});
