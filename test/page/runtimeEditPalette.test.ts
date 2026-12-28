import * as assert from "node:assert/strict";
import { test } from "node:test";

import { highlightLanguageNames } from "../../src/core/render/highlight";
import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  allDescendants,
  findButton,
  insertPointAfterLine,
  messagesAfter,
  openBlockEditorWithSource,
  openCompensatedEditor,
  openTableCellEditorForTab,
  PALETTE_CLASS,
  paletteButton,
  paletteMenu,
  paletteOf,
  shiftKey,
  sourceReply,
  stubExecCommand,
  trackFocus,
  typeKey,
} from "./runtimeTestSupport";

/**
 * The edition palette: buttons, the link panel, the palette mode, the table grid and the emoji
 * picker (features/editorChrome.ts; modules/editPalette.ts, linkPanel.ts).
 */

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S1
test("T21: the palette sits in a host above the block editor frame, not inside it", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const textarea = openBlockEditorWithSource(harness);
  const palette = paletteOf(harness);
  assert.ok(palette, "a palette exists while editing");
  assert.equal(palette.getAttribute("role"), "toolbar");
  assert.equal(palette.getAttribute("aria-label"), "Edition palette");
  const editor = textarea.parentElement!;
  const host = palette.parentElement!;
  assert.equal(host.getAttribute("data-sphinx-preview-block-editor-host"), "true");
  assert.equal(host.className, "sphinx-preview-block-editor-host");
  assert.deepEqual(host.childElements, [palette, editor], "the bar is on top of the frame, the frame is its sibling");
  assert.equal(editor.contains(palette), false, "the palette is not inside the edit box");
  assert.equal(editor.getAttribute("data-sphinx-preview-block-editor"), "true");
  assert.equal(palette.childElements[0].tagName, "SELECT", "the mode select starts the bar");
  assert.deepEqual(
    palette.childElements.slice(1).map((child) => child.getAttribute("data-edit-action")),
    [
      "heading", "bold", "italic", "strikethrough", "inlineCode", "color", "colorCode", "link", "image", "codeFence",
      "bulletList", "numberedList", "quote", "rule", "toc", "table",
      "emoji", "todo", "thread", "alert", "checkbox", "option", "htmlTable", "details", "footnote", "mermaid", "columnAlign", "kbd",
      "admonition", "deflist", "math", "sub", "sup", "label",
      "ref", "doc", "cite", "dropdown", "tableCaption", "listTable", "pipeTable", "figure", "card", "grid", "tabs", "roleKbd", "codeBlock",
    ],
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S2
test("T21: no palette before the source arrives and none after the editor closes", () => {
  const harness = createRuntimeHarness();
  harness.editModeButton.dispatch("click");
  assert.equal(paletteOf(harness), undefined, "edit mode alone shows no palette");
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  assert.equal(paletteOf(harness), undefined, "still waiting for the source");
  sourceReply(harness, "Second paragraph.\n");
  const palette = paletteOf(harness)!;
  assert.ok(palette);
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA")!;
  textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(palette.removed, true, "the palette leaves with the editor");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-073#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-073#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-081#S2
test("T21b: every palette button carries the slide-in tooltip of its title", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  const buttons = harness.createdElements.filter((element) => element.getAttribute("data-edit-action") !== null);
  assert.ok(buttons.length > 10, "the palette has its buttons");
  for (const button of buttons) {
    const tooltip = button.getAttribute("data-tooltip");
    assert.ok(tooltip, button.getAttribute("data-edit-action") + " has a data-tooltip");
    assert.equal(tooltip, button.getAttribute("title"), String(button.getAttribute("data-edit-action")));
  }
  assert.equal(paletteButton(harness, "bold").getAttribute("data-tooltip"), "Bold (Ctrl+B)");
  assert.equal(paletteButton(harness, "rule").getAttribute("data-tooltip"), "Horizontal rule");
  assert.equal(paletteButton(harness, "heading").getAttribute("data-tooltip"), "Heading level");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-133#S1
test("T21c: the rule button is three dashes, not the lines of centred text", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  const markup = paletteButton(harness, "rule").innerHTML;
  assert.match(markup, /d="M3 12h4M10 12h4M17 12h4"/u);
  assert.doesNotMatch(markup, /M8 7h8/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-028#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S6
test("T21: the palette buttons show the real shortcut in their tooltip", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  assert.equal(paletteButton(harness, "bold").getAttribute("title"), "Bold (Ctrl+B)");
  assert.equal(paletteButton(harness, "italic").getAttribute("title"), "Italic (Ctrl+I)");
  assert.equal(paletteButton(harness, "todo").getAttribute("title"), "Toggle TODO comment");
  assert.equal(paletteButton(harness, "rule").getAttribute("title"), "Horizontal rule");
  const mac = createRuntimeHarness({ platform: "MacIntel" });
  openBlockEditorWithSource(mac);
  assert.equal(paletteButton(mac, "bold").getAttribute("title"), "Bold (Cmd+B)");
  assert.equal(paletteButton(harness, "bold").getAttribute("aria-label"), "Bold");
  assert.equal(paletteButton(harness, "inlineCode").getAttribute("title"), "Inline code (Ctrl+E)");
  assert.equal(paletteButton(harness, "strikethrough").getAttribute("title"), "Strikethrough");
  assert.equal(paletteButton(mac, "todo").getAttribute("title"), "Toggle TODO comment");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S2
test("T21: every palette control keeps the focus in the text box on mousedown", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  openBlockEditorWithSource(harness);
  const controls = harness.createdElements.filter((element) =>
    element.getAttribute("data-edit-action") !== null);
  assert.equal(controls.length, 47);
  for (const control of controls) {
    let prevented = false;
    control.dispatch("mousedown", { preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true, String(control.getAttribute("data-edit-action")));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S1
test("T21: clicking Bold edits the text in one native step and keeps the editor open", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "say foo now";
  textarea.setSelectionRange(4, 7);
  const count = harness.messages.length;
  paletteButton(harness, "bold").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "say **foo** now");
  assert.deepEqual(textarea.selectionRange, [6, 9]);
  assert.equal(calls.length, 1, "one undo step");
  assert.equal(calls[0].command, "insertText");
  assert.equal(harness.messages.length, count, "no commit, no blur save");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(paletteOf(harness)!.removed, false);
  assert.equal(textarea.focusOptions?.preventScroll, true, "focus returns to the text box");
  harness.flushTimers();
  assert.equal(harness.messages.at(-1)?.type, "previewEditSave");
  assert.equal(harness.messages.at(-1)?.final, false, "autosave, not a final save");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-081#S1
test("T21: the heading list opens as a menu and choosing a level replaces the prefix", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "# Title";
  textarea.setSelectionRange(3, 3);
  assert.equal(paletteMenu(harness), undefined);
  paletteButton(harness, "heading").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness);
  assert.ok(menu, "the popover opens");
  assert.equal(menu.parentElement, paletteOf(harness));
  assert.deepEqual(
    menu.childElements.map((item) => item.textContent),
    ["Paragraph", "Heading 1", "Heading 2", "Heading 3", "Heading 4", "Heading 5", "Heading 6"],
  );
  let prevented = false;
  menu.childElements[0].dispatch("mousedown", { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  menu.childElements[3].dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "### Title");
  assert.equal(calls.length, 1);
  assert.equal(paletteMenu(harness), undefined, "choosing closes the popover");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T21: Escape closes an open popover first and only then cancels the editor", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  paletteButton(harness, "heading").dispatch("click", { preventDefault: () => undefined });
  assert.ok(paletteMenu(harness));
  const posted = harness.messages.length;
  let prevented = false;
  textarea.dispatch("keydown", { key: "Escape", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(paletteMenu(harness), undefined, "the popover is closed");
  assert.equal(harness.messages.length, posted, "no save and no cancel is posted");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(paletteOf(harness)!.removed, false, "the editor is still open");
  textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null);
  assert.equal(paletteOf(harness)!.removed, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S2
test("T21: opening one popover closes the other and a second click closes it", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  paletteButton(harness, "heading").dispatch("click", { preventDefault: () => undefined });
  paletteButton(harness, "codeFence").dispatch("click", { preventDefault: () => undefined });
  const open = harness.createdElements.filter((element) =>
    element.getAttribute("role") === "menu" && element.parentElement !== undefined);
  assert.equal(open.length, 1);
  assert.equal(open[0].getAttribute("data-edit-popover"), "language");
  paletteButton(harness, "codeFence").dispatch("click", { preventDefault: () => undefined });
  assert.equal(paletteMenu(harness), undefined);
  const expanded = () => ["heading", "emoji"].map((id) => paletteButton(harness, id).getAttribute("aria-expanded"));
  const menus = () => harness.createdElements.filter((element) =>
    element.className.includes("sphinx-preview-edit-palette-menu") && element.parentElement !== undefined && !element.removed);
  paletteButton(harness, "heading").dispatch("click", { preventDefault: () => undefined });
  assert.equal(paletteButton(harness, "heading").getAttribute("aria-haspopup"), "menu");
  assert.equal(paletteButton(harness, "emoji").getAttribute("aria-haspopup"), "menu");
  assert.deepEqual(expanded(), ["true", "false"]);
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  assert.deepEqual(expanded(), ["false", "true"], "the heading list is gone, the emoji picker is open");
  assert.equal(menus().length, 1);
  assert.equal(paletteMenu(harness)!.getAttribute("data-edit-popover"), "emoji");
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  assert.deepEqual(expanded(), ["false", "false"]);
  assert.equal(menus().length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S4
test("Escape closes the colour or emoji picker without a cancel, and the next Escape cancels the editor", () => {
  const editing = (harness: RuntimeHarness) => harness.mappings[1].getAttribute("data-sphinx-preview-editing");
  for (const id of ["color", "emoji"]) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    paletteButton(harness, id).dispatch("click", { preventDefault: () => undefined });
    assert.ok(paletteMenu(harness), id);
    const count = harness.messages.length;
    typeKey(textarea, "Escape");
    assert.equal(paletteMenu(harness), undefined, id);
    assert.equal(harness.messages.length, count, id + ": no cancel is posted");
    assert.equal(editing(harness), "true", id);
    typeKey(textarea, "Escape");
    assert.equal(editing(harness), null, id + ": the second Escape cancels the editor");
  }
  const bare = createRuntimeHarness();
  typeKey(openBlockEditorWithSource(bare), "Escape");
  assert.equal(editing(bare), null, "no popover: the editor is cancelled at once");
  const cell = createRuntimeHarness();
  const { input } = openTableCellEditorForTab(cell);
  const control = input();
  const wrapper = control.parentElement!;
  typeKey(control, "Escape");
  assert.equal(wrapper.removed || wrapper.parentElement === undefined, true, "a cell is cancelled");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-083#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-083#S2
test("T21: the code language list is text plus the highlighter languages and aliases", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "x = 1";
  textarea.setSelectionRange(0, 5);
  paletteButton(harness, "codeFence").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  const shown = menu.childElements.map((item) => item.getAttribute("data-edit-option"));
  assert.deepEqual(shown, ["text", ...highlightLanguageNames()]);
  assert.ok(shown.includes("python") && shown.includes("py") && shown.includes("yaml"));
  const python = menu.childElements.find((item) => item.getAttribute("data-edit-option") === "python")!;
  python.dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "```python\nx = 1\n```");
  assert.equal(calls.length, 1);
  assert.equal(paletteMenu(harness), undefined);
});

test("T21: the palette appears in the insertion editor", () => {
  const harness = createRuntimeHarness();
  harness.editModeButton.dispatch("click");
  insertPointAfterLine(harness, 52).childElements[0].dispatch("click", {
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
  });
  sourceReply(harness, "");
  const palette = paletteOf(harness);
  assert.ok(palette);
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA")!;
  const host = palette.parentElement!;
  assert.deepEqual(host.childElements, [palette, textarea.parentElement!]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S2
test("T21: the table cell editor and the frontmatter editors get no palette", () => {
  const cell = createRuntimeHarness();
  openTableCellEditorForTab(cell);
  assert.equal(paletteOf(cell), undefined);

  const frontmatter = createRuntimeHarness({ mapFrontmatter: true });
  frontmatter.editModeButton.dispatch("click");
  frontmatter.dispatchDocument("click", {
    target: frontmatter.frontmatterNameCell,
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
  });
  assert.ok(frontmatter.createdElements.some((element) =>
    element.getAttribute("aria-label") === "Frontmatter key lifecycle"));
  assert.equal(paletteOf(frontmatter), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S2
test("P4: the palette's host wraps the frame and goes with it, also on a content patch", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const palette = paletteOf(harness)!;
  const host = palette.parentElement!;
  assert.equal(host.childElements.includes(textarea.parentElement!), true);
  textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(host.removed, true, "the host is removed with the editor");
  assert.equal(palette.removed, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S2
test("T21: the palette root cancels mousedown so a press on its padding keeps the focus", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  let prevented = false;
  paletteOf(harness)!.dispatch("mousedown", { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
});

test("P4: the host takes the first-block clearance class and swallows clicks like the frame", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  const host = paletteOf(harness)!.parentElement!;
  let stopped = false;
  host.dispatch("click", { stopPropagation: () => { stopped = true; } });
  assert.equal(stopped, true, "a click on the palette does not reach the page's block handling");
  const frame = host.childElements[1];
  assert.equal(frame.className.includes("--first"), host.className.includes("--first"));
});

test("P4: focus moving from the text box into the palette does not save", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const palette = paletteOf(harness)!;
  const before = harness.messages.length;
  textarea.dispatch("blur", { relatedTarget: palette.childElements[0] });
  assert.equal(messagesAfter(harness, before).some((message) => message.type === "previewEditSave"), false);
  assert.equal(palette.removed, false, "the editor stays open");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S4
test("P4: a palette taller than 40% of the viewport is not sticky; a small one is", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  const palette = paletteOf(harness)!;
  const host = palette.parentElement!;
  assert.equal(host.getAttribute("data-sphinx-palette-static"), null, "40 px of a 100 px viewport is small enough");
  palette.height = 60;
  harness.dispatchWindow("resize");
  assert.equal(host.getAttribute("data-sphinx-palette-static"), "true");
  assert.equal(harness.documentElement.style.getPropertyValue("scroll-padding-top"), "", "no scroll padding");
  host.removeAttribute("data-sphinx-palette-static");
  harness.dispatchWindow("scroll");
  assert.equal(host.getAttribute("data-sphinx-palette-static"), "true", "checked again on a scroll");
  palette.height = 30;
  harness.dispatchWindow("resize");
  assert.equal(host.getAttribute("data-sphinx-palette-static"), null);
});

test("P4: the clearance reserve is uncapped at the page top and capped to one bar height when scrolled", () => {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S8
  const measure = (scrollY: number): string | undefined => {
    const harness = createRuntimeHarness();
    openBlockEditorWithSource(harness);
    const palette = paletteOf(harness)!;
    const host = palette.parentElement!;
    palette.height = 30;
    // The bar sticks 60 px under the pane top (a five-row toolbar); its host is at the pane top,
    // so the distance (60) is more than one bar height plus 3.
    host.rectProvider = () => ({ top: 0, height: 40, bottom: 40 });
    palette.rectProvider = () => ({ top: 0, height: 30, bottom: 30 });
    harness.window.getComputedStyle = () => ({
      position: "sticky",
      top: "60px",
      getPropertyValue: () => "",
    });
    harness.windowState.scrollY = scrollY;
    harness.dispatchWindow("resize");
    return host.style.getPropertyValue("--sphinx-preview-palette-reserve") || undefined;
  };
  assert.equal(measure(0), "63px", "at the page top the whole distance is reserved");
  assert.equal(measure(200), undefined, "scrolled, a distance past one bar height is already under the bar");
});

test("T21: opening scrolls down by the bar height and every close path scrolls back", () => {
  const closers: [string, (harness: RuntimeHarness, textarea: RuntimeElement) => void][] = [
    ["Escape", (_harness, textarea) => {
      textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
    }],
    ["Cancel button", (harness) => {
      findButton(harness, "Cancel editing and restore the original text").dispatch("click");
    }],
    ["Done without a change", (harness) => {
      findButton(harness, "Done editing").dispatch("click");
    }],
    ["Cmd+Enter without a change", (_harness, textarea) => {
      textarea.dispatch("keydown", { key: "Enter", metaKey: true, preventDefault: () => undefined });
    }],
    ["blur without a change", (_harness, textarea) => {
      textarea.dispatch("blur");
    }],
    ["Escape after an autosave", (harness, textarea) => {
      textarea.value = "Second paragraph. more";
      textarea.dispatch("input");
      harness.flushTimers();
      textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
    }],
  ];
  for (const [name, close] of closers) {
    const harness = createRuntimeHarness();
    const textarea = openCompensatedEditor(harness);
    assert.equal(harness.windowState.scrollY, 244, name + ": the page scrolled by the bar height");
    close(harness, textarea);
    harness.flushFrames();
    assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null, name);
    assert.equal(harness.windowState.scrollY, 200, name + ": the scroll is restored");
  }
});

// T23: the palette mode select, its persistence and its message.
function paletteSelect(harness: RuntimeHarness): RuntimeElement {
  const select = paletteOf(harness)!.childElements.find((child) => child.tagName === "SELECT");
  assert.ok(select, "the palette has a mode select");
  return select;
}

function choosePaletteMode(harness: RuntimeHarness, mode: string): void {
  const select = paletteSelect(harness);
  select.value = mode;
  select.dispatch("change");
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-028#S3
test("T23: the palette mode starts as GFM without a stored value or saved state", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  assert.equal(paletteOf(harness)!.getAttribute("data-palette-mode"), "gfm");
  assert.equal(paletteSelect(harness).value, "gfm");
});

test("T23: the stored workspace mode is used, and the saved webview state wins over it", () => {
  const stored = createRuntimeHarness({ initialPaletteMode: "strict" });
  openBlockEditorWithSource(stored);
  assert.equal(paletteOf(stored)!.getAttribute("data-palette-mode"), "strict");

  const saved = createRuntimeHarness({ initialPaletteMode: "strict", savedState: { paletteMode: "gfm" } });
  openBlockEditorWithSource(saved);
  assert.equal(paletteOf(saved)!.getAttribute("data-palette-mode"), "gfm");

  const myst = createRuntimeHarness({ initialPaletteMode: "myst" });
  openBlockEditorWithSource(myst);
  assert.equal(paletteOf(myst)!.getAttribute("data-palette-mode"), "myst", "a stored MyST mode wins over the GFM default");

  const invalid = createRuntimeHarness({ initialPaletteMode: "bogus" as "strict", savedState: { paletteMode: 3 } });
  openBlockEditorWithSource(invalid);
  assert.equal(paletteOf(invalid)!.getAttribute("data-palette-mode"), "gfm");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S10
test("CR 149: the Full mode is a mode of the page: stored, saved, chosen in the select and reported to the host", () => {
  const stored = createRuntimeHarness({ initialPaletteMode: "full" });
  openBlockEditorWithSource(stored);
  assert.equal(paletteOf(stored)!.getAttribute("data-palette-mode"), "full");
  assert.equal(paletteSelect(stored).value, "full");
  assert.equal(stored.getWebviewState().paletteMode, "full");

  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  openBlockEditorWithSource(harness);
  const before = harness.messages.length;
  choosePaletteMode(harness, "full");
  const posted = harness.messages.slice(before).filter((message) => message.type === "previewPaletteModeChanged");
  assert.equal(posted.length, 1);
  assert.equal(posted[0].mode, "full");
  assert.equal(paletteOf(harness)!.getAttribute("data-palette-mode"), "full");
  assert.equal(harness.getWebviewState().paletteMode, "full");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S6
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S12
test("T23: choosing a mode posts previewPaletteModeChanged once and keeps the editor open", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const textarea = openBlockEditorWithSource(harness);
  const count = harness.messages.length;
  choosePaletteMode(harness, "gfm");
  const posted = harness.messages.slice(count);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].type, "previewPaletteModeChanged");
  assert.equal(posted[0].mode, "gfm");
  assert.equal(posted[0].documentId, "file:///active.md");
  assert.equal(posted[0].revision, 7);
  assert.equal(posted[0].requestId, 11);
  assert.equal(paletteOf(harness)!.getAttribute("data-palette-mode"), "gfm");
  assert.equal(harness.getWebviewState().paletteMode, "gfm");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(textarea.focusOptions?.preventScroll, true, "focus returns to the text box");
  choosePaletteMode(harness, "gfm");
  assert.equal(harness.messages.length, count + 1, "choosing the same mode again posts nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S5
test("choosing MyST in the strict mode rebuilds the buttons at once and keeps the typed text", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "strict" });
  const textarea = openBlockEditorWithSource(harness);
  const shown = () => paletteOf(harness)!.childElements.map((child) => child.getAttribute("data-edit-action"));
  assert.equal(shown().includes("admonition"), false);
  textarea.value = "Typed text.";
  textarea.focusOptions = undefined;
  choosePaletteMode(harness, "myst");
  assert.ok(shown().includes("admonition"), "the MyST buttons are shown");
  assert.equal(paletteSelect(harness).value, "myst");
  assert.equal(textarea.value, "Typed text.");
  assert.equal((textarea.focusOptions as FocusOptions | undefined)?.preventScroll, true, "the focus stays in the text box");
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S4
test("the palette of an editor opened from an insert point lists a paragraph editor's buttons in each mode", () => {
  const buttonsOf = (harness: RuntimeHarness) => paletteOf(harness)!.childElements
    .filter((child) => child.tagName !== "SELECT")
    .map((child) => child.getAttribute("data-edit-action"));
  for (const mode of ["strict", "gfm", "myst"] as const) {
    const paragraph = createRuntimeHarness({ initialPaletteMode: mode });
    openBlockEditorWithSource(paragraph);
    const inserted = createRuntimeHarness({ initialPaletteMode: mode });
    inserted.editModeButton.dispatch("click");
    insertPointAfterLine(inserted, 52).childElements[0].dispatch("click", {
      preventDefault: () => undefined,
      stopPropagation: () => undefined,
    });
    sourceReply(inserted, "");
    assert.deepEqual(buttonsOf(inserted), buttonsOf(paragraph), mode);
    assert.equal(paletteOf(inserted)!.getAttribute("data-palette-mode"), mode);
  }
});

test("T23: a mode change does not save the block, and the next editor opens in the new mode", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  choosePaletteMode(harness, "strict");
  harness.flushTimers();
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave"), false);
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA")!;
  textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  sourceReply(harness, "Second paragraph.\n");
  const palettes = harness.createdElements.filter((element) =>
    element.className === PALETTE_CLASS && !element.removed);
  assert.equal(palettes.at(-1)?.getAttribute("data-palette-mode"), "strict");
});

// T23 round 2: the select must never strand the focus.
function finalSaves(harness: RuntimeHarness): number {
  return harness.messages.filter((message) =>
    message.type === "previewEditSave" && message.final === true).length;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-076#S4
test("T23: opening and dismissing the select without a change hands the focus back", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const select = paletteSelect(harness);
  textarea.value = "Second paragraph, changed.";
  const count = harness.messages.length;
  select.dispatch("blur", { relatedTarget: select });
  textarea.dispatch("blur", { relatedTarget: select });
  select.dispatch("focus");
  select.dispatch("click");
  textarea.focusOptions = undefined;
  assert.equal(textarea.focusOptions, undefined, "the open list keeps the focus in the select");
  select.dispatch("click");
  assert.equal((textarea.focusOptions as FocusOptions | undefined)?.preventScroll, true, "closing the list returns to the text box");
  assert.equal(harness.messages.length, count, "nothing posted, nothing saved");
  assert.equal(paletteOf(harness)!.getAttribute("data-palette-mode"), "gfm", "the mode is unchanged");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  // Back in the text box, leaving the frame saves as usual: the editor is not stuck.
  textarea.dispatch("blur", { relatedTarget: null });
  assert.equal(finalSaves(harness), 1);
});

test("T23: focus leaving the frame from the select runs one final save; moving inside does not", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const select = paletteSelect(harness);
  textarea.value = "Second paragraph, changed.";
  select.dispatch("focus");
  select.dispatch("blur", { relatedTarget: textarea });
  assert.equal(finalSaves(harness), 0, "focus moving to the text box keeps the editor open");
  select.dispatch("blur", { relatedTarget: null });
  assert.equal(finalSaves(harness), 1, "focus leaving the frame saves once");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-076#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-076#S5
test("T23: Escape on the select returns to the text box, Cmd/Ctrl+Enter finishes the edit", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const select = paletteSelect(harness);
  textarea.value = "Second paragraph, changed.";
  select.dispatch("focus");
  textarea.focusOptions = undefined;
  let composed = false;
  select.dispatch("keydown", { key: "Escape", isComposing: true, preventDefault: () => { composed = true; } });
  select.dispatch("keydown", { key: "Enter", ctrlKey: true, isComposing: true, preventDefault: () => { composed = true; } });
  assert.equal(composed, false, "a key of a composition is left to the browser");
  assert.equal(textarea.focusOptions, undefined);
  assert.equal(finalSaves(harness), 0);
  let prevented = false;
  select.dispatch("keydown", { key: "Escape", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal((textarea.focusOptions as FocusOptions | undefined)?.preventScroll, true);
  assert.equal(finalSaves(harness), 0);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  textarea.focusOptions = undefined;
  select.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.equal((textarea.focusOptions as FocusOptions | undefined)?.preventScroll, true, "plain Enter returns to the text box");
  assert.equal(finalSaves(harness), 0);
  assert.equal(paletteOf(harness)!.getAttribute("data-palette-mode"), "gfm", "the mode is unchanged");
  assert.equal(harness.messages.some((message) => message.type === "previewPaletteModeChanged"), false);
  select.dispatch("keydown", { key: "Enter", ctrlKey: true, preventDefault: () => undefined });
  assert.equal(finalSaves(harness), 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-076#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-076#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-076#S3
test("T23: Ctrl+Shift+M focuses the select, Cmd+Shift+M on macOS, and the tooltip shows it", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const select = paletteSelect(harness);
  textarea.value = "Second paragraph, changed.";
  assert.equal(select.getAttribute("title"), "Palette buttons (Ctrl+Shift+M)");
  select.focusOptions = undefined;
  paletteButton(harness, "heading").dispatch("click", { preventDefault: () => undefined });
  assert.ok(paletteMenu(harness), "a picker is open");
  textarea.dispatch("keydown", { key: "M", code: "KeyM", ctrlKey: true, shiftKey: true, preventDefault: () => undefined });
  assert.equal((select.focusOptions as FocusOptions | undefined)?.preventScroll, true);
  assert.equal(paletteMenu(harness), undefined, "the open picker is closed");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "the editor stays open");
  const mac = createRuntimeHarness({ platform: "MacIntel" });
  const macArea = openBlockEditorWithSource(mac);
  const macSelect = paletteSelect(mac);
  assert.equal(macSelect.getAttribute("title"), "Palette buttons (Cmd+Shift+M)");
  macArea.dispatch("keydown", { key: "M", code: "KeyM", ctrlKey: true, shiftKey: true, preventDefault: () => undefined });
  assert.equal(macSelect.focusOptions, undefined, "Ctrl does nothing on macOS");
  macArea.dispatch("keydown", { key: "M", code: "KeyM", metaKey: true, shiftKey: true, preventDefault: () => undefined });
  assert.equal((macSelect.focusOptions as FocusOptions | undefined)?.preventScroll, true);
});

// T24: the size grid and the emoji picker in the real page script.
function gridCell(menu: RuntimeElement, row: number, col: number): RuntimeElement {
  const found = allDescendants(menu).find((e) =>
    e.getAttribute("data-grid-row") === String(row) && e.getAttribute("data-grid-col") === String(col));
  assert.ok(found);
  return found;
}

function litCells(menu: RuntimeElement): number {
  return allDescendants(menu).filter((e) => e.getAttribute("data-grid-on") === "true").length;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S4
test("T24: the arrows typed in the text box light the grid and Enter inserts a table of that size", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "Intro";
  textarea.setSelectionRange(5, 5);
  paletteButton(harness, "table").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  assert.equal(litCells(menu), 0);
  const press = (key: string): boolean => {
    let prevented = false;
    textarea.dispatch("keydown", { key, preventDefault: () => { prevented = true; }, stopPropagation: () => undefined });
    return prevented;
  };
  assert.equal(press("ArrowRight"), true);
  assert.equal(litCells(menu), 1, "1 by 1");
  press("ArrowRight");
  press("ArrowDown");
  assert.equal(litCells(menu), 4, "2 by 2");
  press("Enter");
  assert.equal(textarea.value, "Intro\n\n| Column 1 | Column 2 |\n| --- | --- |\n|  |  |");
  assert.equal(paletteMenu(harness), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S2
test("T24: the Table button opens the grid; hovering lights rows x columns and shows the size", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  paletteButton(harness, "table").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  assert.equal(menu.getAttribute("data-edit-popover"), "grid");
  assert.equal(allDescendants(menu).filter((e) => e.getAttribute("data-grid-row") !== null).length, 81);
  menu.dispatch("mouseover", { target: gridCell(menu, 3, 4) });
  assert.equal(litCells(menu), 12);
  const label = allDescendants(menu).find((e) => e.className === "sphinx-preview-edit-grid-label")!;
  assert.equal(label.textContent, "3 \u00d7 4");
  menu.dispatch("mouseover", { target: gridCell(menu, 9, 9) });
  assert.equal(litCells(menu), 81);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S3
test("T24: one click on a grid cell inserts the table as one undo step and keeps the editor open", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "Intro";
  textarea.setSelectionRange(5, 5);
  const count = harness.messages.length;
  paletteButton(harness, "table").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  menu.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined, target: gridCell(menu, 3, 4) });
  assert.equal(
    textarea.value,
    "Intro\n\n| Column 1 | Column 2 | Column 3 | Column 4 |\n| --- | --- | --- | --- |\n|  |  |  |  |\n|  |  |  |  |",
  );
  assert.equal(calls.length, 1, "one undo step");
  assert.equal(paletteMenu(harness), undefined, "the grid closes");
  assert.equal(harness.messages.length, count, "no commit, no blur save");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(textarea.focusOptions?.preventScroll, true, "focus is in the text box");
  assert.equal(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd), "Column 1");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T24: Escape closes the grid first; arrows and Enter drive it from the text box", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "";
  textarea.setSelectionRange(0, 0);
  paletteButton(harness, "table").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  assert.equal(typeKey(textarea, "ArrowDown"), true);
  typeKey(textarea, "ArrowRight");
  assert.equal(litCells(menu), 2, "1 x 2");
  typeKey(textarea, "Enter");
  assert.equal(textarea.value, "| Column 1 | Column 2 |\n| --- | --- |");
  assert.equal(paletteMenu(harness), undefined);
  paletteButton(harness, "table").dispatch("click", { preventDefault: () => undefined });
  assert.ok(paletteMenu(harness));
  typeKey(textarea, "Escape");
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "the editor stays");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T24: typing in the text box closes the grid without losing the editor", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  paletteButton(harness, "table").dispatch("click", { preventDefault: () => undefined });
  assert.ok(paletteMenu(harness));
  textarea.dispatch("input");
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

function emojiField(harness: RuntimeHarness): RuntimeElement {
  const field = harness.createdElements.find((e) =>
    e.tagName === "INPUT" && e.getAttribute("data-emoji-filter") !== null && !e.removed);
  assert.ok(field);
  return field;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S1
test("T24: the emoji filter takes focus without saving; leaving the frame from it saves once", () => {
  const harness = createRuntimeHarness();
  const focus = trackFocus(harness);
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph, changed.";
  const count = harness.messages.length;
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  assert.equal(focus.last(), emojiField(harness));
  // The text box loses focus to the filter: inside the frame, so nothing is saved.
  textarea.dispatch("blur", { relatedTarget: emojiField(harness) });
  assert.equal(harness.messages.length, count, "no save when focus moves into the picker");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  emojiField(harness).dispatch("blur", { relatedTarget: null });
  const saves = harness.messages.slice(count).filter((m) => m.type === "previewEditSave");
  assert.equal(saves.length, 1, "one final save");
  assert.equal(saves[0].final, true);
});

test("T24: choosing an emoji inserts it in the text box and returns the focus there", () => {
  const harness = createRuntimeHarness();
  const focus = trackFocus(harness);
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "say foo now";
  textarea.setSelectionRange(4, 7);
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  const field = emojiField(harness);
  field.value = "check mark button";
  field.dispatch("input");
  field.dispatch("keydown", { key: "Enter", preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(textarea.value, "say \u2705 now");
  assert.equal(calls.length, 1);
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(focus.last(), textarea);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

test("T24: Shift+click on an emoji keeps the picker open, a plain click closes it", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "";
  textarea.setSelectionRange(0, 0);
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  const emojis = allDescendants(menu).filter((e) => e.getAttribute("data-emoji") !== null);
  emojis[0].dispatch("click", { preventDefault: () => undefined, shiftKey: true });
  emojis[1].dispatch("click", { preventDefault: () => undefined, shiftKey: true });
  assert.equal(textarea.value, emojis[0].textContent + emojis[1].textContent);
  assert.ok(paletteMenu(harness), "still open after the input events");
  emojis[2].dispatch("click", { preventDefault: () => undefined });
  assert.equal(paletteMenu(harness), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T24: Escape in the filter closes the picker, focuses the text box and keeps the editor", () => {
  const harness = createRuntimeHarness();
  const focus = trackFocus(harness);
  const textarea = openBlockEditorWithSource(harness);
  const count = harness.messages.length;
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  emojiField(harness).dispatch("keydown", {
    key: "Escape", preventDefault: () => undefined, stopPropagation: () => undefined,
  });
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(focus.last(), textarea);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(harness.messages.length, count);

  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  const emoji = allDescendants(paletteMenu(harness)!).find((element) => element.getAttribute("data-emoji") !== null)!;
  emoji.focus();
  emoji.dispatch("keydown", { key: "Escape", preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(paletteMenu(harness), undefined, "Escape on an emoji closes the picker too");
  assert.equal(focus.last(), textarea);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(harness.messages.length, count);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T24: a mouse press in the text box closes the picker and the editor stays usable", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  textarea.dispatch("mousedown");
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  assert.ok(paletteMenu(harness), "the picker opens again");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S5
test("T24: an emoji chosen after the text changed is inserted at the live caret, never a stale one", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "abcdef";
  textarea.setSelectionRange(2, 2);
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  // The text changes and the caret moves while the picker is open (an incoming edit).
  textarea.value = "XY";
  textarea.setSelectionRange(2, 2);
  const emoji = allDescendants(paletteMenu(harness)!).find((e) => e.getAttribute("data-emoji") !== null)!;
  emoji.dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "XY" + emoji.textContent);
});

// T25: the Alert dropdown in the real page script.
function withCaretMarker(harness: RuntimeHarness, textarea: RuntimeElement): void {
  // The page measures the caret with a hidden mirror: give its marker span a layout.
  const create = harness.document.createElement as (tagName: string) => RuntimeElement;
  harness.document.createElement = (tagName: string): RuntimeElement => {
    const element = create(tagName);
    if (tagName === "span") {
      Object.assign(element, { offsetLeft: 120, offsetTop: 18, offsetHeight: 18 });
    }
    return element;
  };
  textarea.rectProvider = () => ({ top: 200, left: 40, height: 60, bottom: 260, width: 400 });
}

function menuOption(menu: RuntimeElement, value: string): RuntimeElement {
  const found = allDescendants(menu).find((e) => e.getAttribute("data-edit-option") === value);
  assert.ok(found, value);
  return found;
}

test("T25: strict mode shows no GitHub buttons; GFM shows Alert, Checkbox and HTML table", () => {
  const strict = createRuntimeHarness({ initialPaletteMode: "strict" });
  openBlockEditorWithSource(strict);
  assert.equal(strict.createdElements.some((e) => e.getAttribute("data-edit-action") === "alert"), false);
  const gfm = createRuntimeHarness({ initialPaletteMode: "gfm" });
  openBlockEditorWithSource(gfm);
  for (const id of ["alert", "checkbox", "option", "htmlTable"]) assert.ok(paletteButton(gfm, id), id);
});

test("T25: Alert writes the head, opens the type list near the caret and picking changes the type", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  withCaretMarker(harness, textarea);
  textarea.value = "Mind the gap";
  textarea.setSelectionRange(4, 4);
  const count = harness.messages.length;
  paletteButton(harness, "alert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "> [!NOTE]\n> Mind the gap");
  const menu = paletteMenu(harness)!;
  assert.ok(menu, "the list survives the insertion's input event");
  assert.equal(menu.getAttribute("data-edit-popover"), "alert");
  assert.equal(menu.getAttribute("data-edit-popover-at"), "caret");
  assert.equal(menu.style.getPropertyValue("inset-inline-start"), "160px", "40 + 120");
  const barTop = paletteOf(harness)!.getBoundingClientRect().top;
  assert.equal(menu.style.getPropertyValue("inset-block-start"), String(236 - barTop + 2) + "px", "caret bottom 236, in the bar's coordinates");
  menuOption(menu, "WARNING").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(textarea.value, "> [!WARNING]\n> Mind the gap");
  assert.equal(calls.length, 2, "one undo step for the alert, one for the type");
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(harness.messages.length, count, "no commit");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(textarea.focusOptions?.preventScroll, true);
  assert.equal(textarea.selectionStart, "> [!WARNING]\n> Mind".length, "the caret stayed on its text");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S1
test("the type list opens as the caret arrives on the type by a click, an arrow key or typing", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "> [!NOTE]\n> x";
  for (const arrival of ["mouseup", "keyup", "input"]) {
    textarea.setSelectionRange(12, 12);
    textarea.dispatch(arrival, {});
    assert.equal(paletteMenu(harness), undefined, arrival + ": off the type");
    textarea.setSelectionRange(6, 6);
    textarea.dispatch(arrival, {});
    assert.equal(paletteMenu(harness)?.getAttribute("data-edit-popover"), "alert", arrival);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S5
test("T25: dismissing the type list leaves NOTE, the focus in the text box and the editor open", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const focus = trackFocus(harness);
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "";
  textarea.setSelectionRange(0, 0);
  paletteButton(harness, "alert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "> [!NOTE]\n> ");
  assert.ok(paletteMenu(harness));
  assert.equal(typeKey(textarea, "Escape"), true);
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(focus.last(), textarea);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "Escape closed the list only");
  // Clicking into the text instead also dismisses it.
  paletteButton(harness, "alert").dispatch("click", { preventDefault: () => undefined });
  assert.ok(paletteMenu(harness));
  textarea.dispatch("mousedown");
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(textarea.value, "> [!NOTE]\n> ", "the second click only opened the list on the existing alert");
  // Typing closes the list and the character stays.
  paletteButton(harness, "alert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(typeKey(textarea, "a"), false, "the character is typed");
  textarea.value = "> [!NOTE]\n> a";
  textarea.dispatch("input");
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(textarea.value, "> [!NOTE]\n> a");
  // The first Escape is the list's, the second one cancels the editor.
  paletteButton(harness, "alert").dispatch("click", { preventDefault: () => undefined });
  assert.ok(paletteMenu(harness));
  typeKey(textarea, "Escape");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  typeKey(textarea, "Escape");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null, "the editor is cancelled");
});

// CR 180: what the page trace holds when a type is picked, and when the focus leaves the page.
function traceOf(harness: RuntimeHarness): Array<{ event: string; detail?: string }> {
  const diagnostics = harness.window.__studioDiagnostics as { trace(): Array<{ event: string; detail?: string }> } | undefined;
  assert.ok(diagnostics, "the page exposes its diagnostics");
  return diagnostics.trace();
}

test("T25: a press on a type option is cancelled, traced and never saves; the type changes", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "Second paragraph.";
  textarea.setSelectionRange(17, 17);
  paletteButton(harness, "alert").dispatch("click", { preventDefault: () => undefined });
  const count = harness.messages.length;
  const warning = menuOption(paletteMenu(harness)!, "WARNING");
  // The browser's order: the option's own listeners, its ancestors', then the window's.
  let prevented = false;
  const press = { target: warning, preventDefault: () => { prevented = true; }, stopPropagation: () => undefined };
  warning.dispatch("mousedown", press);
  harness.dispatchWindow("mousedown", { ...press, defaultPrevented: prevented });
  warning.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(textarea.value, "> [!WARNING]\n> Second paragraph.");
  assert.equal(messagesAfter(harness, count).some((message) => message.type === "previewEditSave"), false, "no commit");
  const events = traceOf(harness);
  assert.ok(events.some((entry) => entry.event === "mousedown"
    && /^option=WARNING prevented=true active=\S+ pageFocus=\S+$/u.test(entry.detail ?? "")), JSON.stringify(events));
  assert.equal(events.some((entry) => entry.event === "block editor blur"), false, JSON.stringify(events));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S5
test("T25: a blur to nowhere while the page loses the focus commits the editor and says so in the trace", () => {
  // Characterization of the CI failure's signature: the frame lost the focus (no related target,
  // the page no longer focused) and the commit-on-leave rule saved the text.
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "Second paragraph.";
  textarea.setSelectionRange(17, 17);
  paletteButton(harness, "alert").dispatch("click", { preventDefault: () => undefined });
  const count = harness.messages.length;
  harness.document.hasFocus = () => false;
  textarea.dispatch("blur", { relatedTarget: null });
  const saves = messagesAfter(harness, count).filter((message) => message.type === "previewEditSave");
  assert.equal(saves.length, 1);
  assert.equal(saves[0].final, true);
  assert.equal(saves[0].editedText, "> [!NOTE]\n> Second paragraph.\n");
  const blur = traceOf(harness).find((entry) => entry.event === "block editor blur");
  assert.match(blur?.detail ?? "", /^related=none commit active=\S+ pageFocus=false$/u);
  // Focus moving into the palette is traced too, and keeps the editor open.
  const other = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const box = openBlockEditorWithSource(other);
  const before = other.messages.length;
  box.dispatch("blur", { relatedTarget: paletteOf(other)!.childElements[0] });
  assert.equal(messagesAfter(other, before).some((message) => message.type === "previewEditSave"), false);
  assert.match(traceOf(other).find((entry) => entry.event === "block editor blur")?.detail ?? "",
    /^related=select kept-in-frame /u);
});
