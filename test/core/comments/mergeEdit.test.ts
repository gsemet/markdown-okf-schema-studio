import * as assert from "node:assert/strict";
import { test } from "node:test";

import { serializeThreadBlock, type ThreadComment } from "../../../src/core/comments/inFileFormat";
import { planNewThread } from "../../../src/core/comments/inFilePlacement";
import { mergeEdit } from "../../../src/core/comments/mergeEdit";
import { applyTextEdits } from "../../../src/core/edits/textEdit";

const message = (id: string): ThreadComment => ({ id, author: "Ada", createdAt: "2026-12-23T10:00:00.000Z", body: "why?" });
const doc = (...lines: string[]): string => `${lines.join("\n")}\n`;
const block = (...ids: string[]): string[] => serializeThreadBlock("t_9", false, ids.map(message), "\n").split("\n");

/** `text` with a new comment on `word`, as the host writes it. */
async function commented(text: string, word: string): Promise<string> {
  const start = text.indexOf(word);
  const placed = await planNewThread(text, { kind: "offsets", start, end: start + word.length },
    { id: "t_1", resolved: false, comments: [message("c_5")] });
  assert.ok("edits" in placed);
  return applyTextEdits(text, placed.edits);
}

const BASE = doc("# Title", "", "First paragraph.", "", "Second paragraph.", "", "- [ ] ship it", "", "Other words.", "",
  "<!-- COMMENT:t_9:start -->Old<!-- COMMENT:t_9:end --> remark.", "", ...block("c_1"));
