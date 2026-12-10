/**
 * The one change that gives a thread block a new code target (requirement REVIEW-244): only the
 * `<target>` element changes, whatever the line endings and the content around it.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt } from "../../../src/core/comments/codeTarget";
import { planRetarget } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { applyTextEdits } from "../../../src/core/edits/textEdit";

const CODE = "first = 1\nanswer = 42";
const OLD = '<target kind="code" block="1" start="1:1" end="1:5">\nfirst\n</target>\n';
const NEW = '<target kind="code" block="1" start="2:1" end="2:6">\nanswer\n</target>\n';
const AIM = codeTargetAt(CODE, 1, 10, 16);
const COMMENT = '<comment id="c_one" name="Ada" date="2026-12-10T10:00:00Z">\nwhy &lt;target&gt; here?\n</comment>\n';

const source = (target: string, header = "") => "# Title\n\n<!-- COMMENT:t_one:start -->\n```py\n" + CODE
  + `\n\`\`\`\n<!-- COMMENT:t_one:end -->\n<!-- COMMENT:t_one:thread${header}\n` + target + COMMENT + "-->\n\nAfter.\n";

const retargeted = async (text: string): Promise<string> => {
  const [thread] = (await readThreadSource(text)).threads;
  assert.equal(thread!.reason, undefined);
  return applyTextEdits(text, planRetarget(text, thread!.block, AIM));
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-244#S1
test("a new target replaces the target element and nothing else, with LF, CRLF and CR lines", async () => {
  for (const eol of ["\n", "\r\n", "\r"]) {
    const lines = (text: string): string => text.replace(/\n/gu, eol);
    for (const header of ["", " resolved"]) {
      assert.equal(await retargeted(lines(source(OLD, header))), lines(source(NEW, header)), JSON.stringify([eol, header]));
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-244#S2
test("a thread block with no target takes one after its header line, before the first message", async () => {
  for (const eol of ["\n", "\r\n"]) {
    const lines = (text: string): string => text.replace(/\n/gu, eol);
    assert.equal(await retargeted(lines(source(""))), lines(source(NEW)), JSON.stringify(eol));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-244#S1
test("empty lines between the header and the target stay", async () => {
  assert.equal(await retargeted(source(`\n${OLD}`)), source(`\n${NEW}`));
});
