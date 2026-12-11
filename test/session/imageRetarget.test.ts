/**
 * Changing the frames of a review thread on a picture, on the host side (requirements REVIEW-243,
 * REVIEW-254 and REVIEW-255): what a retarget message writes into the thread block, and what it
 * refuses.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import type { ImageFrame, ImageTarget } from "../../src/core/comments/imageTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { lastThreads, postNow, results, setup, w, type Setup } from "./commentHarness";

const CHANGED = "The document changed meanwhile. Try again.";
const MESSAGES = [{ id: "c_1", author: "Ada", createdAt: "2026-12-11T10:00:00Z", body: "why?" }];
const FIRST: ImageFrame = { x: 10, y: 10, width: 40, height: 40 };
const SECOND: ImageFrame = { x: 100, y: 100, width: 20, height: 20 };
const MOVED: ImageFrame = { x: 12.5, y: 10, width: 40, height: 40 };

const shownAs = (written: string): string => `https://page.test/${encodeURI(written)}`;
const resources = (): Map<string, string> => new Map(["a.png", "b.png", "icon.svg"].map((name) => [shownAs(name), w(name)]));

const stored = (frames: ImageFrame[], src = "a.png", image = 1): ImageTarget => ({ kind: "image", image, src, frames });
const block = (target?: ImageTarget): string => serializeThreadBlock("t_1", false, MESSAGES, "\n", target);
/** A document whose markers of thread t_1, on their own lines, wrap `content`. */
const wrapped = (content: string, thread = block()): string => [
  "# Title", "", markerText("t_1", "start"), "", content, "", markerText("t_1", "end"), "", thread, "",
].join("\n");

/** The message of a page that shows `src` at 200 by 150 native pixels. */
const retarget = (frames: ImageFrame[], extra: Record<string, unknown> = {}, message: Record<string, unknown> = {}) => ({
  threadId: "t_1", revision: 2, ...message,
  target: { kind: "image", image: 1, src: shownAs("a.png"), width: 200, height: 150, frames, ...extra },
});

