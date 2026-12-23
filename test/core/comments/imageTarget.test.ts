/**
 * The picture target of a thread block in core (requirements REVIEW-245, REVIEW-246, REVIEW-248 and
 * REVIEW-249): the written form, what makes it invalid, what finds the picture again, and that a
 * thread on a picture leaves the rendered document as it was.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { ImageTarget } from "../../../src/core/comments/imageTarget";
import { markerText, serializeThreadBlock, type ThreadComment } from "../../../src/core/comments/inFileFormat";
import { planJsonMove } from "../../../src/core/comments/inFileMove";
import { planMarkerRepair } from "../../../src/core/comments/inFileRepair";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { planDelete, planReply, planResolve, type DocumentThread } from "../../../src/core/comments/inFileThreads";
import type { CommentThread } from "../../../src/core/comments/commentModel";
import { applyTextEdits, type TextEdit } from "../../../src/core/edits/textEdit";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { copyRaw, renderPage } from "../mapping/rawCopyFrames";

const DATE = "2026-12-11T10:00:00.000Z";
const START = markerText("t_1", "start");
const END = markerText("t_1", "end");
const message = (id: string, body = "why?"): ThreadComment => ({ id, author: "Ada", createdAt: DATE, body });
const FRAME = { x: 64, y: 702, width: 260.25, height: 88.5 };
const target = (src = "a.png", image = 1, frames = [FRAME]): ImageTarget => ({ kind: "image", image, src, frames });
const threadBlock = (aim?: ImageTarget, eol = "\n"): string =>
  serializeThreadBlock("t_1", false, [message("c_1")], eol, aim);
const around = (inner: string, block: string): string => `${START}\n\n${inner}\n\n${END}\n\n${block}\n`;

async function only(source: string): Promise<DocumentThread> {
  const { threads } = await readThreadSource(source);
  assert.equal(threads.length, 1, source);
  return threads[0]!;
}

const found = async (inner: string, aim: ImageTarget): Promise<boolean | undefined> =>
  (await only(around(inner, threadBlock(aim)))).pictureFound;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-065#S1
test("a written picture target reads back, whatever its address holds", async () => {
  const src = 'img/a & "b" <c> --> é d.png?x=1&amp;y';
  const twenty = Array.from({ length: 20 }, (_, index) => ({ x: index, y: index * 2.5, width: 8.25, height: 0.01 }));
  for (const eol of ["\n", "\r\n"]) {
    for (const frames of [[FRAME], twenty]) {
      const aim = target(src, 3, frames);
      const written = threadBlock(aim, eol);
      assert.equal(written.indexOf("-->"), written.length - 3, "nothing closes the HTML comment early");
      const opening = written.split(eol).find((line) => line.startsWith("<target "))!;
      assert.equal(opening.match(/"/gu)!.length, 6, "no bare quote in an attribute value");
      const thread = await only(around("![A](a.png)", written).split("\n").join(eol).replace(/\r\r/gu, "\r"));
      assert.equal(thread.reason, undefined);
      assert.deepEqual(thread.target, aim);
      assert.equal(thread.comments[0]!.body, "why?");
    }
  }
  const svg: ImageTarget = { kind: "image", image: 1, picture: "svg", frames: [FRAME] };
  assert.deepEqual((await only(around("![A](a.png)", threadBlock(svg)))).target, svg);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-065#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S5
test("a thread block whose picture target cannot be read for certain is not valid", async () => {
  const frame = '<frame x="1" y="2" width="3" height="4"/>';
  const good = `<target kind="image" image="1" src="a.png">\n${frame}\n</target>`;
  const comment = '<comment id="c_1" name="Ada" date="2026-12-11T10:00:00Z">\nm\n</comment>';
  const thread = (inner: string) => only(around("![A](a.png)", `<!-- COMMENT:t_1:thread\n${inner}\n-->`));
  assert.equal((await thread(`${good}\n${comment}`)).reason, undefined);
  const framed = (written: string) => good.replace(frame, written);
  const cases: Record<string, string> = {
    "unknown attribute": good.replace('src="a.png"', 'src="a.png" alt="x"'),
    "repeated attribute": good.replace('image="1"', 'image="1" image="1"'),
    "no rank": good.replace(' image="1"', ""),
    "rank 0": good.replace('image="1"', 'image="0"'),
    "rank that is no number": good.replace('image="1"', 'image="one"'),
    "no address": good.replace(' src="a.png"', ""),
    "empty address": good.replace('src="a.png"', 'src=""'),
    "address and svg": good.replace('src="a.png"', 'src="a.png" picture="svg"'),
    "unknown picture": good.replace('src="a.png"', 'picture="png"'),
    "no frame": framed(""),
    "21 frames": framed(Array(21).fill(frame).join("\n")),
    "unknown frame attribute": framed(frame.replace("/>", ' note="x"/>')),
    "missing frame attribute": framed(frame.replace(' height="4"', "")),
    "no number": framed(frame.replace('x="1"', 'x="a"')),
    "three decimals": framed(frame.replace('x="1"', 'x="1.125"')),
    "negative x": framed(frame.replace('x="1"', 'x="-1"')),
    "negative y": framed(frame.replace('y="2"', 'y="-2"')),
    "width 0": framed(frame.replace('width="3"', 'width="0"')),
    "negative height": framed(frame.replace('height="4"', 'height="-4"')),
    "text between frames": framed(`${frame}\nsee here\n${frame}`),
    "no closing line": good.replace("\n</target>", ""),
    "second target": `${good}\n${good}`,
    "target after a message": `${comment}\n${good}`,
  };
  for (const [name, inner] of Object.entries(cases)) {
    const read = await thread(name === "target after a message" ? inner : `${inner}\n${comment}`);
    assert.equal(read.reason, "the thread block is not valid", name);
    assert.equal(read.pictureFound, undefined, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-065#S3
test("reply, resolve, delete, the marker repair and a move keep the target element byte for byte", async () => {
  const aim = target("images/my pic é.png", 1, [FRAME, { x: 0, y: 0.5, width: 8, height: 9.75 }]);
  const element = threadBlock(aim).split("\n").slice(1, 5).join("\n");
  const source = around("![A](<images/my pic é.png>)", threadBlock(aim));
  const thread = await only(source);
  const answered = applyTextEdits(source, planReply(source, thread, message("c_2")) as TextEdit[]);
  const resolved = applyTextEdits(answered, planResolve(answered, await only(answered), true));
  assert.ok(resolved.includes(element));
  assert.deepEqual((await only(resolved)).target, aim);
  assert.ok(!applyTextEdits(source, planDelete(source, thread)).includes("<target"));
  // A misplaced start marker moves; the thread block, target included, does not change.
  const misplaced = `Text.${START}\n\n## ![A](<images/my pic é.png>) title${END}\n\n${threadBlock(aim)}\n`;
  const repaired = applyTextEdits(misplaced, await planMarkerRepair(misplaced));
  assert.notEqual(repaired, misplaced);
  assert.ok(repaired.includes(element));
  assert.equal((await only(repaired)).pictureFound, true);
  // A thread of the sidecar file moved into the document leaves the picture thread as written.
  const json: CommentThread = {
    id: "t_2",
    anchor: { line: 99, endLine: 99, quote: "gone", prefix: "", suffix: "" },
    resolved: false,
    comments: [message("c_9")],
  } as CommentThread;
  const moved = await planJsonMove(source, json);
  assert.ok("edits" in moved);
  assert.ok(applyTextEdits(source, moved.edits).includes(element));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-068#S1
test("the picture is found by its rank and its address between the markers", async () => {
  assert.equal(await found("![A](a.png)", target()), true);
  assert.equal(await found("![A](a%20b.png)", target("a b.png")), true, "one address, two forms");
  assert.equal(await found("![A](a.png) and ![B](b.png)", target("b.png", 2)), true);
  assert.equal(await found('<img src="a.png">', target()), true);
  const svg: ImageTarget = { kind: "image", image: 2, picture: "svg", frames: [FRAME] };
  assert.equal(await found('![A](a.png)\n\n```svg\n<svg viewBox="0 0 9 9"><rect width="9" height="9"/></svg>\n```', svg), true);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-068#S2
test("the picture is not found once it is removed, replaced or points elsewhere", async () => {
  assert.equal(await found("Nothing is left.", target()), false, "removed");
  assert.equal(await found("A diagram of the same.", target()), false, "replaced by text");
  assert.equal(await found("![A](b.png)", target()), false, "another address");
  assert.equal(await found("![B](b.png) and ![A](a.png)", target()), false, "another picture has the rank");
  const svg: ImageTarget = { kind: "image", image: 1, picture: "svg", frames: [FRAME] };
  assert.equal(await found("![A](a.png)", svg), false, "no SVG picture at that rank");
  // The same address outside the markers is never used.
  const outside = `![A](a.png)\n\n${around("![B](b.png)", threadBlock(target()))}\n![A](a.png)\n`;
  assert.equal((await only(outside)).pictureFound, false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-066#S1
test("a diagram file and an svg inside a sentence take no rank", async () => {
  const svg = '<svg viewBox="0 0 9 9"><rect width="9" height="9"/></svg>';
  assert.equal(await found("![D](d.drawio) ![A](a.png)", target()), true, "the diagram is not counted");
  assert.equal(await found(`Icon ${svg} then ![A](a.png).`, target()), true, "the inline svg is not counted");
  assert.equal(await found(`${svg}\n\n![A](a.png)`, target("a.png", 2)), true, "a raw svg block is counted");
});

/** The rendered HTML without the marker elements and the line attributes. */
const shownHtml = async (source: string): Promise<string> => (await renderMyst(source)).html
  .replace(/<div hidden data-okf-comment-(?:start|end)="t_1"><\/div>/gu, "")
  .replace(/<span hidden(?:="")? data-okf-comment-(?:start|end)="t_1"><\/span>/gu, "")
  .replace(/ data-(?:end-|okf-marker-)?line="\d+"/gu, "")
  .trim();

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S9
test("a thread on a picture leaves the rendered document as it was", async () => {
  const svg = '<svg viewBox="0 0 9 9"><rect width="9" height="9"/></svg>';
  const forms: Record<string, string> = {
    image: "![A](a.png)",
    reference: "![A][pic]\n\n[pic]: a.png",
    img: '<img src="a.png" alt="A">',
    "image directive": "```{image} a.png\n:alt: A\n```",
    "figure directive": "```{figure} a.png\n:alt: A\n\nA caption.\n```",
    "svg fence": `\`\`\`svg\n${svg}\n\`\`\``,
    "raw svg block": svg,
    "linked image": "[![A](a.png)](other.md)",
    list: "- one\n- ![A](a.png)",
  };
  for (const [name, inner] of Object.entries(forms)) {
    const plain = (await shownHtml(`${inner}\n`)).replace(/\n+/gu, "\n");
    const threaded = (await shownHtml(around(inner, threadBlock(target())))).replace(/\n+/gu, "\n");
    assert.equal(threaded, plain, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S5
test("copy as Markdown gives the same text around a picture with frames", async () => {
  const documents: Record<string, [plain: string, threaded: string]> = {
    inline: ["Look at ![A](a.png) here.\n\nAfter.\n",
      `Look at ${START}![A](a.png)${END} here.\n\nAfter.\n\n${threadBlock(target())}\n`],
    block: ["Look here.\n\n![A](a.png)\n\nAfter.\n", `Look here.\n\n${around("![A](a.png)", threadBlock(target()))}\nAfter.\n`],
  };
  for (const [name, [plain, threaded]] of Object.entries(documents)) {
    const copied = async (source: string): Promise<string> =>
      copyRaw(await renderPage(source), { text: "Look" }, { text: "After.", offset: "end" })!
        .replace(/<!-- COMMENT:t_1:(?:start|end) -->/gu, "")
        .replace(/<!-- COMMENT:t_1:thread[\s\S]*?-->/gu, "")
        .replace(/\n{2,}/gu, "\n\n")
        .trimEnd();
    assert.equal(await copied(threaded), await copied(plain), name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S3
test("the pictures that stand before a marker inside one HTML block are counted", async () => {
  const source = `<img src="z.png">\n${START}\n<img src="a.png">\n${END}\n\n${threadBlock(target())}\n`;
  const thread = await only(source);
  assert.deepEqual([thread.picturesBefore, thread.pictureFound], [1, true]);
});
