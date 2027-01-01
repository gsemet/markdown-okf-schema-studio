/**
 * The ties of a prepared drawing (CR 763). The link of a branch against a drawing of boxes and links:
 * the row of the drawn link says which line drew it; without one, it is tied only where nothing but
 * the lines can draw a link. The `box` frame of a sequence drawn by a JAR or a command.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { readPlantUml } from "../../../src/core/comments/plantUmlSource";
import type { PlantUmlDrawn } from "../../../src/page/modules/plantUmlDrawn";
import { tiePlantUml } from "../../../src/page/modules/plantUmlTie";

const area = { x: 0, y: 0, width: 10, height: 10 };

/** What the engine draws of `A --> B` between two classes declared on rows 2 and 3, the link on `row`. */
const drawing = (row: number): PlantUmlDrawn => ({
  family: "graph",
  heads: [],
  messages: [],
  frames: [],
  nodes: [{ id: "a", name: "A", row: 2, area }, { id: "b", name: "B", row: 3, area }],
  links: [{ ends: ["a", "b"], order: 0, row, arrow: { area, line: { path: "M0 0", transform: "", length: 0, points: [] } }, texts: [] }],
});

/** Whether the link written on row 4, in a branch, is tied to the drawn link of `row`. */
function offered(row: number, ...more: string[]): boolean {
  const source = ["@startuml", "!if 1", "class A", "class B", "A --> B", "!endif", ...more, "@enduml"].join("\n");
  const { shape, elements } = readPlantUml(source)!;
  const link = elements.find(({ element }) => element === "arrow")!;
  return tiePlantUml(drawing(row), shape, { builtin: true }).has(`arrow\n${link.name}`);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 763 C3: a box frame of a JAR drawing is not tied when the host told no line of an include", () => {
  const source = ["@startuml", "!include <any/Thing>", "box \"Back\"", "participant A", "end box", "A -> A : x", "@enduml"].join("\n");
  const { shape, elements } = readPlantUml(source)!;
  const frame = elements.find(({ element }) => element === "subgraph")!;
  const drawn: PlantUmlDrawn = {
    family: "sequence", heads: [{ uid: "a", name: "A", row: 3, area, tail: false }], messages: [], nodes: [], links: [],
    frames: [{ area, title: "Back" }],
  };
  const tied = (builtin: boolean, doubtedRows?: string): boolean =>
    tiePlantUml(drawn, shape, { builtin, ...(doubtedRows === undefined ? {} : { doubtedRows }) }).has(`subgraph\n${frame.name}`);
  assert.deepEqual([tied(false), tied(false, ""), tied(true)], [false, true, true]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C10: a link of a branch is tied by the row of the drawn link when there is one", () => {
  const loop = ["!while 0", "!endwhile"];
  assert.deepEqual([offered(4), offered(9), offered(4, ...loop), offered(9, ...loop)], [true, false, true, false]);
  // The built-in engine writes no row on a link: a loop, a call or a variable leaves it in doubt.
  assert.deepEqual([offered(Number.NaN), offered(Number.NaN, ...loop), offered(Number.NaN, "$draw()"), offered(Number.NaN, "class $other")],
    [true, false, false, false]);
});