/** Sends one retarget message to a fresh preview of `source`. */
async function sent(source: string, message: Record<string, unknown>, extra: Record<string, unknown> = {},
  arrange?: (s: Setup) => void) {
  const s = setup();
  const document = s.openDocument(source);
  arrange?.(s);
  const preview = s.preview({ webview: { resources: resources() }, ...extra });
  await s.send("previewCommentRetarget", message, preview);
  return { s, document, preview };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-228#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-243#S3
test("changed frames are written into the target element alone, in one undo step, whatever the render", async () => {
  const added = { x: 1, y: 1, width: 8, height: 8 };
  for (const [name, frames] of [
    ["moved", [MOVED, SECOND]], ["removed", [SECOND]], ["added", [FIRST, SECOND, added]],
  ] as const) {
    const before = wrapped("![A](a.png)", block(stored([FIRST, SECOND])));
    const { s, document, preview } = await sent(before, retarget([...frames], {}, { revision: 0 }));

    assert.deepEqual(results(s), [[true, undefined]], name);
    assert.equal(document.getText(), wrapped("![A](a.png)", block(stored([...frames]))), name);
    assert.equal(s.store.applied.length, 1, name);
    assert.deepEqual(s.store.applied[0]!.options, { ownUndoStep: true }, name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S1
test("a frame left outside a smaller picture is written as it stood", async () => {
  const outside = { x: 900, y: 900, width: 5, height: 5 };
  const { s, document, preview } = await sent(wrapped("![A](a.png)", block(stored([FIRST, outside]))), retarget([MOVED, outside]));

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(), wrapped("![A](a.png)", block(stored([MOVED, outside]))));
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-254#S2
test("a thread on a whole picture takes a target, and the picture's line stays", async () => {
  const cases: Array<[string, Record<string, unknown>, Partial<ImageTarget>]> = [
    ["![A](a.png)", {}, { src: "a.png" }],
    ["```{figure} a.png\nA caption.\n```", {}, { src: "a.png" }],
    ["![icon](icon.svg)", { src: shownAs("icon.svg") }, { src: "icon.svg" }],
    ['<svg viewBox="0 0 10 10"><rect width="4" height="4"/></svg>', { src: undefined, picture: "svg" }, { picture: "svg" }],
  ];
  for (const [content, extra, address] of cases) {
    const { s, document, preview } = await sent(wrapped(content), retarget([FIRST], extra));

    assert.deepEqual(results(s), [[true, undefined]], content);
    const target: ImageTarget = { kind: "image", image: 1, ...address, frames: [FIRST] };
    assert.equal(document.getText(), wrapped(content, block(target)), content);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-254#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-254#S4
test("the page is told which threads without a target wrap one picture alone", async () => {
  for (const [content, expected] of [["![A](a.png)", true], ["Text ![A](a.png)", undefined]] as const) {
    const s = setup();
    s.openDocument(wrapped(content));
    const preview = s.preview({ webview: { resources: resources() } });
    await postNow(s, preview);
    assert.deepEqual(lastThreads(s).map((posted) => posted.wrapsOnePicture), [expected], content);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-254#S3
test("a target that is not found is replaced on a picture between the markers, and is then found", async () => {
  const content = "![B](b.png)";
  const { s, document, preview } = await sent(wrapped(content, block(stored([FIRST, SECOND], "a.png"))),
    retarget([MOVED], { src: shownAs("b.png") }));

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(), wrapped(content, block(stored([MOVED], "b.png"))));
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((posted) => [posted.target.frames, posted.targetNotFound]), [[[MOVED], undefined]]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-230#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-228#S4
test("a change of frames that cannot be written is refused and changes nothing", async () => {
  const source = wrapped("![A](a.png)", block(stored([FIRST])));
  const code = "```py\nanswer = 42\n```";
  const cases: Array<{
    name: string; source?: string; message?: Record<string, unknown>; reason?: string;
    extra?: Record<string, unknown>; arrange?: (s: Setup) => void;
  }> = [
    { name: "unknown thread", message: retarget([MOVED], {}, { threadId: "t_none" }) },
    { name: "another address", message: retarget([MOVED], { src: shownAs("b.png") }) },
    { name: "no picture of that rank", message: retarget([MOVED], { image: 2 }) },
    { name: "svg for an image file", message: retarget([MOVED], { src: undefined, picture: "svg" }) },
    { name: "a found target on another picture", source: wrapped("![A](a.png) ![B](b.png)", block(stored([FIRST]))),
      message: retarget([MOVED], { image: 2, src: shownAs("b.png") }) },
    { name: "no target around text and a picture", source: wrapped("Text ![A](a.png)") },
    { name: "no target around two pictures", source: wrapped("![A](a.png) ![B](b.png)") },
    { name: "a moved frame outside the picture", message: retarget([{ ...FIRST, x: 170 }]) },
    { name: "a new frame outside the picture", message: retarget([FIRST, { ...SECOND, y: 140 }]) },
    { name: "a code thread", source: wrapped(code, serializeThreadBlock("t_1", false, MESSAGES, "\n",
      codeTargetAt("answer = 42", 1, 0, 6))) },
    { name: "orphaned thread", source: source.replace(markerText("t_1", "end"), "") },
    { name: "open edit", extra: { edits: { active: true } }, reason: "Save or cancel the open Markdown edit before changing a thread." },
    { name: "read-only", arrange: (s) => { s.store.applyEdits = async () => true; }, reason: "This file is read-only in VS Code." },
    { name: "comments off", extra: { configuration: { showComments: false } }, reason: "Review comments are turned off (preview.showComments)." },
  ];
  for (const value of cases) {
    const text = value.source ?? source;
    const { s, document, preview } = await sent(text, value.message ?? retarget([MOVED]), value.extra, value.arrange);

    assert.deepEqual(results(s), [[false, value.reason ?? CHANGED]], value.name);
    assert.equal(document.getText(), text, value.name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S4
test("a thread block that is not valid is never rewritten", async () => {
  const source = wrapped("![A](a.png)", block(stored([FIRST])).replace("<comment ", "<comment? "));
  assert.equal((await readThreadSource(source)).threads[0]!.reason, "the thread block is not valid");
  const { s, document, preview } = await sent(source, retarget([MOVED]));

  assert.equal(results(s)[0]![0], false);
  assert.equal(document.getText(), source);
  s.controller.clear(preview);
});
