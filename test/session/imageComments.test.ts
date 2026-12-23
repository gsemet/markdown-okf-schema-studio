/**
 * Review threads on frames of a picture, on the host side (requirements REVIEW-054, REVIEW-226,
 * REVIEW-245, REVIEW-248, REVIEW-249 and REVIEW-251): what a create writes and refuses, and what the
 * page is told about a thread with an image target.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import { markerText } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { COMMENT_PASSAGE_UNSURE_ALERT as UNSURE } from "../../src/core/protocol/commentMessages";
import { isPageToHostMessage } from "../../src/core/protocol/pageToHost";
import type { HostDocument } from "../../src/host-api/documentStore";
import { lastThreads, postNow, results, setup, w, type Setup } from "./commentHarness";

const CHANGED = "The document changed meanwhile. Try again.";
const FRAMES = [{ x: 64, y: 702, width: 260.25, height: 88 }, { x: 0, y: 0, width: 8, height: 8.5 }];

/** The address the page shows for a local image, by the address its source writes. */
const shownAs = (written: string): string => `https://page.test/${encodeURI(written)}`;
const resourcesOf = (...names: string[]): Map<string, string> => new Map(names.map((name) => [shownAs(name), w(name)]));
const NAMES = ["a.png", "b.png", "images/my pic é.png", "l.png", "d.png", "icon.svg"];

/**
 * The create message the page sends for the `image`th picture of its outermost element of the lines
 * `line` to `endLine`.
 */
const create = (
  document: HostDocument,
  image: Record<string, unknown>,
  extra: Record<string, unknown> = {},
) => ({
  selection: { kind: "block", line: image.line, endLine: image.endLine },
  target: { kind: "image", image: 1, width: 1600, height: 900, frames: FRAMES, ...image },
  body: "Align these.",
  revision: document.revision,
  ...extra,
});

const threadsIn = async (document: HostDocument) => (await readThreadSource(document.getText())).threads;

const open = (source: string): { s: Setup; document: HostDocument; preview: any } => {
  const s = setup();
  const document = s.openDocument(source);
  const preview = s.preview({ webview: { resources: resourcesOf(...NAMES) } });
  return { s, document, preview };
};

const element = (attribute: string, image = 1): string => `<target kind="image" image="${image}" ${attribute}>\n`
  + '<frame x="64" y="702" width="260.25" height="88"/>\n<frame x="0" y="0" width="8" height="8.5"/>\n</target>\n';

interface Case {
  name: string;
  source: string;
  /** The lines of the element of the page, and the address it shows; `svg` for an SVG picture. */
  at: [line: number, endLine: number];
  shows: string;
  rank?: number;
  written: string;
  /** What stands between the two markers once written. */
  held: string;
  stored?: number;
}

