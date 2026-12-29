/**
 * The cost of tying the elements of a PlantUML diagram to its drawing (CR 733): the time grows as the
 * texts compared, the labels of the source included.
 */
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
