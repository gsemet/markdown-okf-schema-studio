import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installCommentCompose } from "../../../src/page/modules/commentCompose";
import { createCommentDrafts, DRAFTS_STATE_KEY } from "../../../src/page/modules/commentDrafts";
import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import { installImageDrawing } from "../../../src/page/modules/imageDrawing";
import { FakeDocument, FakeElement, FakeText, provideGlobalElement } from "./fakeDom";

/**
 * The typed text of the comment box and of the reply field: the page modules wired as `runtime.ts`
 * wires them. A second `load` with the same saved state is a render that replaced the page: a new
 * document and new modules, which read only that state.
 */

interface Saved { state?: unknown }
interface Posted { type: string; fields: Record<string, any> }

const PASSAGE = "a needle b";
const OTHER = "second passage";
const REMOVED = "This thread was removed. Your reply was not sent.";
const CHANGED = "The passage changed. Your comment was not saved.";

const mapped = (line: number) => ({
  "data-line": String(line), "data-end-line": String(line),
  "data-sphinx-source-line": String(line), "data-sphinx-source-end-line": String(line),
});

const thread = (id = "t1", line = 1, quote = "needle") => ({
  id,
  anchor: { line, endLine: line, quote, prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-10-21T10:00:00Z",
  comments: [{ id: "c1", author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: "Why this?" }],
});

function load(saved: Saved, options: { setting?: "off"; button?: "off" } = {}) {
  const document = new FakeDocument();
  Object.defineProperty(document, "documentElement", { get: () => document });
  if (options.setting) document.setAttribute("data-okf-show-comments", "false");
  if (options.button) document.setAttribute("data-sphinx-preview-comments", "off");
  const first = document.add("p", mapped(1), document.content, PASSAGE);
  const second = document.add("p", mapped(3), document.content, OTHER);
  const timers = new Map<number, { callback: () => void; delay: number }>();
  let nextTimer = 1;
  const frames: Array<() => void> = [];
  let selection: any;
  const window: any = {
    innerWidth: 800, innerHeight: 600, getSelection: () => selection,
    addEventListener: () => undefined,
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
    setTimeout: (callback: () => void, delay = 0) => {
      timers.set(nextTimer, { callback, delay });
      return nextTimer++;
    },
    clearTimeout: (id: number) => { timers.delete(id); },
  };
  const run = (wanted: (delay: number) => boolean): void => {
    for (const [id, timer] of [...timers]) {
      if (!wanted(timer.delay) || !timers.delete(id)) continue;
      timer.callback();
    }
  };
  /** Runs what waits for the running event to be over. */
  const tick = (): void => run((delay) => delay === 0);
  const elapse = (delay: number): void => run((one) => one === delay);
  const posted: Posted[] = [];
  const post = (type: string, fields: Record<string, unknown>): void => {
    posted.push({ type, fields: JSON.parse(JSON.stringify(fields)) });
  };
  let documentId = "one.md";
  let revision = 1;
  provideGlobalElement(FakeElement);
  const drafts = createCommentDrafts(document as never, window, {
    state: {
      getState: () => saved.state,
      // The webview serializes its state.
      setState: (state) => { saved.state = JSON.parse(JSON.stringify(state)); },
    },
    documentId: () => documentId,
    revision: () => revision,
    post,
  });
  const pictures: unknown[][] = [];
  const threads = installCommentThreads(document as never, window, {
    reply: (threadId, body, boxId) => post("previewCommentReply", { threadId, body, boxId }),
    resolve: () => undefined,
    remove: () => undefined,
    drafts,
  });
  const compose = installCommentCompose(document as never, window, {
    post, busy: () => false, revision: () => revision, beforeOpen: () => threads.makeWay(), drafts,
    selection: threads.selected,
    picture: (opened, now, drawn) => {
      pictures.push([opened, now, drawn]);
      return { selection: { kind: "block", line: now.line, endLine: now.endLine }, quote: () => "1 frame on a.png",
        live: () => ({ left: 0, top: 0, right: 10, bottom: 10 }), target: () => ({ ...opened, frames: drawn }),
        closed: () => undefined };
    },
  });

  const box = () => document.querySelector("[data-okf-comment-compose]");
  const popover = () => document.querySelector("[data-okf-comment-popover]");
  const textarea = (holder: FakeElement | null) => holder?.querySelector("textarea") as (FakeElement & { value: string }) | null;
  const alert = (holder: FakeElement | null) => holder?.querySelector("[data-okf-comment-error]")?.textContent;
  const buttons = (holder: FakeElement | null) => holder?.querySelectorAll("button").map((one) => one.textContent) ?? [];
  const press = (holder: FakeElement | null, label: string): void => {
    const button = holder?.querySelectorAll("button").find((one) => one.textContent === label);
    assert.ok(button, `no "${label}" button`);
    document.fire("click", { target: button });
    tick();
  };
  const type = (holder: FakeElement | null, value: string): void => {
    const field = textarea(holder)!;
    field.value = value;
    document.fire("input", { target: field });
  };
  const select = (block: FakeElement = first): void => {
    const node = block.childNodes.find((child) => child instanceof FakeText) ?? block;
    selection = {
      rangeCount: 1, isCollapsed: false,
      toString: () => "needle",
      removeAllRanges: () => { selection = undefined; },
      getRangeAt: () => ({
        startContainer: node, startOffset: 0, endContainer: node, endOffset: 4,
        getBoundingClientRect: () => ({ left: 20, top: 40, right: 120, bottom: 60 }),
      }),
    };
    document.fire("selectionchange");
    for (const callback of frames.splice(0)) callback();
  };
  const shortcut = (target: FakeElement = first) =>
    document.fire("keydown", { target, key: "m", code: "KeyM", ctrlKey: true, altKey: true });
  const picture = {
    selection: { kind: "block" as const, line: 1, endLine: 1 },
    quote: () => "1 frame on a.png",
    live: () => ({ left: 0, top: 0, right: 10, bottom: 10 }),
    target: () => ({ kind: "image" as const, image: 1, line: 1, endLine: 1, src: "a.png", width: 10, height: 10,
      frames: [{ x: 1, y: 1, width: 2, height: 2 }] }),
    closed: () => undefined,
  };
  /** The four ways a new comment box opens. */
  const ways: Record<string, () => void> = {
    button: () => { select(); press(document.body, "Comment"); },
    shortcut: () => { select(); shortcut(); },
    "block action": () => { compose.openBlock(second as never, 3, 3); },
    "frame on a picture": () => { compose.openPicture(picture); },
  };
  /** Opens a box on the first passage and types in it. */
  const comment = (text: string): void => {
    ways.button!();
    type(box(), text);
  };
  const openThread = (id = "t1"): void => {
    document.querySelector(`[data-okf-comment-thread]`)!.fire("click");
    assert.equal(popover()?.getAttribute("data-okf-comment-popover"), id);
  };
  /** Opens the popover of the thread and types a reply. */
  const reply = (text: string): void => {
    openThread();
    type(popover(), text);
  };
  const answer = (message: Record<string, unknown>): void => {
    const last = [...posted].reverse().find((one) => one.type === "previewCommentCreate"
      || one.type === "previewCommentReply")!;
    const full = {
      kind: last.type === "previewCommentCreate" ? "create" : "reply",
      boxId: last.fields.boxId, threadId: last.fields.threadId, ...message,
    };
    if (!compose.result(full)) threads.result(full);
    tick();
  };
  const of = (type: string) => posted.filter((one) => one.type === type);
  /** Answers the locate of every box asked about, as the host does. */
  const located = (fields: Record<string, unknown> = {}): void => {
    for (const { fields: asked } of of("previewCommentBoxLocate")) {
      drafts.located({ boxId: asked.boxId, revision, ...fields });
    }
    tick();
  };
  const toggle = (by: "button" | "setting", shown: boolean): void => {
    if (by === "button") {
      const pressed = document.add("button", { "data-sphinx-preview-comments-toggle": "true" }, document.body);
      document.fire("mousedown", { target: pressed });
      document.fire("pointerdown", { target: pressed });
      document.setAttribute("data-sphinx-preview-comments", shown ? "on" : "off");
      document.fire("mouseup", { target: pressed });
      pressed.remove();
    } else document.setAttribute("data-okf-show-comments", shown ? "true" : "false");
    // As runtime.ts and hostHandlers.ts call them.
    threads.visibilityChanged();
    compose.visibilityChanged();
    tick();
  };
  const kept = () => ((saved.state as { [DRAFTS_STATE_KEY]?: Array<Record<string, any>> } | undefined)
    ?.[DRAFTS_STATE_KEY]) ?? [];
  return {
    document, window, first, second, drafts, threads, compose, posted, of, box, popover, textarea, alert, buttons,
    press, type, select, shortcut, ways, comment, openThread, reply, answer, located, toggle, kept, tick, elapse,
    pictures,
    show: (...list: unknown[]) => { threads.setThreads(list); tick(); },
    resume: () => { drafts.resume(); tick(); },
    showDocument: (id: string) => { documentId = id; },
    renderAgain: () => { revision += 1; },
  };
}

type Page = ReturnType<typeof load>;

const WAYS = ["button", "shortcut", "block action", "frame on a picture"];

/** A box whose Save was refused because its passage changed. */
function refused(page: Page, text: string): void {
  page.comment(text);
  page.press(page.box(), "Save");
  page.answer({ ok: false, conflict: true, reason: CHANGED });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
test("a conflict keeps the text and offers Select again and Cancel, not Save", () => {
  const page = load({});
  refused(page, "Is this right?");
  assert.equal(page.textarea(page.box())!.value, "Is this right?");
  assert.equal(page.alert(page.box()), CHANGED);
  assert.deepEqual(page.buttons(page.box()), ["Select again", "Cancel"]);
  page.press(page.box(), "Select again");
  assert.equal(page.box(), null, "the box folds");
  assert.equal(page.of("previewCommentBoxClose").length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
test("a refusal without the conflict field keeps Save, whatever its words", () => {
  const page = load({});
  page.comment("Is this right?");
  page.press(page.box(), "Save");
  page.answer({ ok: false, reason: CHANGED });
  assert.deepEqual(page.buttons(page.box()), ["Save", "Cancel"]);
});

for (const way of WAYS) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
  test(`after Select again the box opened by the ${way} holds the text, with Save and Cancel`, () => {
    const page = load({});
    refused(page, "Is this right?");
    page.press(page.box(), "Select again");
    page.ways[way]!();
    assert.equal(page.textarea(page.box())!.value, "Is this right?");
    assert.deepEqual(page.buttons(page.box()), ["Save", "Cancel"]);
    assert.equal(page.alert(page.box()), undefined);
    page.press(page.box(), "Save");
    assert.equal(page.of("previewCommentCreate")[1]!.fields.body, "Is this right?");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
test("Cancel asks before the fold and after it; in an ordinary box it closes at once", () => {
  const page = load({});
  refused(page, "Is this right?");
  page.press(page.box(), "Cancel");
  assert.match(page.box()!.textContent, /Discard this comment\?/u);
  page.press(page.box(), "Keep editing");
  page.press(page.box(), "Select again");
  page.ways.button!();
  page.press(page.box(), "Cancel");
  assert.match(page.box()!.textContent, /Discard this comment\?/u, "after the fold");
  page.press(page.box(), "Discard");
  assert.equal(page.box(), null);
  assert.deepEqual(page.kept(), []);
  page.ways.button!();
  assert.equal(page.textarea(page.box())!.value, "", "the discarded text does not come back");
  page.type(page.box(), "Ordinary");
  page.press(page.box(), "Cancel");
  assert.equal(page.box(), null);
  assert.deepEqual(page.kept(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
test("of two waiting texts the next box takes the older, the one after it the other", () => {
  const page = load({});
  page.show(thread());
  page.reply("Older text");
  page.show();
  page.press(page.popover(), "Select again");
  assert.equal(page.popover(), null);
  page.show(thread());
  page.reply("Newer text");
  page.show();
  page.press(page.popover(), "Select again");
  page.ways.button!();
  assert.equal(page.textarea(page.box())!.value, "Older text");
  page.press(page.box(), "Save");
  page.answer({ ok: true });
  page.ways.button!();
  assert.equal(page.textarea(page.box())!.value, "Newer text");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
test("a waiting text belongs to its document", () => {
  const page = load({});
  refused(page, "Of the first document");
  page.press(page.box(), "Select again");
  page.showDocument("two.md");
  page.ways.button!();
  assert.equal(page.textarea(page.box())!.value, "", "another document: an empty box");
  page.press(page.box(), "Cancel");
  page.showDocument("one.md");
  page.ways.button!();
  assert.equal(page.textarea(page.box())!.value, "Of the first document");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload opens the box again with its text, on the passage the host found", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.comment("Half typed");
  const boxId = before.of("previewCommentBoxOpen")[0]!.fields.boxId;
  const page = load(saved);
  page.resume();
  assert.equal(page.box(), null, "the box waits for its place");
  const [locate] = page.of("previewCommentBoxLocate");
  assert.equal(locate!.fields.boxId, boxId);
  assert.equal(locate!.fields.selection.kind, "range");
  page.located({ place: { line: 1, endLine: 1 } });
  assert.equal(page.textarea(page.box())!.value, "Half typed");
  assert.deepEqual(page.buttons(page.box()), ["Save", "Cancel"]);
  page.press(page.box(), "Save");
  const [create] = page.of("previewCommentCreate");
  assert.equal(create!.fields.boxId, boxId);
  assert.deepEqual(create!.fields.selection, locate!.fields.selection, "as the box was opened");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload puts the box next to a passage that moved, and Save sends it as opened", () => {
  const saved: Saved = {};
  load(saved).comment("Half typed");
  const page = load(saved);
  page.resume();
  page.located({ place: { line: 3, endLine: 3 } });
  assert.equal(page.drafts.place(page.of("previewCommentBoxLocate")[0]!.fields.boxId)!.line, 3);
  page.press(page.box(), "Save");
  assert.equal(page.of("previewCommentCreate")[0]!.fields.selection.start.line, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload opens the box in conflict when the passage changed", () => {
  const saved: Saved = {};
  load(saved).comment("Half typed");
  const page = load(saved);
  page.resume();
  page.located({ conflict: true, reason: CHANGED });
  assert.equal(page.textarea(page.box())!.value, "Half typed");
  assert.equal(page.alert(page.box()), CHANGED);
  assert.deepEqual(page.buttons(page.box()), ["Select again", "Cancel"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload restores a box in conflict, and Cancel still asks", () => {
  const saved: Saved = {};
  refused(load(saved), "Half typed");
  const page = load(saved);
  page.resume();
  page.located({ place: { line: 1, endLine: 1 } });
  assert.equal(page.alert(page.box()), CHANGED);
  assert.deepEqual(page.buttons(page.box()), ["Select again", "Cancel"]);
  page.press(page.box(), "Cancel");
  assert.match(page.box()!.textContent, /Discard this comment\?/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a waiting text still waits after a reload", () => {
  const saved: Saved = {};
  const before = load(saved);
  refused(before, "Waiting");
  before.press(before.box(), "Select again");
  const page = load(saved);
  page.resume();
  assert.equal(page.box(), null);
  assert.deepEqual(page.of("previewCommentBoxLocate"), []);
  page.ways.button!();
  assert.equal(page.textarea(page.box())!.value, "Waiting");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a hidden text stays hidden and kept through a reload", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.comment("Hidden");
  before.toggle("button", false);
  const page = load(saved, { button: "off" });
  page.resume();
  page.located({ place: { line: 1, endLine: 1 } });
  assert.equal(page.box(), null);
  page.toggle("button", true);
  assert.equal(page.textarea(page.box())!.value, "Hidden");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("an editor with no typed text closes at a reload", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.show(thread());
  before.ways.button!();
  const boxId = before.of("previewCommentBoxOpen")[0]!.fields.boxId;
  const page = load(saved);
  page.resume();
  page.show(thread());
  page.located();
  assert.equal(page.box(), null);
  assert.equal(page.popover(), null);
  assert.deepEqual(page.of("previewCommentBoxClose").map((one) => one.fields.boxId), [boxId]);
  assert.deepEqual(page.kept(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload opens the popover again on its thread with the typed reply", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.show(thread());
  before.reply("Half a reply");
  const page = load(saved);
  page.resume();
  page.show(thread());
  page.located();
  assert.equal(page.textarea(page.popover())!.value, "Half a reply");
  assert.ok(page.buttons(page.popover()).includes("Reply"));
});

for (const posted of [true, false]) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
  test(`a reload whose thread is gone ${posted ? "from the posted list" : "with no list posted"} keeps the reply`, () => {
    const saved: Saved = {};
    const before = load(saved);
    before.show(thread());
    before.reply("Half a reply");
    const page = load(saved);
    page.resume();
    if (posted) page.show();
    page.located();
    // With no list, the page waits for the one that may follow.
    if (!posted) page.elapse(1000);
    assert.equal(page.textarea(page.popover())!.value, "Half a reply");
    assert.equal(page.alert(page.popover()), REMOVED);
    assert.deepEqual(page.buttons(page.popover()), ["Select again", "Cancel"]);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("frames drawn on a picture come back with their box", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.ways["frame on a picture"]!();
  before.type(before.box(), "This corner");
  const page = load(saved);
  page.resume();
  const now = { kind: "image", image: 2, line: 3, endLine: 3, src: "a.png", width: 10, height: 10,
    frames: [{ x: 1, y: 1, width: 2, height: 2 }] };
  page.located({ place: { line: 3, endLine: 3, target: now } });
  assert.equal(page.pictures.length, 1);
  assert.deepEqual(page.pictures[0]![2], now.frames);
  assert.equal(page.textarea(page.box())!.value, "This corner");
  page.press(page.box(), "Save");
  const [create] = page.of("previewCommentCreate");
  assert.deepEqual(create!.fields.target.frames, now.frames);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("the frames are drawn again on the picture of the new page, with its place as opened", () => {
  provideGlobalElement(FakeElement);
  const document = new FakeDocument();
  Object.defineProperty(document, "documentElement", { get: () => document });
  Object.defineProperty(document, "getElementById", { value: () => document.content });
  const block = document.add("p", mapped(3), document.content);
  // The fake DOM has no attribute value selectors.
  Object.defineProperty(document.content, "querySelector", {
    value: (selector: string) => selector === '[data-line="3"]' ? block : null,
  });
  document.add("img", { src: "vscode-resource/a.png" }, block);
  const window = { innerWidth: 800, innerHeight: 600, requestAnimationFrame: () => 1, addEventListener: () => undefined,
    removeEventListener: () => undefined, getComputedStyle: () => ({ getPropertyValue: () => "" }) };
  const drawing = installImageDrawing(document as never, window as never, {
    compose: () => undefined, popoverOpen: () => false, busy: () => false,
  });
  const frames = [{ x: 1, y: 1, width: 2, height: 2 }];
  const opened = { kind: "image" as const, image: 1, line: 1, endLine: 1, src: "a.png", width: 10, height: 10, frames };
  const restored = drawing.restore(opened, { image: 1, line: 3, endLine: 3 }, frames);
  assert.ok(restored);
  const target = restored.target()!;
  assert.deepEqual([target.image, target.line, target.endLine], [1, 1, 1]);
  assert.equal((target as { src?: string }).src, "vscode-resource/a.png", "the address the page has now");
  assert.deepEqual(target.frames, frames);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload between Save and its answer: a saved text does not come back", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.comment("Sent");
  before.press(before.box(), "Save");
  const page = load(saved);
  page.resume();
  page.located({ outcome: { ok: true } });
  assert.equal(page.box(), null);
  assert.deepEqual(page.kept(), []);
  assert.equal(page.of("previewCommentBoxClose").length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload between Save and its answer: a refused text comes back with its reason", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.comment("Sent");
  before.press(before.box(), "Save");
  const page = load(saved);
  page.resume();
  page.located({ place: { line: 1, endLine: 1 }, outcome: { ok: false, reason: "The file is read-only." } });
  assert.equal(page.textarea(page.box())!.value, "Sent");
  assert.equal(page.alert(page.box()), "The file is read-only.");
  assert.deepEqual(page.buttons(page.box()), ["Save", "Cancel"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reload while the Save still runs: the answer that follows counts", () => {
  const saved: Saved = {};
  const before = load(saved);
  before.comment("Sent");
  before.press(before.box(), "Save");
  const create = before.of("previewCommentCreate")[0]!;
  const page = load(saved);
  page.resume();
  page.located({ place: { line: 1, endLine: 1 }, pending: true });
  assert.equal(page.textarea(page.box())!.value, "Sent");
  assert.ok(page.compose.result({ kind: "create", ok: true, boxId: create.fields.boxId }));
  page.tick();
  assert.equal(page.box(), null);
  assert.deepEqual(page.kept(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S3
test("a thread removed leaves the reply with Select again; posted again, the popover is normal", () => {
  const page = load({});
  page.show(thread());
  page.reply("Half a reply");
  page.show();
  assert.equal(page.textarea(page.popover())!.value, "Half a reply");
  assert.equal(page.alert(page.popover()), REMOVED);
  assert.deepEqual(page.buttons(page.popover()), ["Select again", "Cancel"]);
  page.show(thread());
  assert.equal(page.textarea(page.popover())!.value, "Half a reply");
  assert.equal(page.alert(page.popover()), undefined);
  assert.ok(page.buttons(page.popover()).includes("Reply"));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S3
test("a deleted comments file keeps the reply, and its text becomes a new comment", () => {
  const page = load({});
  page.show(thread(), thread("t2", 3, "second"));
  page.reply("Half a reply");
  page.show();
  page.press(page.popover(), "Select again");
  page.ways.button!();
  assert.equal(page.textarea(page.box())!.value, "Half a reply");
  page.press(page.box(), "Save");
  assert.equal(page.of("previewCommentCreate")[0]!.fields.body, "Half a reply");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S3
test("a reply answered with a conflict ends in the same state", () => {
  const page = load({});
  page.show(thread());
  page.reply("Too late");
  page.press(page.popover(), "Reply");
  page.answer({ ok: false, conflict: true, reason: REMOVED });
  assert.equal(page.textarea(page.popover())!.value, "Too late");
  assert.equal(page.alert(page.popover()), REMOVED);
  assert.deepEqual(page.buttons(page.popover()), ["Select again", "Cancel"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S3
test("the comment shortcut over a typed reply asks first and opens no box", () => {
  const page = load({});
  page.show(thread());
  page.reply("Half a reply");
  page.shortcut(page.textarea(page.popover())!);
  assert.equal(page.box(), null);
  assert.match(page.popover()!.textContent, /Discard this reply\?/u);
  page.press(page.popover(), "Keep editing");
  page.select(page.second);
  page.shortcut(page.second);
  assert.equal(page.box(), null, "with a selection too");
  assert.equal(page.textarea(page.popover())!.value, "Half a reply");
});

for (const by of ["button", "setting"] as const) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
  test(`comments hidden by the ${by} close the box without a question and bring it back`, () => {
    const page = load({});
    page.comment("Keep me");
    page.toggle(by, false);
    assert.equal(page.box(), null);
    assert.equal(page.kept()[0]!.text, "Keep me");
    page.toggle(by, true);
    assert.equal(page.textarea(page.box())!.value, "Keep me");
    assert.equal(page.box()!.querySelector("[data-okf-comment-discard]"), null);
  });

  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
  test(`comments hidden by the ${by} close the popover and bring the reply back`, () => {
    const page = load({});
    page.show(thread());
    page.reply("Keep me");
    page.toggle(by, false);
    // The host posts no thread while the setting turns comments off.
    if (by === "setting") page.show();
    assert.equal(page.popover(), null);
    page.toggle(by, true);
    if (by === "setting") page.show(thread());
    assert.equal(page.textarea(page.popover())!.value, "Keep me");
    assert.ok(page.buttons(page.popover()).includes("Reply"));
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
test("a thread removed while comments are hidden: the popover comes back without it", () => {
  const page = load({});
  page.show(thread());
  page.reply("Keep me");
  page.toggle("button", false);
  page.show();
  page.toggle("button", true);
  assert.equal(page.textarea(page.popover())!.value, "Keep me");
  assert.equal(page.alert(page.popover()), REMOVED);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
test("an empty editor hidden with comments does not come back", () => {
  const page = load({});
  page.ways.button!();
  page.toggle("button", false);
  page.toggle("button", true);
  assert.equal(page.box(), null);
  assert.deepEqual(page.kept(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
test("a kept text waits while another box is open and comes back when it closes", () => {
  const page = load({});
  page.show(thread());
  page.reply("The reply");
  page.toggle("button", false);
  // Another box opened before comments show again.
  page.document.setAttribute("data-sphinx-preview-comments", "on");
  page.ways.button!();
  page.compose.visibilityChanged();
  page.threads.visibilityChanged();
  assert.equal(page.popover(), null);
  page.press(page.box(), "Cancel");
  assert.equal(page.textarea(page.popover())!.value, "The reply");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
test("an answer received while comments are hidden counts", () => {
  const page = load({});
  page.comment("Saved while hidden");
  page.press(page.box(), "Save");
  page.toggle("button", false);
  page.answer({ ok: true });
  page.toggle("button", true);
  assert.equal(page.box(), null);
  assert.deepEqual(page.kept(), []);
  page.comment("Refused while hidden");
  page.press(page.box(), "Save");
  page.toggle("button", false);
  page.answer({ ok: false, reason: "The file is read-only." });
  page.toggle("button", true);
  assert.equal(page.textarea(page.box())!.value, "Refused while hidden");
  assert.equal(page.alert(page.box()), "The file is read-only.");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
test("a reply answered while comments are hidden counts", () => {
  const page = load({});
  page.show(thread());
  page.reply("Sent");
  page.press(page.popover(), "Reply");
  page.toggle("button", false);
  page.answer({ ok: true });
  page.toggle("button", true);
  assert.equal(page.popover(), null);
  assert.deepEqual(page.kept(), []);
});
