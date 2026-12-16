import * as assert from "node:assert/strict";
import { test } from "node:test";

import { shiftDiagnosticLines, writtenLines } from "../../../src/core/comments/threadChangeDiagnostics";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
test("CR 617: the lines an action writes are those it replaces, deletes or inserts into, not those it adds beside", () => {
  const text = "one\ntwo\nthree\nfour\n";
  // Whole lines inserted before line 3, after line 2's end, or at the end of the text: no line is written.
  assert.deepEqual(writtenLines(text, [{ start: 8, end: 8, text: "added\n" }]), []);
  assert.deepEqual(writtenLines(text, [{ start: 7, end: 7, text: "\nadded" }]), []);
  assert.deepEqual(writtenLines(text, [{ start: text.length, end: text.length, text: "added\n" }]), []);
  // An insertion inside a line, a replacement and a deletion write the lines they touch.
  assert.deepEqual(writtenLines(text, [{ start: 5, end: 5, text: "x" }]), [{ first: 2, last: 2 }]);
  assert.deepEqual(writtenLines(text, [{ start: 4, end: 7, text: "TWO" }]), [{ first: 2, last: 2 }]);
  assert.deepEqual(writtenLines(text, [{ start: 4, end: 14, text: "" }]), [{ first: 2, last: 3 }]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
test("CR 617: a diagnostic moves with the text, stays above the action, and stops the update inside the written lines", () => {
  const lineMap = [{ from: 4, delta: 2 }];
  const written = [{ first: 3, last: 3 }];
  const shifted = shiftDiagnosticLines([{ line: 1 }, { line: 9 }, {}], lineMap, written);
  assert.deepEqual(shifted, [{ line: 1 }, { line: 11 }, {}]);
  assert.equal(shiftDiagnosticLines([{ line: 3 }], lineMap, written), undefined, "on a written line");
  assert.equal(shiftDiagnosticLines([{ line: 1 }, { line: 3 }], lineMap, written), undefined, "one is enough");
  assert.deepEqual(shiftDiagnosticLines([{ line: 5 }], [{ from: 4, delta: -2 }], []), [{ line: 3 }], "lines removed above");
});