const CASES: Case[] = [
  { name: "an image in a sentence", source: "Look at ![A](a.png) here.\n", at: [1, 1], shows: "a.png",
    written: 'src="a.png"', held: "![A](a.png)" },
  { name: "an image alone", source: "Text.\n\n![A](a.png)\n\nMore.\n", at: [3, 3], shows: "a.png",
    written: 'src="a.png"', held: "![A](a.png)" },
  { name: "the second image of a paragraph", source: "![A](a.png) and ![B](b.png).\n", at: [1, 1], shows: "b.png", rank: 2,
    written: 'src="b.png"', held: "![B](b.png)" },
  { name: "the second of two images of one address", source: "![A](a.png) and ![B](a.png).\n", at: [1, 1], shows: "a.png",
    rank: 2, written: 'src="a.png"', held: "![B](a.png)" },
  { name: "a reference image", source: "Look at ![A][pic] here.\n\n[pic]: <images/my pic é.png>\n", at: [1, 1],
    shows: "images/my pic é.png", written: 'src="images/my pic é.png"', held: "![A][pic]" },
  { name: "an img tag alone", source: 'Text.\n\n<img src="a.png" alt="A">\n', at: [3, 3], shows: "a.png",
    written: 'src="a.png"', held: '<img src="a.png" alt="A">' },
  { name: "the second image of an HTML block", source: '<p><img src="a.png"> <img src="a.png"></p>\n', at: [1, 1],
    shows: "a.png", rank: 2, written: 'src="a.png"', held: '<p><img src="a.png"> <img src="a.png"></p>', stored: 2 },
  { name: "a linked image", source: "[![A](a.png)](other.md)\n", at: [1, 1], shows: "a.png",
    written: 'src="a.png"', held: "![A](a.png)" },
  { name: "an image of a list item", source: "- one\n- two ![A](a.png)\n", at: [1, 2], shows: "a.png",
    written: 'src="a.png"', held: "![A](a.png)" },
  { name: "an image of a table cell", source: "| a |\n| - |\n| ![A](a.png) |\n", at: [1, 3], shows: "a.png",
    written: 'src="a.png"', held: "![A](a.png)" },
  { name: "an image directive", source: "Text.\n\n```{image} a.png\n:width: 200px\n```\n", at: [3, 5], shows: "a.png",
    written: 'src="a.png"', held: "```{image} a.png\n:width: 200px\n```" },
  { name: "a figure directive", source: ":::{figure} a.png\n:name: f\n\nCaption.\n:::\n", at: [1, 5], shows: "a.png",
    written: 'src="a.png"', held: ":::{figure} a.png\n:name: f\n\nCaption.\n:::" },
  { name: "an svg file", source: "![icon](icon.svg)\n", at: [1, 1], shows: "icon.svg",
    written: 'src="icon.svg"', held: "![icon](icon.svg)" },
  { name: "an svg fence", source: '```svg\n<svg viewBox="0 0 10 10"><rect width="4" height="4"/></svg>\n```\n', at: [1, 3],
    shows: "svg", written: 'picture="svg"',
    held: '```svg\n<svg viewBox="0 0 10 10"><rect width="4" height="4"/></svg>\n```' },
  { name: "a raw svg block", source: 'Text.\n\n<svg viewBox="0 0 10 10">\n<rect width="4" height="4"/>\n</svg>\n', at: [3, 5],
    shows: "svg", written: 'picture="svg"', held: '<svg viewBox="0 0 10 10">\n<rect width="4" height="4"/>\n</svg>' },
  // No mapped block of the page: the page sends the lines of the picture's own block.
  { name: "an image alone in <details>", source: "<details>\n<summary>S</summary>\n\n![A](a.png)\n\n</details>\n", at: [4, 4],
    shows: "a.png", written: 'src="a.png"', held: "![A](a.png)" },
  { name: "an image alone in a <details> of one block", source: "<details>\n<summary>S</summary>\n![A](a.png)\n</details>\n",
    at: [1, 4], shows: "a.png", written: 'src="a.png"', held: "<details>\n<summary>S</summary>\n![A](a.png)\n</details>" },
  { name: "an image alone in a +++ section", source: "Text.\n\n+++\n\n![A](a.png)\n\nMore.\n", at: [5, 5],
    shows: "a.png", written: 'src="a.png"', held: "![A](a.png)" },
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-065#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S1
test("a comment on frames writes markers around the picture and the target, in one undo step", async () => {
  for (const value of CASES) {
    const { s, document, preview } = open(value.source);
    const image = {
      line: value.at[0], endLine: value.at[1], image: value.rank ?? 1,
      ...(value.shows === "svg" ? { picture: "svg" } : { src: shownAs(value.shows) }),
    };
    await s.send("previewCommentCreate", create(document, image), preview);

    assert.deepEqual(results(s), [[true, undefined]], value.name);
    const [thread] = await threadsIn(document);
    assert.deepEqual([thread!.reason, thread!.pictureFound], [undefined, true], value.name);
    const written = document.getText();
    const start = markerText(thread!.id, "start");
    const end = markerText(thread!.id, "end");
    const held = written.slice(written.indexOf(start) + start.length, written.indexOf(end)).replace(/^\n+|\n+$/gu, "");
    assert.equal(held, value.held, `${value.name}:\n${written}`);
    assert.ok(written.includes(element(value.written, value.stored)), `${value.name}:\n${written}`);
    assert.equal(s.store.applied.length, 1, value.name);

    await postNow(s, preview);
    assert.deepEqual(lastThreads(s).map((posted) => [posted.target.kind, posted.target.frames, posted.targetNotFound, posted.retarget]), [
      ["image", FRAMES, undefined, undefined],
    ], value.name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-065#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S3
test("reply, resolve and reopen keep the target element; delete removes it with the thread", async () => {
  const source = "Look at ![A](a.png) here.\n";
  const { s, document, preview } = open(source);
  await s.send("previewCommentCreate", create(document, { line: 1, endLine: 1, src: shownAs("a.png") }), preview);
  const [thread] = await threadsIn(document);

  await s.send("previewCommentReply", { threadId: thread!.id, body: "done" }, preview);
  await s.send("previewCommentResolve", { threadId: thread!.id, resolved: true }, preview);
  await s.send("previewCommentResolve", { threadId: thread!.id, resolved: false }, preview);
  assert.ok(document.getText().includes(element('src="a.png"')), document.getText());
  // The passage of a picture target is never set again.
  const kept = document.getText();
  await s.send("previewCommentRetarget", { threadId: thread!.id, target: codeTargetAt("a = 1", 1, 0, 1), revision: 2 }, preview);
  assert.deepEqual([results(s).at(-1), document.getText()], [[false, CHANGED], kept]);
  await s.send("previewCommentDelete", { threadId: thread!.id }, preview);
  assert.equal(document.getText().replace(/\n+$/u, "\n"), source);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S2
test("the address of a themed picture is accepted for each of its colour schemes", async () => {
  const source = '<picture>\n<source srcset="d.png" media="(prefers-color-scheme: dark)">\n<img src="l.png">\n</picture>\n';
  for (const shows of ["d.png", "l.png"]) {
    const { s, document, preview } = open(source);
    await s.send("previewCommentCreate", create(document, { line: 1, endLine: 4, src: shownAs(shows) }), preview);
    assert.deepEqual(results(s), [[true, undefined]], shows);
    assert.ok(document.getText().includes(element('src="l.png"')), document.getText());
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S5
test("a frame comment that cannot be written, or names no such picture, changes nothing", async () => {
  const source = "![A](a.png)\n\n![A](a.png)\n";
  const image = { line: 1, endLine: 1, src: shownAs("a.png") };
  const cases: Array<{ reason: string; extra?: Record<string, unknown>; image?: Record<string, unknown>; message?: Record<string, unknown> }> = [
    { reason: UNSURE, image: { src: shownAs("b.png") } },
    { reason: UNSURE, image: { src: "https://elsewhere.test/a.png" } },
    { reason: UNSURE, image: { image: 2 } },
    { reason: UNSURE, image: { line: 2, endLine: 2 } },
    { reason: UNSURE, image: { src: undefined, picture: "svg" } },
    // An older render, and two pictures of one address: the one meant cannot be told.
    { reason: UNSURE, message: { revision: 0 } },
    { reason: "Save or cancel the open Markdown edit before changing a thread.", extra: { edits: { active: true } } },
    { reason: "Review comments are turned off (preview.showComments).", extra: { configuration: { showComments: false } } },
  ];
  for (const value of cases) {
    const s = setup();
    const document = s.openDocument(source);
    const preview = s.preview({ webview: { resources: resourcesOf(...NAMES) }, ...value.extra });
    await s.send("previewCommentCreate", create(document, { ...image, ...value.image }, value.message), preview);
    assert.deepEqual(results(s), [[false, value.reason]], JSON.stringify([value.image, value.message]));
    assert.equal(document.getText(), source, value.reason);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S1
test("a create keeps the rest of a CRLF document byte for byte", async () => {
  const source = "# T\r\n\r\nLook at ![A](a.png) here.  \r\n\r\nMore\ttext.\r\n";
  const { s, document, preview } = open(source);
  await s.send("previewCommentCreate", create(document, { line: 3, endLine: 3, src: shownAs("a.png") }), preview);
  const written = document.getText();
  assert.equal(written.replace(/\r\n/gu, "").includes("\n"), false, "one line ending");
  const rest = written
    .replace(/<!-- COMMENT:t_\w+:(?:start|end) -->/gu, "")
    .replace(/(?:\r\n)*<!-- COMMENT:t_\w+:thread[\s\S]*?\r\n-->(?:\r\n)?/u, "\r\n");
  assert.equal(rest, source);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S3
test("a read-only file takes no frame comment", async () => {
  const { s, document, preview } = open("![A](a.png)\n");
  s.store.applyEdits = async () => true;
  await s.send("previewCommentCreate", create(document, { line: 1, endLine: 1, src: shownAs("a.png") }), preview);
  assert.deepEqual(results(s), [[false, "This file is read-only in VS Code."]]);
  assert.equal(document.getText(), "![A](a.png)\n");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S3
test("an older render is trusted for an address the document shows once", async () => {
  const { s, document, preview } = open("![A](a.png)\n");
  await s.send("previewCommentCreate",
    create(document, { line: 1, endLine: 1, src: shownAs("a.png") }, { revision: 0 }), preview);
  assert.deepEqual(results(s), [[true, undefined]]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-068#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-071#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S6
test("the page is told that the framed picture is no longer between the markers", async () => {
  const { s, document, preview } = open("Look at ![A](a.png) here.\n");
  await s.send("previewCommentCreate", create(document, { line: 1, endLine: 1, src: shownAs("a.png") }), preview);
  const renamed = s.openDocument(document.getText().replace("![A](a.png)", "![A](b.png)"));
  assert.equal((await threadsIn(renamed))[0]!.pictureFound, false);
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((posted) => [posted.target.src, posted.targetNotFound, posted.orphaned]), [
    ["a.png", true, false],
  ]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S10
test("a create message with a malformed image target is not a page message", () => {
  const target = { kind: "image", image: 1, line: 1, endLine: 1, src: "a.png", width: 1600, height: 900, frames: FRAMES };
  const message = (change: Record<string, unknown>) => ({
    type: "previewCommentCreate", selection: { kind: "block", line: 1, endLine: 1 }, body: "x",
    target: { ...target, ...change }, documentId: "doc", revision: 1, requestId: 1,
  });
  assert.equal(isPageToHostMessage(message({})), true);
  const frame = (change: Record<string, number>) => ({ frames: [{ x: 1, y: 1, width: 10, height: 10, ...change }] });
  const malformed: Array<Record<string, unknown>> = [
    { image: 0 }, { image: 1.5 }, { src: "" }, { src: undefined }, { picture: "svg" }, { width: 0 }, { height: 0 },
    { frames: [] }, { frames: Array.from({ length: 21 }, () => FRAMES[0]) }, { line: 0 }, { endLine: 0 },
    frame({ width: 10.125 }), frame({ x: -1 }), frame({ width: 0 }), frame({ x: 1595 }), frame({ y: 895 }),
  ];
  for (const change of malformed) assert.equal(isPageToHostMessage(message(change)), false, JSON.stringify(change));
});
