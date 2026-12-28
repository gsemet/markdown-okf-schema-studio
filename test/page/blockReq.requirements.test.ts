import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  altKey,
  blockEditorOf,
  findButton,
  insertPointAfterLine,
  MOVE_IDENTIFIERS,
  moveMessages,
  openBlockEditorWithSource,
  plainClick,
  sourceReply,
} from "./runtimeTestSupport";

/**
 * Page side of the block editing requirements (BLOCK scope) that had no test of their own: edit
 * mode state, the hover outline and the click and key guards, the block editor frame and its
 * status line, the keys of the text box, the refusals shown by the page, and the clipboard chord on
 * a bar. The page runs in the fake DOM of `runtimeHarness.ts`.
 */

const DONE = "Done editing";
const CANCEL = "Cancel editing and restore the original text";

/** An element that also answers `closest` for the selectors the fake DOM does not know. */
class SelectorElement extends RuntimeElement {
  public constructor(
    harness: RuntimeHarness,
    private readonly answers: readonly string[],
    attributes: Record<string, string> = {},
    tagName = "div",
  ) {
    super(attributes, harness.windowState, 0, 20, tagName);
  }

  public override closest(selector: string): RuntimeElement | null {
    return this.answers.includes(selector) ? this : super.closest(selector);
  }
}

/** The post of the page that carries `type`, from message `from` on. */
function postsOf(harness: RuntimeHarness, type: string, from = 0): Array<Record<string, unknown>> {
  return harness.messages.slice(from).filter((message) => message.type === type);
}

/** The status line of the block editor: the created element that carries the status attribute. */
function statusLine(harness: RuntimeHarness): RuntimeElement {
  const status = harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null);
  assert.ok(status, "a status line was created");
  return status;
}

/** Gives the element the `classList` the comment chip handler reads on a chip's parent. */
function withClassList(element: RuntimeElement): void {
  (element as unknown as { classList: { contains(name: string): boolean } }).classList = { contains: () => false };
}

function turnEditModeOn(harness: RuntimeHarness): void {
  harness.editModeButton.dispatch("click");
}

/** Opens the editor of block `index` (edit mode on) and answers with its source. */
function openEditorOf(harness: RuntimeHarness, index: number, source: string): RuntimeElement {
  if (harness.documentElement.getAttribute("data-sphinx-preview-edit-mode") !== "on") turnEditModeOn(harness);
  harness.dispatchDocument("click", { target: harness.mappings[index], preventDefault: () => undefined });
  sourceReply(harness, source);
  const textarea = harness.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1);
  assert.ok(textarea, "the text box was built");
  return textarea;
}

/** A keydown event of the text box. */
function key(name: string, extra: Record<string, unknown> = {}): { event: Record<string, unknown>; prevented: () => boolean } {
  let prevented = false;
  return {
    event: { key: name, preventDefault: () => { prevented = true; }, stopPropagation: () => undefined, ...extra },
    prevented: () => prevented,
  };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S4
test("a toggle of edit mode is written to the webview state next to its other fields", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: false, descriptionsCollapsed: true } });
  harness.editModeButton.dispatch("click");
  assert.equal(harness.getWebviewState().editMode, true);
  assert.equal(harness.getWebviewState().descriptionsCollapsed, true, "the other saved fields stay");
  assert.equal(harness.getWebviewState().paletteMode, "gfm");
  harness.editModeButton.dispatch("click");
  assert.equal(harness.getWebviewState().editMode, false);
  assert.equal(harness.getWebviewState().descriptionsCollapsed, true, "the other saved fields stay");
  assert.equal(harness.getWebviewState().paletteMode, "gfm");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-002#S5