const REPLIED = BASE.replace(block("c_1").join("\n"), block("c_1", "c_2").join("\n"));

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
test("a comment, a ticked task and a block edit are applied over a change made elsewhere", async () => {
  const edits = [
    await commented(BASE, "First"),
    await commented(BASE, "Other"),
    BASE.replace("- [ ]", "- [x]"),
    BASE.replace("Second paragraph.", "Second paragraph, longer.\nWith a new line."),
  ];
  for (const edited of edits) {
    assert.equal(mergeEdit(BASE, edited, REPLIED), edited.replace(block("c_1").join("\n"), block("c_1", "c_2").join("\n")));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
test("two different neighbouring lines are two places", () => {
  const base = doc("alpha", "beta", "gamma", "delta");
  assert.equal(mergeEdit(base, base.replace("beta", "BETA"), base.replace("gamma", "GAMMA")), doc("alpha", "BETA", "GAMMA", "delta"));
  assert.equal(mergeEdit(base, base.replace("beta", "BETA").replace("gamma", "G"), base.replace("delta", "D")), doc("alpha", "BETA", "G", "D"));
  // Lines added right after a line, and the next line changed on the other side.
  assert.equal(mergeEdit(base, base.replace("beta\n", "beta\nadded\n"), base.replace("gamma", "GAMMA")),
    doc("alpha", "beta", "added", "GAMMA", "delta"));
  const spaced = doc("First.", "", "Second.", "", "Third.");
  assert.equal(mergeEdit(spaced, spaced.replace("First.\n", "First.\n\nAdded.\n"), spaced.replace("Second.", "2.\nmore")),
    doc("First.", "", "Added.", "", "2.", "more", "", "Third."));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("the same line, or lines added at the same point, are the same place", async () => {
  const base = doc("alpha", "beta", "gamma");
  assert.equal(mergeEdit(base, base.replace("beta", "mine"), base.replace("beta", "theirs")), undefined);
  assert.equal(mergeEdit(base, base.replace("beta", "same"), base.replace("beta", "same")), undefined);
  assert.equal(mergeEdit(base, base.replace("beta\n", "beta\nmine\n"), base.replace("beta\n", "beta\ntheirs\n")), undefined);
  assert.equal(mergeEdit(base, `${base}mine\n`, `${base}theirs\n`), undefined);
  const spaced = doc("First.", "", "Second.");
  assert.equal(mergeEdit(spaced, spaced.replace("First.\n", "First.\n\nMine.\n"), spaced.replace("Second.", "Theirs.\n\nSecond.")), undefined);
  // Both replied to the same thread: the canvas handles it apart.
  assert.equal(mergeEdit(BASE, BASE.replace(block("c_1").join("\n"), block("c_1", "c_3").join("\n")), REPLIED), undefined);
  assert.equal(mergeEdit(BASE, await commented(BASE, "First"), BASE.replace("First paragraph.", "First text.")), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("two additions at one point are the same place, however a repeated line lets them be read", async () => {
  const base = doc("Title", "", "- a", "- x", "- end");
  const mine = base.replace("- x\n", "- x\n- mine\n- x\n");
  const theirs = base.replace("- x\n", "- x\n- theirs\n- x\n");
  assert.equal(mergeEdit(base, mine, theirs), undefined);
  // The change of another line must not move the point the addition is read at.
  assert.equal(mergeEdit(base, mine.replace("Title", "Title changed"), theirs), undefined);
  assert.equal(mergeEdit(base, mine, theirs.replace("Title", "Title changed")), undefined);
  // Added apart, with no repeated line between the two points, both are kept.
  assert.equal(mergeEdit(base, base.replace("- a\n", "- a\n- mine\n"), base.replace("- x\n", "- x\n- theirs\n")),
    doc("Title", "", "- a", "- mine", "- x", "- theirs", "- end"));
  // Both replied to the last thread: still the path of the canvas, not a plain merge.
  const replied = (id: string): string => BASE.replace(block("c_1").join("\n"), block("c_1", id).join("\n"));
  assert.equal(mergeEdit(BASE, replied("c_3").replace("# Title", "# Heading"), replied("c_2")), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("identical lines are placed only where the run around them is certain", () => {
  const rows = ["- [ ] do", "- [ ] do", "- [ ] do"];
  const base = doc("Start.", "", ...rows, "", "End.");
  const ticked = doc("Start.", "", rows[0]!, "- [x] do", rows[2]!, "", "End.");
  assert.equal(mergeEdit(base, ticked, base.replace("Start.", "Begin.\n\nStart.")), ticked.replace("Start.", "Begin.\n\nStart."));
  assert.equal(mergeEdit(base, ticked, base.replace("- [ ] do\n", "- [ ] do\n- [ ] do\n")), undefined);
  assert.equal(mergeEdit(base, ticked, base.replace("- [ ] do\n", "")), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
test("a removed line is removed, and a moved section keeps its edit", () => {
  const base = doc("# One", "", "a line", "", "## Two", "", "b line", "c line");
  assert.equal(mergeEdit(base, base.replace("c line\n", ""), base.replace("a line", "A line")),
    doc("# One", "", "A line", "", "## Two", "", "b line"));
  const moved = doc("## Two", "", "b line", "c line", "", "# One", "", "a line");
  assert.equal(mergeEdit(base, base.replace("b line", "B line"), moved), moved.replace("b line", "B line"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
test("line endings alone are no change, and the file keeps its own", () => {
  const base = doc("alpha", "beta", "gamma");
  const crlf = base.replace(/\n/gu, "\r\n");
  assert.equal(mergeEdit(base, base.replace("beta", "BETA\nmore"), crlf), "alpha\r\nBETA\r\nmore\r\ngamma\r\n");
  assert.equal(mergeEdit(base, base.replace(/\n/gu, "\r\n"), base.replace("gamma", "G")), base.replace("gamma", "G"));
  assert.equal(mergeEdit("a\nb", "a\nb\nc", "A\nb"), "A\nb\nc");
  assert.equal(mergeEdit("a\nb", "a\nB", "A\nb"), "A\nB");
  assert.equal(mergeEdit(base, base.replace("beta", "BETA"), base), base.replace("beta", "BETA"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
test("a comment on a removed passage is not written into another paragraph that gained its words", async () => {
  const base = doc("# Title", "", "The cat sat.", "", "A dog ran.", "", "End.");
  assert.equal(mergeEdit(base, await commented(base, "cat"), doc("# Title", "", "A dog ran after the cat.", "", "End.")), undefined);
});
