/**
 * The one change that gives a thread block a new picture target (requirement REVIEW-255): only the
 * `<target>` element changes, an untouched frame keeps its text, and which threads without a target
 * take frames (REVIEW-254).
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { ImageFrame, ImageTarget } from "../../../src/core/comments/imageTarget";
import { planImageTarget } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { applyTextEdits } from "../../../src/core/edits/textEdit";

const COMMENT = '<comment id="c_one" name="Ada" date="2026-12-11T10:00:00Z">\nwhy &lt;target&gt; here?\n</comment>\n';
const OPENING = '<target kind="image" image="1" src="a.png">';
const KEPT = '  <frame y="2" x="10.50" width="30.00" height="40"/>';
const OTHER = '<frame x="100" y="100" width="20" height="20"/>';
const element = (...lines: string[]): string => [OPENING, ...lines, "</target>", ""].join("\n");

const source = (target: string, inner = "![A](a.png)", header = ""): string =>
  `# Title\n\n<!-- COMMENT:t_one:start -->\n\n${inner}\n\n<!-- COMMENT:t_one:end -->\n<!-- COMMENT:t_one:thread${header}\n`
  + target + COMMENT + "-->\n\nAfter.\n";

const KEPT_VALUES: ImageFrame = { x: 10.5, y: 2, width: 30, height: 40 };
const picture = (frames: ImageFrame[], image = 1, src = "a.png"): ImageTarget => ({ kind: "image", image, src, frames });

const rewritten = async (text: string, aim: ImageTarget): Promise<string> => {
  const [thread] = (await readThreadSource(text)).threads;
  assert.equal(thread!.reason, undefined);
  const stored = thread!.target?.kind === "image" ? thread!.target : undefined;
  return applyTextEdits(text, planImageTarget(text, thread!.block, stored, aim));
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S1
test("only the target element changes, and an untouched frame keeps its text, whatever the line endings", async () => {
  const before = element(KEPT, OTHER);
  const moved = { x: 101.25, y: 100, width: 20, height: 20 };
  for (const eol of ["\n", "\r\n", "\r"]) {
    const lines = (text: string): string => text.replace(/\n/gu, eol);
    for (const header of ["", " resolved"]) {
      const written = await rewritten(lines(source(before, undefined, header)), picture([KEPT_VALUES, moved]));
      assert.equal(written, lines(source(element(KEPT, '<frame x="101.25" y="100" width="20" height="20"/>'), undefined, header)),
        JSON.stringify([eol, header]));
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S1
test("a removed frame goes, an added one comes last, and a frame outside the picture is written as it stood", async () => {
  const outside = '<frame x="900.0" y="900" width="5" height="5"/>';
  const before = element(KEPT, OTHER, outside);
  const added = { x: 1, y: 1, width: 8, height: 8 };
  const written = await rewritten(source(before), picture([KEPT_VALUES, { x: 900, y: 900, width: 5, height: 5 }, added]));
  assert.equal(written, source(element(KEPT, outside, '<frame x="1" y="1" width="8" height="8"/>')));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S3
test("a target replaced on another picture takes its rank and address", async () => {
  const written = await rewritten(source(element(OTHER), "![B](b.png)\n\n![C](c.png)"),
    picture([{ x: 4, y: 5, width: 6, height: 7 }], 2, "c.png"));
  assert.equal(written, source('<target kind="image" image="2" src="c.png">\n<frame x="4" y="5" width="6" height="7"/>\n</target>\n',
    "![B](b.png)\n\n![C](c.png)"));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S1
test("an inline SVG picture keeps picture=\"svg\"", async () => {
  const svg = '```{raw} html\n<svg width="10" height="10"><rect width="5" height="5"/></svg>\n```';
  const before = '<target kind="image" image="1" picture="svg">\n<frame x="1" y="1" width="2" height="2"/>\n</target>\n';
  const written = await rewritten(source(before, svg),
    { kind: "image", image: 1, picture: "svg", frames: [{ x: 3, y: 1, width: 2, height: 2 }] });
  assert.equal(written, source(before.replace('x="1"', 'x="3"'), svg));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S2
test("a thread block with no target takes one before its first message, the picture's line unchanged", async () => {
  for (const eol of ["\n", "\r\n"]) {
    const lines = (text: string): string => text.replace(/\n/gu, eol);
    const written = await rewritten(lines(source("")), picture([KEPT_VALUES]));
    assert.equal(written, lines(source(element('<frame x="10.5" y="2" width="30" height="40"/>'))), JSON.stringify(eol));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-254#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-254#S4
test("markers wrap one picture and nothing else, or the thread takes no frame without a target", async () => {
  const lone = async (inner: string): Promise<string | undefined> => {
    const [thread] = (await readThreadSource(source("", inner))).threads;
    const found = thread!.lonePicture;
    return found && (found.svg ? "svg" : found.url);
  };
  const alone: Record<string, string> = {
    "![A](a.png)": "a.png",
    "[![A](a.png)](https://example.test/)": "a.png",
    "```{figure} a.png\nA caption.\n```": "a.png",
    "```{image} a.png\n```": "a.png",
    '<p align="center">\n<img src="a.png">\n</p>': "a.png",
    '<svg width="10" height="10"><rect width="5" height="5"/></svg>': "svg",
  };
  for (const [inner, expected] of Object.entries(alone)) assert.equal(await lone(inner), expected, inner);
  for (const inner of [
    "Text ![A](a.png)",
    "![A](a.png) ![B](b.png)",
    "![A](a.png)\n\nText.",
    "![A](a.png)\n\n![B](b.png)",
    '<p>Text <img src="a.png"></p>',
    "Text only.",
  ]) {
    assert.equal(await lone(inner), undefined, inner);
  }
});
