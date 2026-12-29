/**
 * The cost of tying the elements of a PlantUML diagram to its drawing (CR 733): the time grows as the
 * texts compared, the labels of the source included.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { PlantUmlShape } from "../../src/core/comments/plantUmlShape";
import type { PlantUmlDrawn } from "../../src/page/modules/plantUmlDrawn";
import { tiePlantUml } from "../../src/page/modules/plantUmlTie";
import { assertLinearTime } from "../shared/readingGrowth";

const area = { x: 0, y: 0, width: 10, height: 10 };
const drawn: PlantUmlDrawn = {
  family: "sequence",
  heads: [{ uid: "a", name: "A", row: 1, area, tail: false }],
  messages: [{ ends: ["a", "a"], row: 2, arrow: { area }, texts: [{ text: "x", area, bold: false }] }],
  frames: [],
  nodes: [],
  links: [],
};

const shape = (label: string): PlantUmlShape => ({
  family: "sequence",
  boxes: [{ name: "box:A", path: "A", row: 1 }],
  groups: [],
  messages: [{ name: "message:0", row: 2, ends: ["A", "A"], label }],
  links: [],
  nodes: [],
  frames: [],
  includes: false,
  macros: new Set(),
});

const LABELS: ReadonlyArray<[string, (size: number) => string]> = [
  ["opening square brackets", (size) => "[".repeat(size)],
  ["link openings", (size) => "[[a ".repeat(size)],
  ["a link with a tooltip never closed", (size) => `[[a ${"{ ".repeat(size)}`],
  ["opening angle brackets", (size) => "<b:".repeat(size)],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
for (const [name, label] of LABELS) {
  test(`CR 733: the time of tying grows as the label: ${name}`, () => {
    assertLinearTime((size) => shape(label(size)), (listed) => tiePlantUml(drawn, listed, { builtin: true }));
  });
}

/** A link with `size` texts beside it, and a cardinality of `size` digits that none of them is. */
function crowded(size: number): { drawing: PlantUmlDrawn; listed: PlantUmlShape } {
  return {
    drawing: {
      ...drawn,
      family: "graph",
      heads: [],
      messages: [],
      nodes: [{ id: "a", name: "A", row: 1, area }, { id: "b", name: "B", row: 2, area }],
      links: [{ ends: ["a", "b"], order: 0, arrow: { area }, texts: Array.from({ length: size }, () => ({ text: "y", area, bold: false })) }],
    },
    listed: { ...shape(""), family: "graph", boxes: [], messages: [], nodes: ["A", "B"], links: [{ name: "arrow:0", ends: ["A", "B"], cards: ["1".repeat(size)] }] },
  };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733: the time of tying grows as a cardinality and the texts beside its link", () => {
  const tie = ({ drawing, listed }: ReturnType<typeof crowded>): number => tiePlantUml(drawing, listed, { builtin: true }).size;
  assert.equal(tie(crowded(2)), 1, "the link is tied");
  assertLinearTime(crowded, tie);
});
