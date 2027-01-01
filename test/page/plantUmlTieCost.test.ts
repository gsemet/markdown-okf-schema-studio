/**
 * The cost of tying the elements of a PlantUML diagram to its drawing (CR 733): the time grows as the
 * texts compared, the labels of the source included, and as the pages, the links of branches and the
 * names of one line (CR 763).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { PlantUmlShape } from "../../src/core/comments/plantUmlShape";
import { readPlantUml } from "../../src/core/comments/plantUmlSource";
import type { PlantUmlDrawn } from "../../src/page/modules/plantUmlDrawn";
import { type PlantUmlDrawnFrom, tiePlantUml } from "../../src/page/modules/plantUmlTie";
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
      links: [{ ends: ["a", "b"], order: 0, row: Number.NaN, arrow: { area }, texts: Array.from({ length: size }, () => ({ text: "y", area, bold: false })) }],
    },
    listed: { ...shape(""), family: "graph", boxes: [], messages: [], nodes: ["A", "B"], links: [{ name: "arrow:0", ends: ["A", "B"], cards: ["1".repeat(size)], row: 3 }] },
  };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 733: the time of tying grows as a cardinality and the texts beside its link", () => {
  const tie = ({ drawing, listed }: ReturnType<typeof crowded>): number => tiePlantUml(drawing, listed, { builtin: true }).size;
  assert.equal(tie(crowded(2)), 1, "the link is tied");
  assertLinearTime(crowded, tie);
});

interface Tying {
  drawing: PlantUmlDrawn;
  listed: PlantUmlShape;
  from: PlantUmlDrawnFrom;
}

const tie = ({ drawing, listed, from }: Tying): number => tiePlantUml(drawing, listed, from).size;
const upTo = <T>(size: number, one: (index: number) => T): T[] => Array.from({ length: size }, (_, index) => one(index));

/** Of a drawing with an include: the built-in engine's, and a JAR's whose host found no line in doubt. */
const INCLUDED: ReadonlyArray<[string, PlantUmlDrawnFrom]> = [
  ["built-in", { builtin: true, includedTexts: ["class Other"] }],
  ["JAR", { builtin: false, doubtedRows: "" }],
];

/** The head of a participant, the `index`th from the left. */
const headAt = (name: string, row: number, index: number): PlantUmlDrawn["heads"][number] =>
  ({ uid: name, name, row, area: { ...area, x: index * 20 }, tail: false });

/** A sequence of `size` later pages, each with a `box` around a participant it is the first to write. */
function pages(size: number, from: PlantUmlDrawnFrom): Tying {
  const source = ["@startuml", "!include other.puml", "A -> A : x",
    ...upTo(size, (index) => `newpage\nbox\nparticipant C${index}\nend box`), "@enduml"].join("\n");
  const listed = readPlantUml(source)!.shape;
  const heads = listed.boxes.map((box, index) => headAt(box.path, box.row, index));
  // The frame of the `index`th page stands around the head of its participant, after that of `A`.
  const frames = listed.frames.map((_, index) => ({ area: { ...area, x: index * 20 + 15, width: 20 }, title: "" }));
  return { drawing: { ...drawn, heads, frames, messages: [] }, listed, from };
}

/** `size` messages of branches. The reader lists 500 arrows at most, so the shape is written here. */
function branchMessages(size: number, from: PlantUmlDrawnFrom): Tying {
  const messages = upTo(size, (index) =>
    ({ name: `message:${index}`, row: index + 2, ends: ["A", "A"] as const, label: "x", branch: true as const }));
  const there = upTo(size, (index) => ({ ...drawn.messages[0]!, row: index + 2 }));
  return { drawing: { ...drawn, messages: there }, listed: { ...shape(""), messages, includes: true }, from };
}

/** `size` links of branches, all between the same two ends. */
function branchLinks(size: number, from: PlantUmlDrawnFrom): Tying {
  const links = upTo(size, (index) =>
    ({ name: `arrow:${index}`, ends: ["A", "B"] as const, cards: [], row: index + 3, branch: true as const }));
  return {
    drawing: {
      family: "graph", heads: [], messages: [], frames: [],
      nodes: [{ id: "a", name: "A", row: 1, area }, { id: "b", name: "B", row: 2, area }],
      links: upTo(size, (index) => ({ ends: ["a", "b"] as const, order: index, row: index + 3, arrow: { area }, texts: [] })),
    },
    listed: { ...shape(""), family: "graph", boxes: [], messages: [], nodes: ["A", "B"], links, includes: true },
    from,
  };
}

/** `size` participants that one line names, as a `ref over` does. */
function oneRow(size: number, from: PlantUmlDrawnFrom): Tying {
  const boxes = upTo(size, (index) => ({ name: `box:A${index}`, path: `A${index}`, row: 1 }));
  const heads = boxes.map((box, index) => headAt(box.path, box.row, index));
  return { drawing: { ...drawn, heads, messages: [] }, listed: { ...shape(""), boxes, messages: [], includes: true }, from };
}

/** Each diagram, with the elements tied for a size of 2. */
const GROWING: ReadonlyArray<[string, (size: number, from: PlantUmlDrawnFrom) => Tying, number]> = [
  // The participants `A`, `C0` and `C1`; a frame of a later page is not offered.
  ["many pages", pages, 3],
  ["many messages of branches", branchMessages, 3],
  ["many links of branches", branchLinks, 2],
  ["many names on one line", oneRow, 2],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
for (const [name, make, tied] of GROWING) {
  for (const [program, from] of INCLUDED) {
    test(`CR 763 C16: the time of tying grows as the source: ${name}, ${program}`, () => {
      assert.equal(tie(make(2, from)), tied, "the elements are tied");
      assertLinearTime((size) => make(size, from), tie);
    });
  }
}