test("turning edit mode off closes the label rename field and posts no rename", () => {
  const harness = createRuntimeHarness();
  const create = harness.document.createElement as (tagName: string) => RuntimeElement & { select?: () => void };
  harness.document.createElement = (tagName: string) => {
    const element = create(tagName);
    element.select = () => undefined;
    return element;
  };
  turnEditModeOn(harness);
  const anchor = new SelectorElement(harness, [".okf-anchor"], { "data-okf-label": "intro", "data-okf-label-line": "3" }, "a");
  harness.mappings[1].appendChild(anchor);
  harness.dispatchDocument("click", {
    target: anchor,
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
    stopImmediatePropagation: () => undefined,
  });
  const field = () => harness.createdElements.find((element) => element.getAttribute("data-okf-label-rename") !== null);
  assert.ok(field(), "the rename field is open");
  assert.equal(field()!.removed, false);
  const before = harness.messages.length;
  harness.editModeButton.dispatch("click");
  assert.equal(field()!.removed, true, "the field is closed");
  assert.deepEqual(postsOf(harness, "previewLabelRename", before), []);

  const quiet = createRuntimeHarness();
  turnEditModeOn(quiet);
  const count = quiet.messages.length;
  quiet.editModeButton.dispatch("click");
  assert.deepEqual(quiet.messages.slice(count).map((message) => message.type), ["previewEditModeChanged"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-006#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-006#S4
// CR 217 changed the rule for links: a block inside a link is outlined like any block (a plain click
// there edits it), where it used to be skipped.
test("the hover outline skips the properties table and an open editor, and outlines a block inside a link", () => {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  turnEditModeOn(harness);
  const outlined = (): RuntimeElement[] => [...harness.mappings, harness.frontmatterProperties]
    .filter((element) => element.getAttribute("data-sphinx-preview-edit-hover") !== null);
  const cell = new RuntimeElement({}, harness.windowState, 0, 20, "td");
  harness.frontmatterProperties.appendChild(cell);
  harness.dispatchDocument("mouseover", { target: cell });
  harness.flushFrames();
  assert.deepEqual(outlined(), [], "the properties table is not outlined");

  const linked = new SelectorElement(harness, ["a"], {
    "data-sphinx-source-file": "/workspace/active.md", "data-sphinx-source-line": "60",
  });
  harness.mappings[2].appendChild(linked);
  harness.dispatchDocument("mouseover", { target: linked });
  harness.flushFrames();
  assert.equal(linked.getAttribute("data-sphinx-preview-edit-hover"), "true",
    "a block that is itself inside a link is outlined (CR 217)");

  harness.dispatchDocument("mouseover", { target: harness.mappings[0] });
  harness.flushFrames();
  assert.deepEqual(outlined(), [harness.mappings[0]], "a plain mapped block is outlined");
  const textarea = openEditorOf(harness, 1, "Second paragraph.\n");
  harness.dispatchDocument("mouseover", { target: textarea });
  harness.flushFrames();
  assert.deepEqual(outlined(), [], "nothing is outlined while the pointer is over the open editor");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-006#S2
test("the hover outline of an admonition is the pointed body block, and the admonition over its title or frame", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const mappedAt = (line: number, endLine: number, tag: string): RuntimeElement => {
    const element = new RuntimeElement({
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": String(line),
      "data-sphinx-source-end-line": String(endLine),
    }, harness.windowState, line * 10, 20, tag);
    harness.mappings.push(element);
    return element;
  };
  const admonition = mappedAt(60, 64, "aside");
  admonition.setAttribute("class", "admonition note");
  const title = new RuntimeElement({ class: "admonition-title" }, harness.windowState, 600, 20, "p");
  admonition.appendChild(title);
  const paragraph = mappedAt(61, 61, "p");
  admonition.appendChild(paragraph);
  const outlinedOn = (target: RuntimeElement): RuntimeElement[] => {
    harness.dispatchDocument("mouseover", { target });
    harness.flushFrames(); // the outline follows the pointer once per frame
    return harness.mappings.filter((element) => element.getAttribute("data-sphinx-preview-edit-hover") !== null);
  };
  assert.deepEqual(outlinedOn(paragraph), [paragraph], "a paragraph of the body is outlined on its own");
  assert.deepEqual(outlinedOn(title), [admonition], "the title outlines the whole admonition");
  assert.deepEqual(outlinedOn(paragraph), [paragraph]);
  assert.deepEqual(outlinedOn(admonition), [admonition], "the frame outlines the whole admonition");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-006#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S4
// CR 217 changed the rule: the link used to leave the paragraph without outline.
test("hovering a link inside a paragraph outlines the paragraph, like the text around it", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const link = new SelectorElement(harness, ["a"], {}, "a");
  harness.mappings[1].appendChild(link);
  harness.dispatchDocument("mouseover", { target: link });
  harness.flushFrames();
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-edit-hover"), "true");
  harness.dispatchDocument("mouseover", { target: harness.mappings[0] });
  harness.flushFrames();
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-edit-hover"), null);
  harness.dispatchDocument("mouseover", { target: harness.mappings[1] });
  harness.flushFrames();
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-edit-hover"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S1
test("a click on the picture of an image paragraph opens the editor of the paragraph", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const image = new RuntimeElement({}, harness.windowState, 0, 20, "img");
  harness.mappings[1].appendChild(image);
  harness.dispatchDocument("click", { target: image, preventDefault: () => undefined });
  const opens = postsOf(harness, "previewEditOpen");
  assert.equal(opens.length, 1);
  assert.deepEqual([opens[0]!.line, opens[0]!.endLine], [50, 52]);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "the block is hidden");
  assert.ok(blockEditorOf(harness.mappings[1]), "the editor frame is after it");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S7
test("in reading mode a click on a paragraph opens no editor", () => {
  const harness = createRuntimeHarness();
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  assert.deepEqual(postsOf(harness, "previewEditOpen"), []);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null);
  assert.equal(blockEditorOf(harness.mappings[1]), undefined, "no editor frame appears");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S6
test("a click on a cell of the properties table never opens a block editor", () => {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  turnEditModeOn(harness);
  const cell = new RuntimeElement({}, harness.windowState, 0, 20, "td");
  harness.frontmatterProperties.appendChild(cell);
  const before = harness.messages.length;
  harness.dispatchDocument("click", { target: cell, preventDefault: () => undefined });
  assert.deepEqual(postsOf(harness, "previewEditOpen", before), []);
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  const opens = postsOf(harness, "previewEditOpen", before);
  assert.equal(opens.length, 1);
  assert.equal(opens[0]!.line, 50);
});

// CR 217 changed the rule for the block inside a link: it now opens its editor, where it opened none.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S4
test("a click on a comment chip or an open thread opens no editor, a block inside a link opens its own", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const before = harness.messages.length;
  withClassList(harness.mappings[1]);
  const chip = new SelectorElement(harness, [".okf-chip"]);
  const thread = new SelectorElement(harness, ['.okf-comment[data-okf-comment-kind="thread"] > .okf-comment-body']);
  harness.mappings[1].appendChild(chip);
  harness.mappings[1].appendChild(thread);
  const linked = new SelectorElement(harness, ["a"], {
    "data-sphinx-source-file": "/workspace/active.md", "data-sphinx-source-line": "60",
  });
  for (const target of [chip, thread]) {
    harness.dispatchDocument("click", { target, preventDefault: () => undefined });
  }
  assert.deepEqual(postsOf(harness, "previewEditOpen", before), []);
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  assert.equal(postsOf(harness, "previewEditOpen", before).length, 1, "a plain block still opens its editor");
  const linkedHarness = createRuntimeHarness();
  turnEditModeOn(linkedHarness);
  const linkedBlock = new SelectorElement(linkedHarness, ["a"], {
    "data-sphinx-source-file": "/workspace/active.md", "data-sphinx-source-line": "60",
    "data-sphinx-source-end-line": "60",
  });
  linkedHarness.mappings[2].appendChild(linkedBlock);
  linkedHarness.dispatchDocument("click", { target: linkedBlock, preventDefault: () => undefined });
  const opens = postsOf(linkedHarness, "previewEditOpen");
  assert.equal(opens.length, 1, "the block inside a link opens its editor (CR 217)");
  assert.equal(opens[0]!.line, 60);
  assert.deepEqual(postsOf(linkedHarness, "previewLink"), [], "the link is not followed");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S4
// CR 217 changed the rule: a plain click on the link used to follow it and open no editor.
test("a click on a link inside a paragraph opens the paragraph editor; a Cmd click follows the link", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const link = new SelectorElement(harness, ["a"], {}, "a");
  harness.mappings[1].appendChild(link);
  const before = harness.messages.length;
  harness.dispatchDocument("click", { target: link, preventDefault: () => undefined, metaKey: true });
  assert.deepEqual(postsOf(harness, "previewEditOpen", before), [], "a Cmd click opens no editor");
  harness.dispatchDocument("click", { target: link, preventDefault: () => undefined });
  const opens = postsOf(harness, "previewEditOpen", before);
  assert.equal(opens.length, 1, "a plain click on the link edits the paragraph");
  assert.equal(opens[0]!.line, 50);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S2
test("Enter or Space on a focused block opens its editor with the caret at the end", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  for (const name of ["Enter", " "]) {
    const press = key(name, { target: harness.mappings[1] });
    harness.dispatchDocument("keydown", press.event);
    assert.equal(press.prevented(), true);
    const opens = postsOf(harness, "previewEditOpen");
    assert.equal(opens.at(-1)!.line, 50);
    assert.equal(opens.at(-1)!.endLine, 52);
    if (name === "Enter") {
      sourceReply(harness, "Second paragraph.\n");
      const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA")!;
      assert.equal(textarea.selectionStart, "Second paragraph.".length);
      findButton(harness, CANCEL).dispatch("click");
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S6
test("Enter or Space stays with a text box, a button, a chip, a toggle and an insert point", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const before = harness.messages.length;
  withClassList(harness.mappings[1]);
  const targets = [
    new RuntimeElement({}, harness.windowState, 0, 20, "textarea"),
    new RuntimeElement({}, harness.windowState, 0, 20, "button"),
    new SelectorElement(harness, [".okf-chip"]),
    new SelectorElement(harness, ["[data-okf-description-toggle]"]),
    // A link value of the properties table.
    new SelectorElement(harness, ['a[data-sphinx-preview-navigation^="okf-link:"]', "a"], {}, "a"),
    insertPointAfterLine(harness, 52).childElements[0]!,
  ];
  targets.slice(0, 5).forEach((target) => harness.mappings[1].appendChild(target));
  for (const target of targets) {
    for (const name of ["Enter", " "]) harness.dispatchDocument("keydown", key(name, { target }).event);
  }
  assert.deepEqual(postsOf(harness, "previewEditOpen", before), []);
  const reading = createRuntimeHarness();
  reading.dispatchDocument("keydown", key("Enter", { target: reading.mappings[1] }).event);
  assert.deepEqual(postsOf(reading, "previewEditOpen"), [], "outside edit mode the key only reveals the source");
  assert.equal(postsOf(reading, "previewReveal").length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S4
// CR 217 changed the rule: Enter or Space on the link used to open no editor.
test("Enter or Space on a link inside a paragraph opens the paragraph editor; Cmd+Enter does not", () => {
  for (const name of ["Enter", " "]) {
    const harness = createRuntimeHarness();
    turnEditModeOn(harness);
    const link = new SelectorElement(harness, ["a"], {}, "a");
    harness.mappings[1].appendChild(link);
    harness.dispatchDocument("keydown", key("Enter", { target: link, metaKey: true }).event);
    assert.deepEqual(postsOf(harness, "previewEditOpen"), [], "Cmd+Enter opens no editor");
    const press = key(name, { target: link });
    harness.dispatchDocument("keydown", press.event);
    assert.equal(press.prevented(), true, `${JSON.stringify(name)} is taken by the editor`);
    const opens = postsOf(harness, "previewEditOpen");
    assert.equal(opens.length, 1);
    assert.equal(opens[0]!.line, 50);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S7
test("a click on Diagram source in edit mode opens the editor of the figure and not the disclosure", () => {
  /** A figure that failed to render, the one case that shows its disclosure; returns the summary. */
  const failedFigureSummary = (target: ReturnType<typeof createRuntimeHarness>): RuntimeElement => {
    const diagram = new RuntimeElement({ "data-render-state": "error" }, target.windowState, 0, 20, "div");
    const disclosure = new RuntimeElement({}, target.windowState, 0, 20, "details");
    const summary = new RuntimeElement({}, target.windowState, 0, 20, "summary");
    target.mappings[1].appendChild(diagram);
    target.mappings[1].appendChild(disclosure);
    disclosure.appendChild(summary);
    return summary;
  };
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const summary = failedFigureSummary(harness);
  let prevented = 0;
  harness.dispatchDocument("click", { target: summary, preventDefault: () => { prevented += 1; } });
  assert.equal(prevented, 1, "the default toggle is prevented");
  const opens = postsOf(harness, "previewEditOpen");
  assert.equal(opens.length, 1);
  assert.deepEqual([opens[0]!.line, opens[0]!.endLine], [50, 52]);

  const reading = createRuntimeHarness();
  const readingSummary = failedFigureSummary(reading);
  let readingPrevented = 0;
  reading.dispatchDocument("click", { target: readingSummary, preventDefault: () => { readingPrevented += 1; } });
  assert.equal(readingPrevented, 0, "the disclosure toggles as usual");
  assert.deepEqual(postsOf(reading, "previewEditOpen"), []);
  const reveals = postsOf(reading, "previewReveal");
  assert.equal(reveals.length, 1);
  assert.equal(reveals[0]!.line, 50);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S1
test("the editor frame appears at once, empty, and is filled when the source arrives", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  const frame = blockEditorOf(harness.mappings[1]);
  assert.ok(frame, "the frame is in the page after the block");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "the block is hidden");
  assert.equal(frame.childElements.length, 1, "only the loading line, no text box yet");
  assert.equal(harness.createdElements.some((element) => element.tagName === "TEXTAREA"), false);
  const status = statusLine(harness);
  assert.equal(status.textContent, "Loading Markdown source…");
  assert.equal(status.parentElement, frame, "the loading line is in the frame from the start");
  const parentOf = (element: RuntimeElement): RuntimeElement | undefined => element.parentElement;

  sourceReply(harness, "Second paragraph.\n");
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA")!;
  assert.equal(textarea.parentElement, frame);
  assert.equal(parentOf(parentOf(status)!), frame, "the status line is in the actions row of the frame");
  assert.equal(frame.childElements.length, 2, "the text box and the row of status and buttons");
  findButton(harness, DONE);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S8
test("the editor frame is a region named Raw Markdown editor and its text box is named Raw Markdown block", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const frame = blockEditorOf(harness.mappings[1]);
  assert.equal(frame.getAttribute("role"), "region");
  assert.equal(frame.getAttribute("aria-label"), "Raw Markdown editor");
  assert.equal(textarea.getAttribute("aria-label"), "Raw Markdown block");

  const cellHarness = createRuntimeHarness();
  const table = new RuntimeElement({
    "data-sphinx-source-end-line": "23", "data-sphinx-source-file": "/workspace/active.md", "data-sphinx-source-line": "20",
  }, cellHarness.windowState, 100, 100, "table");
  const row = new RuntimeElement({}, cellHarness.windowState, 100, 30, "tr");
  row.rowIndex = 1;
  const cell = new RuntimeElement({}, cellHarness.windowState, 100, 30, "td");
  cell.cellIndex = 1;
  table.appendChild(row);
  row.appendChild(cell);
  turnEditModeOn(cellHarness);
  cellHarness.dispatchDocument("click", { target: cell, preventDefault: () => undefined, stopPropagation: () => undefined });
  sourceReply(cellHarness, "not a pipe table\n");
  const fallback = cellHarness.createdElements.find((element) => element.getAttribute("aria-label") === "Raw Markdown block");
  assert.ok(fallback, "a cell whose source is no pipe table falls back to the raw text box");
  assert.equal(fallback.parentElement?.getAttribute("aria-label"), "Raw Markdown editor");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S7
test("an open block editor ignores a plus insert point, and a click before its source arrived", () => {
  const plusOf = (harness: RuntimeHarness): RuntimeElement => harness.createdElements.find((element) =>
    element.getAttribute("data-sphinx-insert-after-line") !== null && !element.removed)!;
  const press = (plus: RuntimeElement): void => { plus.childElements[0]!.dispatch("click", plainClick()); };

  const free = createRuntimeHarness();
  turnEditModeOn(free);
  press(plusOf(free));
  assert.equal(postsOf(free, "previewEditOpen").length, 1, "the insert point opens an editor when none is open");

  const held = createRuntimeHarness();
  turnEditModeOn(held);
  const plus = plusOf(held);
  openEditorOf(held, 1, "Second paragraph.\n");
  const from = held.messages.length;
  press(plus);
  assert.deepEqual(held.messages.slice(from), [], "ignored, nothing is posted");
  assert.equal(held.createdElements.filter((element) => element.tagName === "TEXTAREA").length, 1,
    "the first editor stays the only one");

  const waiting = createRuntimeHarness();
  turnEditModeOn(waiting);
  waiting.dispatchDocument("click", { target: waiting.mappings[1], preventDefault: () => undefined });
  waiting.dispatchDocument("click", { target: waiting.mappings[2], preventDefault: () => undefined });
  assert.equal(postsOf(waiting, "previewEditOpen").length, 1, "the second click is ignored until the source arrives");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S6
test("a click inside the editor frame does not reach the document listeners", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const frame = blockEditorOf(harness.mappings[1]);
  let stopped = 0;
  frame.dispatch("click", { stopPropagation: () => { stopped += 1; } });
  assert.equal(stopped, 1);
  // A click on another block is for the page: the unchanged editor closes and the other one opens.
  const posted = harness.messages.length;
  textarea.dispatch("blur");
  harness.dispatchDocument("click", { target: harness.mappings[2], preventDefault: () => undefined });
  assert.deepEqual(harness.messages.slice(posted).filter((message) => message.type === "previewEditOpen")
    .map((message) => message.line), [Number(harness.mappings[2].getAttribute("data-sphinx-source-line"))]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-010#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-010#S2
test("the autosave waits 400 ms after the last key, restarts on each key and posts no unchanged text", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const from = harness.messages.length;
  const saves = () => postsOf(harness, "previewEditSave", from);
  const type = (text: string): void => {
    textarea.value = text;
    textarea.dispatch("input");
  };
  for (let length = 1; length <= 10; length += 1) {
    type("abcdefghij".slice(0, length));
    harness.advanceTimers(10);
  }
  harness.advanceTimers(389);
  assert.equal(saves().length, 0, "399 ms after the last key");
  type("abcdefghijk");
  harness.advanceTimers(399);
  assert.equal(saves().length, 0, "a key before the delay elapses restarts it");
  harness.advanceTimers(1);
  assert.deepEqual(saves().map((save) => [save.final, save.editedText]), [[false, "abcdefghijk\n"]]);
  type("abcdefghijk");
  harness.advanceTimers(1000);
  assert.equal(saves().length, 1, "the timer fires with the text just posted: nothing is sent");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S4
test("Done, Ctrl+Enter, Cmd+Enter and leaving post one final save with the latest text; plain Enter does not", () => {
  const finishes: Array<[string, (harness: RuntimeHarness, textarea: RuntimeElement) => void]> = [
    ["Done", (harness) => findButton(harness, DONE).dispatch("click")],
    ["leaving", (_harness, textarea) => textarea.dispatch("blur", { relatedTarget: null })],
    ["Ctrl+Enter", (_harness, textarea) => textarea.dispatch("keydown", key("Enter", { ctrlKey: true }).event)],
    ["Cmd+Enter", (_harness, textarea) => textarea.dispatch("keydown", key("Enter", { metaKey: true }).event)],
  ];
  for (const [name, finish] of finishes) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    textarea.value = "Second paragraph, changed.";
    textarea.dispatch("input");
    const from = harness.messages.length;
    finish(harness, textarea);
    harness.advanceTimers(1000);
    assert.deepEqual(postsOf(harness, "previewEditSave", from).map((save) => [save.final, save.editedText]),
      [[true, "Second paragraph, changed.\n"]], `${name}: one final save, the pending autosave is dropped`);
  }
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const combined = key("Enter", { ctrlKey: true });
  const plain = key("Enter");
  textarea.value = "Second paragraph, changed.";
  textarea.dispatch("input");
  const from = harness.messages.length;
  textarea.dispatch("keydown", plain.event);
  assert.equal(plain.prevented(), false, "a plain Enter is a new line");
  assert.deepEqual(postsOf(harness, "previewEditSave", from), [], "the editor is not finished");
  textarea.dispatch("keydown", combined.event);
  assert.equal(combined.prevented(), true, "Ctrl+Enter is taken by the editor");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S6
test("Done, leaving the text box and Ctrl+Enter close an unchanged editor without a save or a cancel", () => {
  const finishes: Array<[string, (harness: RuntimeHarness, textarea: RuntimeElement) => void]> = [
    ["Done", (harness) => findButton(harness, DONE).dispatch("click")],
    ["leaving", (_harness, textarea) => textarea.dispatch("blur", { relatedTarget: null })],
    ["Ctrl+Enter", (_harness, textarea) => textarea.dispatch("keydown", key("Enter", { ctrlKey: true }).event)],
  ];
  for (const [name, finish] of finishes) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    const from = harness.messages.length;
    finish(harness, textarea);
    harness.advanceTimers(1000);
    assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null, `${name}: the editor closes`);
    assert.deepEqual(harness.messages.slice(from).map((message) => message.type)
      .filter((type) => type === "previewEditSave" || type === "previewEditCancel"), [], name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S2
test("the status line reads Saving Markdown… from the final save on, and shows an error that refuses it", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph, changed.";
  textarea.dispatch("input");
  const status = statusLine(harness);
  findButton(harness, DONE).dispatch("click");
  const save = postsOf(harness, "previewEditSave").at(-1)!;
  assert.equal(save.final, true);
  assert.equal(status.textContent, "Saving Markdown…");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "the editor waits for the render");
  harness.dispatchMessage({
    type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: save.editId, error: "The preview is stale. Reopen the block before saving.",
  });
  assert.equal(status.textContent, "The preview is stale. Reopen the block before saving.");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S7
test("Done, Ctrl+Enter and the blur post one final save while the first is in flight", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph, changed.";
  textarea.dispatch("input");
  findButton(harness, DONE).dispatch("click");
  const before = harness.messages.length;
  findButton(harness, DONE).dispatch("click");
  textarea.dispatch("blur");
  textarea.dispatch("keydown", { key: "Enter", ctrlKey: true, preventDefault: () => undefined });
  assert.deepEqual(postsOf(harness, "previewEditSave", before), [], "no second final save");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "it waits for the first one");
  assert.equal(postsOf(harness, "previewEditSave").filter((message) => message.final === true).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-012#S4
test("Cancel and Escape close the editor while the final save is in flight", () => {
  for (const leave of ["Cancel", "Escape"]) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    textarea.value = "Second paragraph, changed.";
    textarea.dispatch("input");
    findButton(harness, DONE).dispatch("click");
    const before = harness.messages.length;
    if (leave === "Cancel") findButton(harness, CANCEL).dispatch("click");
    else textarea.dispatch("keydown", key("Escape").event);
    assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null, `${leave}: the editor closes`);
    const posted = harness.messages.slice(before).map((message) => message.type);
    assert.deepEqual(posted, ["previewEditClosed"], `${leave}: the host is told the editor closed, nothing else`);
    assert.equal(postsOf(harness, "previewEditSave").filter((message) => message.final === true).length, 1,
      `${leave}: the save is not posted again`);
  }

  const idle = createRuntimeHarness();
  const idleTextarea = openBlockEditorWithSource(idle);
  idleTextarea.dispatch("keydown", key("Escape").event);
  assert.equal(idle.mappings[1].getAttribute("data-sphinx-preview-editing"), null, "before the save Escape cancels");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-012#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-012#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-012#S6
test("Escape or Cancel closes a block editor; only autosaved text is cancelled, and an IME Escape is ignored", () => {
  const open = () => {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    const opened = postsOf(harness, "previewEditOpen").at(-1)!;
    textarea.value = "Second paragraph, typed.";
    textarea.dispatch("input");
    return { harness, textarea, opened, before: harness.messages.length };
  };
  const editing = (harness: RuntimeHarness) => harness.mappings[1].getAttribute("data-sphinx-preview-editing");

  const unsaved = open();
  unsaved.textarea.dispatch("keydown", key("Escape").event);
  assert.equal(editing(unsaved.harness), null, "nothing autosaved: the editor closes");
  unsaved.textarea.dispatch("blur");
  unsaved.harness.flushTimers();
  assert.deepEqual(unsaved.harness.messages.slice(unsaved.before), [], "no save and no cancel, also after a blur");

  const saved = open();
  saved.harness.flushTimers();
  const mark = saved.harness.messages.length;
  findButton(saved.harness, CANCEL).dispatch("click");
  assert.equal(editing(saved.harness), null, "after an autosave: the editor closes");
  const cancels = postsOf(saved.harness, "previewEditCancel", mark);
  assert.equal(cancels.length, 1);
  assert.deepEqual(
    [cancels[0]!.editId, cancels[0]!.line, cancels[0]!.endLine],
    [saved.opened.editId, saved.opened.line, saved.opened.endLine],
    "the cancel names the editor and its lines",
  );

  const composing = open();
  composing.textarea.dispatch("keydown", key("Escape", { isComposing: true }).event);
  assert.equal(editing(composing.harness), "true", "during a composition the editor stays open");
  assert.deepEqual(composing.harness.messages.slice(composing.before), [], "no save and no cancel");
  composing.textarea.dispatch("keydown", key("Escape").event);
  assert.equal(editing(composing.harness), null, "after the composition Escape cancels");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
test("the Refresh button is disabled while a block editor is open and enabled again when it closes", () => {
  const harness = createRuntimeHarness();
  assert.equal(harness.refreshButton.disabled, false);
  const textarea = openBlockEditorWithSource(harness);
  assert.equal(harness.refreshButton.disabled, true);
  textarea.dispatch("keydown", key("Escape").event);
  assert.equal(harness.refreshButton.disabled, false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
test("a refresh asked from the page over an open block editor shows a message and posts no refresh", () => {
  const harness = createRuntimeHarness();
  openBlockEditorWithSource(harness);
  const before = harness.messages.length;
  harness.refreshButton.dispatch("click");
  assert.equal(statusLine(harness).textContent, "Save or cancel this edit before refreshing.");
  assert.deepEqual(postsOf(harness, "previewRefresh", before), []);

  const idle = createRuntimeHarness();
  idle.refreshButton.dispatch("click");
  assert.equal(postsOf(idle, "previewRefresh").length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S9
test("a refused open leaves the frame without a text box and records the error", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  const editId = harness.messages.at(-1)?.editId;
  const status = statusLine(harness);
  harness.dispatchMessage({
    type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: "another", error: "Not for this editor.",
  });
  assert.equal(status.textContent, "Loading Markdown source…", "the answer of another editor is ignored");
  harness.dispatchMessage({
    type: "previewEditSource", ...MOVE_IDENTIFIERS, editId, error: "Another Markdown block is already being edited.",
  });
  assert.equal(status.textContent, "Another Markdown block is already being edited.");
  const frame = blockEditorOf(harness.mappings[1]);
  assert.equal(frame.childElements.length, 2, "the reason and a Close button, no text box");
  assert.equal(status.parentElement, frame, "the reason is in the frame");
  assert.equal(harness.createdElements.some((element) => element.tagName === "TEXTAREA"), false);
  assert.equal(harness.refreshButton.disabled, false, "Refresh works again");
  const close = frame.childElements[1]!.childElements[0]!;
  assert.equal(close.textContent, "Close");
  const posted = harness.messages.length;
  close.dispatch("click");
  assert.equal(frame.removed, true, "Close leaves the refused frame");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null);
  assert.deepEqual(postsOf(harness, "previewEditCancel", posted), [], "nothing was held by the host");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S4
test("Escape and a click on another block leave the frame of a refused open", () => {
  const refuse = (): ReturnType<typeof createRuntimeHarness> => {
    const harness = createRuntimeHarness();
    turnEditModeOn(harness);
    harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
    harness.dispatchMessage({
      type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: harness.messages.at(-1)?.editId,
      error: "The preview is out of date. Try again once it has refreshed.",
    });
    return harness;
  };
  const escaped = refuse();
  const frame = blockEditorOf(escaped.mappings[1]);
  assert.equal(statusLine(escaped).textContent, "The preview is out of date. Try again once it has refreshed.");
  const escapeFrom = escaped.messages.length;
  escaped.dispatchDocument("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(frame.removed, true, "Escape closes the frame");
  assert.deepEqual(postsOf(escaped, "previewEditCancel", escapeFrom), []);
  assert.equal(escaped.refreshButton.disabled, false);

  const clicked = refuse();
  const before = clicked.messages.length;
  clicked.dispatchDocument("click", { target: clicked.mappings[2], preventDefault: () => undefined });
  const opens = postsOf(clicked, "previewEditOpen", before);
  assert.equal(opens.length, 1, "another block opens");
  assert.equal(opens[0]!.line, Number(clicked.mappings[2].getAttribute("data-sphinx-source-line")));
  assert.equal(blockEditorOf(clicked.mappings[1])?.removed ?? true, true, "the refused frame is gone");
  assert.deepEqual(postsOf(clicked, "previewEditCancel", before), []);

  const refreshed = refuse();
  const refreshBefore = refreshed.messages.length;
  const refreshedFrame = blockEditorOf(refreshed.mappings[1]);
  refreshed.refreshButton.dispatch("click");
  assert.equal(refreshedFrame.removed, true, "Refresh closes the frame");
  assert.deepEqual(postsOf(refreshed, "previewEditCancel", refreshBefore), []);
  assert.equal(postsOf(refreshed, "previewRefresh", refreshBefore).length, 1, "Refresh runs");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S8
test("a refused insertion open shows the reason in the new block editor", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  insertPointAfterLine(harness, 1).childElements[0]!.dispatch("click", plainClick());
  const open = harness.messages.at(-1)!;
  assert.deepEqual([open.type, open.insertAfterLine], ["previewEditOpen", 1]);
  harness.dispatchMessage({
    type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: open.editId,
    error: "The preview is stale. Refresh it before editing this block.",
  });
  assert.equal(statusLine(harness).textContent, "The preview is stale. Refresh it before editing this block.");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S7
test("a refused save keeps the typed text and lets the next input save again", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph, changed.";
  textarea.dispatch("input");
  harness.flushTimers();
  const status = statusLine(harness);
  findButton(harness, DONE).dispatch("click");
  const save = postsOf(harness, "previewEditSave").at(-1)!;
  assert.equal(save.final, true);
  harness.dispatchMessage({
    type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: save.editId, error: "VS Code could not apply the Markdown edit.",
  });
  assert.equal(textarea.value, "Second paragraph, changed.");
  assert.equal(status.textContent, "VS Code could not apply the Markdown edit.");
  const before = harness.messages.length;
  textarea.value = "Second paragraph, changed again.";
  textarea.dispatch("input");
  assert.match(status.textContent, /Esc: cancel/u, "the key hint returns to the status line");
  harness.flushTimers();
  const saves = postsOf(harness, "previewEditSave", before);
  assert.equal(saves.length, 1, "the next autosave is posted");
  assert.equal(saves[0]!.editedText, "Second paragraph, changed again.\n");
  assert.equal(saves[0]!.final, false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-135#S2
test("the conflict of an outside change shows in the open editor and keeps the typed text", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph, typed.";
  textarea.dispatch("input");
  harness.flushTimers();
  const save = postsOf(harness, "previewEditSave").at(-1)!;
  const conflict = "The source block changed outside the preview while it was being edited. "
    + "Copy your text, then reopen the block.";
  harness.dispatchMessage({ type: "previewEditSource", ...MOVE_IDENTIFIERS, editId: save.editId, error: conflict });
  assert.equal(statusLine(harness).textContent, conflict);
  assert.equal(textarea.value, "Second paragraph, typed.");
  const root = (harness.document as { documentElement: RuntimeElement }).documentElement;
  assert.notEqual(root.getAttribute("data-sphinx-preview-block-editing"), null, "the editor stays open");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S7
test("opening an editor on a page at its very top does not scroll it", () => {
  const harness = createRuntimeHarness();
  harness.windowState.paletteHeight = 44;
  openBlockEditorWithSource(harness);
  harness.flushFrames();
  assert.equal(harness.windowState.scrollY, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S8
// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S9
test("closing an editor scrolls the page back by the shift applied on opening", () => {
  const shifted = createRuntimeHarness();
  shifted.windowState.scrollY = 200;
  shifted.dispatchWindow("scroll");
  shifted.flushFrames();
  shifted.windowState.paletteHeight = 44;
  const textarea = openBlockEditorWithSource(shifted);
  assert.equal(shifted.windowState.scrollY, 244, "opening scrolled down by the palette height");
  textarea.dispatch("keydown", key("Escape").event);
  shifted.flushFrames();
  assert.equal(shifted.windowState.scrollY, 200, "closing scrolled back");
  // The anchor line follows the scroll back: 30.8 is the line now read at 200, 35.4 the line of the open editor.
  const refreshFrom = shifted.messages.length;
  shifted.refreshButton.dispatch("click");
  const anchorLine = Number(postsOf(shifted, "previewRefresh", refreshFrom)[0].anchorLine);
  assert.ok(Math.abs(anchorLine - 30.8) < 0.1, `anchor line ${anchorLine}`);

  // The scroll back stays within the scroll bounds of the page: 0 and 2000 - 100.
  for (const [scrolledTo, expected] of [[10, 0], [1_990, 1_900]]) {
    const bounded = createRuntimeHarness();
    bounded.windowState.scrollY = 200;
    bounded.dispatchWindow("scroll");
    bounded.flushFrames();
    bounded.windowState.paletteHeight = 44;
    const editor = openBlockEditorWithSource(bounded);
    bounded.windowState.scrollY = scrolledTo;
    editor.dispatch("keydown", key("Escape").event);
    bounded.flushFrames();
    assert.equal(bounded.windowState.scrollY, expected, `from ${scrolledTo}`);
  }

  const plain = createRuntimeHarness();
  plain.windowState.scrollY = 200;
  plain.dispatchWindow("scroll");
  plain.flushFrames();
  const plainTextarea = openBlockEditorWithSource(plain);
  assert.equal(plain.windowState.scrollY, 200, "no shift on opening");
  plainTextarea.dispatch("keydown", key("Escape").event);
  plain.flushFrames();
  assert.equal(plain.windowState.scrollY, 200, "no scroll on closing");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-015#S5
test("Home and End move the caret to the start and to the end before the last line break", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Hello\nworld\n\n";
  textarea.setSelectionRange(3, 3);
  const end = key("End");
  textarea.dispatch("keydown", end.event);
  assert.equal(end.prevented(), true, "the preview does not scroll");
  assert.deepEqual(textarea.selectionRange, [11, 11]);
  const home = key("Home");
  textarea.dispatch("keydown", home.event);
  assert.equal(home.prevented(), true);
  assert.deepEqual(textarea.selectionRange, [0, 0]);

  textarea.setSelectionRange(3, 3);
  for (const modifier of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { isComposing: true }]) {
    const native = key("Home", modifier);
    textarea.dispatch("keydown", native.event);
    assert.equal(native.prevented(), false, JSON.stringify(modifier));
    assert.deepEqual(textarea.selectionRange, [3, 3]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-015#S5
test("Shift with Home or End extends the selection from its anchor", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Hello\nworld\n";
  textarea.setSelectionRange(3, 3);
  textarea.dispatch("keydown", key("End", { shiftKey: true }).event);
  assert.deepEqual(textarea.selectionRange, [3, 11]);
  assert.equal(textarea.selectionDirection, "forward");

  textarea.setSelectionRange(2, 8, "backward");
  textarea.dispatch("keydown", key("Home", { shiftKey: true }).event);
  assert.deepEqual(textarea.selectionRange, [0, 8], "the anchor is the end of the backward selection");
  assert.equal(textarea.selectionDirection, "backward");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-015#S9
test("Shift, Cmd and Ctrl with Enter in the alt text of an image are not the alt text rule", () => {
  const source = "![image.png](image.png) tail\n";
  const native = createRuntimeHarness();
  const textarea = openEditorOf(native, 1, source);
  textarea.setSelectionRange(2, 11);
  const shifted = key("Enter", { shiftKey: true });
  textarea.dispatch("keydown", shifted.event);
  assert.equal(shifted.prevented(), false, "Shift+Enter stays native");
  assert.deepEqual(textarea.selectionRange, [2, 11]);
  assert.equal(postsOf(native, "previewEditSave", 0).some((save) => save.final === true), false);

  for (const modifier of [{ metaKey: true }, { ctrlKey: true }]) {
    const harness = createRuntimeHarness(modifier.metaKey ? { platform: "MacIntel" } : {});
    const editor = openEditorOf(harness, 1, source);
    editor.value += "!";
    editor.dispatch("input");
    editor.setSelectionRange(2, 11);
    editor.dispatch("keydown", key("Enter", modifier).event);
    assert.deepEqual(editor.selectionRange, [2, 11], "the caret does not move after the image");
    assert.equal(postsOf(harness, "previewEditSave", 0).at(-1)?.final, true, JSON.stringify(modifier) + " is Done");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S4
test("arrow keys with a modifier or with a selection stay in the text box", () => {
  const harness = createRuntimeHarness();
  const textarea = openEditorOf(harness, 1, "one\ntwo\n");
  harness.window.okfCaretLineProbe = () => ({ first: true, last: true });
  const before = harness.messages.length;
  textarea.setSelectionRange(0, 0);
  for (const modifier of [{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    const press = key("ArrowUp", modifier);
    textarea.dispatch("keydown", press.event);
    assert.equal(press.prevented(), false, JSON.stringify(modifier));
  }
  textarea.setSelectionRange(0, 3);
  const selected = key("ArrowLeft");
  textarea.dispatch("keydown", selected.event);
  assert.equal(selected.prevented(), false);
  assert.deepEqual(harness.messages.slice(before), [], "the editor stays open");

  textarea.setSelectionRange(0, 0);
  const plain = key("ArrowUp");
  textarea.dispatch("keydown", plain.event);
  assert.equal(plain.prevented(), true, "a plain arrow at the edge leaves for the block above");
});

test("arrow navigation stops at the first and at the last block", () => {
  const first = createRuntimeHarness();
  const firstBox = openEditorOf(first, 0, "First\n");
  first.window.okfCaretLineProbe = () => ({ first: true, last: true });
  const count = first.messages.length;
  firstBox.setSelectionRange(0, 0);
  const up = key("ArrowUp");
  firstBox.dispatch("keydown", up.event);
  assert.equal(up.prevented(), false);
  assert.deepEqual(first.messages.slice(count), []);
  assert.equal(first.mappings[0].getAttribute("data-sphinx-preview-editing"), "true");

  const last = createRuntimeHarness();
  const lastBox = openEditorOf(last, 2, "Last\n");
  last.window.okfCaretLineProbe = () => ({ first: true, last: true });
  const lastCount = last.messages.length;
  lastBox.setSelectionRange(lastBox.value.length, lastBox.value.length);
  const down = key("ArrowDown");
  lastBox.dispatch("keydown", down.event);
  assert.equal(down.prevented(), false);
  assert.deepEqual(last.messages.slice(lastCount), []);
  assert.equal(last.mappings[2].getAttribute("data-sphinx-preview-editing"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-024#S5
test("a keyboard move that never lands is forgotten after five seconds", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true }, virtualClock: true });
  const target = harness.mappings[1];
  harness.dispatchDocument("keydown", altKey("ArrowDown", { target }));
  assert.equal(moveMessages(harness).length, 1);
  harness.dispatchDocument("keydown", altKey("ArrowDown", { target }));
  assert.equal(moveMessages(harness).length, 1, "a chord during the flight is ignored");
  harness.advanceTimers(4999);
  harness.dispatchDocument("keydown", altKey("ArrowDown", { target }));
  assert.equal(moveMessages(harness).length, 1, "still in flight at 4999 ms");
  harness.advanceTimers(1);
  harness.dispatchDocument("keydown", altKey("ArrowDown", { target }));
  assert.equal(moveMessages(harness).length, 2, "forgotten at 5000 ms, the new chord is accepted");

  const answered = createRuntimeHarness({ savedState: { editMode: true }, virtualClock: true });
  answered.dispatchDocument("keydown", altKey("ArrowDown", { target: answered.mappings[1] }));
  const timers = answered.pendingTimerCount();
  answered.advanceTimers(1000);
  answered.dispatchMessage({ type: "previewBlockMoveResult", ...MOVE_IDENTIFIERS, ok: false, reason: "no" });
  // The refusal now also shows its reason for six seconds: that timer replaces the flight timer.
  assert.ok(answered.pendingTimerCount() <= timers, "the flight timer is cleared by the answer");
  answered.advanceTimers(6000);
  assert.equal(answered.pendingTimerCount(), 0, "nothing is left running");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-023#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-023#S7
test("the paste chord on the insert point of an included block shows a notice and posts nothing", () => {
  const harness = createRuntimeHarness();
  harness.mappings[1].setAttribute("data-sphinx-preview-included", "true");
  turnEditModeOn(harness);
  const paste = (line: number) => harness.dispatchDocument("keydown", {
    key: "v", ctrlKey: true, target: insertPointAfterLine(harness, line).childElements[0],
    preventDefault: () => undefined, stopPropagation: () => undefined,
  });
  const notice = (): string | undefined => harness.createdElements.find((element) =>
    element.className.split(" ").includes("sphinx-preview-selection-status"))?.textContent;
  const before = harness.messages.length;
  paste(52);
  assert.equal(notice(), "Text cannot be pasted next to a block that comes from an included file.");
  assert.deepEqual(postsOf(harness, "previewBlocksPaste", before), []);
  harness.advanceTimers(3999);
  assert.match(notice() ?? "", /included file/u, "the notice stays for four seconds");
  harness.advanceTimers(1);
  assert.doesNotMatch(notice() ?? "", /included file/u);

  paste(1);
  const pastes = postsOf(harness, "previewBlocksPaste", before);
  assert.equal(pastes.length, 1);
  assert.equal(pastes[0]!.insertAfterLine, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-006#S2
test("the hover outline is the pointed cell, the code block of a fence, and a list item in an admonition body", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const table = mappedElement(harness, "table", 20, 24);
  const row = new RuntimeElement({}, harness.windowState, 0, 20, "tr");
  const cell = new RuntimeElement({}, harness.windowState, 0, 20, "td");
  row.appendChild(cell);
  table.appendChild(row);
  const pre = new RuntimeElement({}, harness.windowState, 0, 20, "pre");
  const code = mappedElement(harness, "code", 30, 34);
  pre.appendChild(code);
  const admonition = mappedElement(harness, "aside", 40, 46);
  admonition.setAttribute("class", "admonition note");
  const list = mappedElement(harness, "ul", 41, 45);
  const item = mappedElement(harness, "li", 41, 42);
  list.appendChild(item);
  admonition.appendChild(list);
  harness.mappings.push(table, code, admonition, list, item);
  const all = [table, cell, pre, code, admonition, list, item];
  for (const [target, outlined, what] of [
    [cell, cell, "a table cell: the cell"],
    [code, pre, "a fence: the code block"],
    [item, item, "a list item in an admonition body: the item"],
  ] as const) {
    harness.dispatchDocument("mouseover", { target });
    harness.flushFrames();
    assert.deepEqual(all.filter((element) => element.getAttribute("data-sphinx-preview-edit-hover") !== null),
      [outlined], what);
  }
});

/** A mapped element of the active document, lines `line` to `endLine`. */
function mappedElement(harness: RuntimeHarness, tagName: string, line: number, endLine: number): RuntimeElement {
  return new RuntimeElement({
    "data-sphinx-preview-document": "file:///active.md",
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": String(line),
    "data-sphinx-source-end-line": String(endLine),
  }, harness.windowState, 0, 20, tagName);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-006#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S3
test("a list item is outlined and opened on its own lines, the list itself outlines and opens the whole list", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  // Lines 5 to 13: an item on 5 to 9 (first line, paragraph, code block), a blank line, then a
  // second item.
  const list = mappedElement(harness, "ul", 5, 13);
  const first = mappedElement(harness, "li", 5, 10);
  const firstLine = mappedElement(harness, "p", 5, 5);
  const body = mappedElement(harness, "p", 7, 7);
  const code = mappedElement(harness, "code", 9, 9);
  first.appendChild(firstLine);
  first.appendChild(body);
  first.appendChild(code);
  const second = mappedElement(harness, "li", 11, 13);
  const secondText = mappedElement(harness, "p", 11, 13);
  second.appendChild(secondText);
  list.appendChild(first);
  list.appendChild(second);

  harness.dispatchDocument("mouseover", { target: body });
  harness.flushFrames();
  assert.equal(first.getAttribute("data-sphinx-preview-edit-hover"), "true", "the item is outlined");
  assert.equal(list.getAttribute("data-sphinx-preview-edit-hover"), null, "the list is not");
  harness.dispatchDocument("mouseover", { target: secondText });
  harness.flushFrames();
  assert.equal(second.getAttribute("data-sphinx-preview-edit-hover"), "true", "the hover moves to the second item");
  assert.equal(first.getAttribute("data-sphinx-preview-edit-hover"), null);
  harness.dispatchDocument("mouseover", { target: list });
  harness.flushFrames();
  assert.equal(list.getAttribute("data-sphinx-preview-edit-hover"), "true", "the list itself outlines the whole list");

  const before = harness.messages.length;
  harness.dispatchDocument("click", { target: code, preventDefault: () => undefined });
  const opens = postsOf(harness, "previewEditOpen", before);
  assert.equal(opens.length, 1);
  assert.deepEqual([opens[0]!.line, opens[0]!.endLine], [5, 10], "the item's lines, the blank line before the next item included");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S3
test("a click on the list itself, outside its items, opens the whole list", () => {
  const harness = createRuntimeHarness();
  turnEditModeOn(harness);
  const list = mappedElement(harness, "ul", 5, 9);
  for (const [line, endLine] of [[5, 6], [7, 9]] as const) {
    const item = mappedElement(harness, "li", line, endLine);
    item.appendChild(mappedElement(harness, "p", line, endLine));
    list.appendChild(item);
  }
  const before = harness.messages.length;
  harness.dispatchDocument("click", { target: list, preventDefault: () => undefined });
  const opens = postsOf(harness, "previewEditOpen", before);
  assert.deepEqual([opens[0]!.line, opens[0]!.endLine], [5, 9], "the whole list, not its first item");
});
