import * as assert from "node:assert/strict";
import { test } from "node:test";

import { structureProblem } from "../../../src/page/modules/drawioStructure";

const MODEL = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>';

// @tests_req SwRS-MDOKFSTUDIO-DIAG-142#S1
test("a well-formed draw.io file, with comments, CDATA, a prolog, a document type and quotes holding > or <, has no problem", () => {
  assert.equal(structureProblem(MODEL), undefined);
  assert.equal(structureProblem(`<mxfile><diagram name="A">${MODEL}</diagram></mxfile>`), undefined);
  assert.equal(structureProblem(`<?xml version="1.0"?>\n<!DOCTYPE mxfile>\n<!-- a <b> comment -->\n<mxfile><![CDATA[ <not a tag> ]]><diagram name="a > b" id='x<y'/></mxfile>`), undefined);
  assert.equal(structureProblem(`﻿  \n${MODEL}`), undefined, "a byte order mark and blank space before the root");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-142#S1
test("a text that is not XML, or an unfinished one, names the first certain mistake", () => {
  assert.equal(structureProblem(""), "the text does not start with an XML element.");
  assert.equal(structureProblem("hello"), "the text does not start with an XML element.");
  assert.equal(structureProblem("<mxfile><!-- never closed"), "a comment, a processing instruction or a CDATA section is not closed.");
  assert.equal(structureProblem("<mxfile><![CDATA[ x"), "a comment, a processing instruction or a CDATA section is not closed.");
  assert.equal(structureProblem("<mxfile><?pi"), "a comment, a processing instruction or a CDATA section is not closed.");
  assert.equal(structureProblem('<mxfile a="1'), "a tag is not closed.");
  assert.equal(structureProblem("<mxfile></diagram"), "a tag is not closed.");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-142#S1
test("an end tag that closes nothing or another element, and an element left open, are named", () => {
  assert.equal(structureProblem("</mxfile>"), "the end tag </mxfile> closes nothing.");
  assert.equal(structureProblem("<mxfile></diagram></mxfile>"), "the end tag </diagram> does not close <mxfile>.");
  assert.equal(structureProblem("<mxfile><diagram>"), "the element <diagram> is not closed.");
  assert.equal(structureProblem("<mxfile>"), "the element <mxfile> is not closed.");
});
