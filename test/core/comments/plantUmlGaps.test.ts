/**
 * What the source says of the gaps of comments on PlantUML elements (CR 763): the links and messages
 * of a branch, the later pages of a sequence diagram, and the doubt an included text casts.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { doubtedByRows, doubtedByTexts, doubtedRows, writtenName } from "../../../src/core/comments/plantUmlDoubt";
import { readPlantUml } from "../../../src/core/comments/plantUmlSource";

const lines = (...all: string[]): string => all.join("\n");
const uml = (...all: string[]): string => lines("@startuml", ...all, "@enduml");

/** The listed elements: `box id`, `arrow from>to`, `subgraph`. */
const listed = (source: string): string[] =>
  (readPlantUml(source)?.elements ?? []).map(({ element, id, from, to }) => [element, from === undefined ? id : `${from}>${to}`].filter(Boolean).join(" "));

const shapeOf = (source: string) => readPlantUml(source)!.shape;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C8, C9: the links and messages written in a branch are told apart from the others", () => {
  const branches = (one: string): string => uml(
    "!if 0", "class A", one.replace("?", "A").replace("?", "B"), "!endif",
    "!ifdef Z", "B --> C", "!end if",
    "!ifndef Z", "!if 1", "C --> D", "!endif", "D --> E", "!endif",
    "E --> F",
  );
  assert.deepEqual(shapeOf(branches("? --> ?")).links.map(({ row, branch }) => [row, branch === true]),
    [[3, true], [6, true], [10, true], [12, true], [14, false]]);
  const sequence = uml("!if 0", "A -> B : one", "!endif", "A -> B : two");
  assert.deepEqual(shapeOf(sequence).messages.map(({ row, branch }) => [row, branch === true]), [[2, true], [4, false]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S5
test("CR 763 C10: a diagram whose drawn links the lines may not write is not plain", () => {
  assert.equal(shapeOf(uml("class A", "!if 0", "A --> B : start()", "!endif")).plain, true);
  for (const more of [
    ["!include other.puml"],
    ["!procedure $p()", "!endprocedure", "$p()"],
    ["!while 0", "!endwhile"],
    ["!foreach $x in [1]", "!endfor"],
    ["class $name"],
    ["!define Other X", "Other --> B"],
    ["class C", "A -- B", "(A, B) .. C"],
  ]) {
    assert.equal(shapeOf(uml("class A", "!if 0", "A --> B", "!endif", ...more)).plain, false, more.join(" | "));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 763 C12: a participant that a later page first declares or names is listed, its messages are not", () => {
  const source = uml(
    "participant A", "A -> B : one",
    "newpage Second",
    "participant \"Seen\" as C", "actor D", "C -> E : two", "activate F",
    "ref over G : elsewhere",
    "newpage",
    "note over H : noted",
  );
  assert.deepEqual(listed(source),
    ["box A", "box B", "arrow A>B", "box C", "box D", "box E", "box F", "box G", "box H"]);
  const { boxes, messages } = shapeOf(source);
  assert.deepEqual(boxes.map(({ path, row, later }) => `${path} ${row}${later ? " later" : ""}`),
    ["A 1", "B 2", "C 4 later", "D 5 later", "E 6 later", "F 7 later", "G 8 later", "H 10 later"]);
  assert.equal(messages.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S9
test("CR 763 C13: a later page changes nothing of what the first page lists", () => {
  const first = ["participant \"Alpha\" as A", "A -> B : one"];
  const alone = readPlantUml(uml(...first))!.elements;
  for (const later of [
    ["participant \"Beta\" as A", "B -> A : two"],
    ["!define B Other", "A -> B"],
    ["A -> B", "zz ### no statement"],
    ["C -> D : unread \\"],
    ["participant C", "C -> D", "zz ### no statement"],
  ]) {
    assert.deepEqual(readPlantUml(uml(...first, "newpage", ...later))!.elements, alone, later.join(" | "));
  }
  // A diagram of boxes and links draws nothing of its later pages.
  assert.deepEqual(listed(uml("class A", "newpage", "class B")), ["box A"]);
  assert.deepEqual(listed(uml("class A", "newpage", "participant B", "B -> A")), ["box A"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S10
test("CR 763 C14: a box frame that a later page opens is not listed, and the one of the first page stays", () => {
  const source = uml("box \"One\"", "participant A", "end box", "newpage", "box \"Two\"", "participant B", "end box", "A -> B");
  assert.deepEqual(listed(source), ["subgraph", "box A", "box B"]);
  assert.deepEqual(shapeOf(source).frames.map(({ name, title, participants }) => [name !== undefined, title, participants]),
    [[true, "One", ["A"]], [false, "Two", ["B"]]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 763 C12: an include of a later page casts its doubt on a sequence diagram", () => {
  const shape = shapeOf(uml("A -> B", "newpage", "!include other.puml", "participant C"));
  assert.equal(shape.includes, false);
  assert.equal(shape.includedLater, true);
  assert.equal(shape.asGraph?.includes, true);
  assert.equal(shapeOf(uml("A -> B", "newpage", "participant C")).includedLater, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S8
test("CR 763 C4: what the host gives the page of an included text holds numbers only", () => {
  const shape = shapeOf(uml("!include inc.puml", "Foo --> Bar"));
  // `class Foo` stands in the included file on the row of the link.
  const value = doubtedRows(shape, ["' marker\n\nclass Foo\n"]);
  assert.equal(value, "2.1");
  const doubted = doubtedByRows(shape, value);
  assert.deepEqual([doubted(2, ["Foo"]), doubted(2, ["Bar"]), doubted(2, ["Foo", "Bar"]), doubted(1, ["Foo"])],
    [true, false, true, false]);
  assert.equal(doubtedRows(shape, ["!define X Y\n\nX"]), "2", "a line that may draw any name");
  assert.equal(doubtedRows(shape, ["nothing"]), "");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 763 C2: the rows the host gives say of each element what the included texts say", () => {
  const source = uml("!include inc.puml", "class Foo", "package pack {", "  class Bar", "}", "Foo --> Bar", "Bar --> Foo : back");
  const sequence = uml("!include inc.puml", "box \"Fleet\"", "participant Foo", "end box", "Foo -> Bar : one", "Bar -> Foo : two");
  const texts = [
    ["a\nclass Foo"],
    ["\n\nclass Foo\nclass pack\n\nBar\n"],
    ["\n\n\n\n\nFoo --> Bar\nBar : x"],
    ["!definelong M\n!enddefinelong\nM", "\n\n\n\n\n$x = 1\n%date()"],
    [""],
  ];
  for (const one of [source, sequence]) {
    const shape = shapeOf(one);
    const asked: Array<[number, string[]]> = [
      ...[...shape.boxes, ...shape.groups].map(({ row, path }): [number, string[]] => [row, [writtenName(path)]]),
      ...[...shape.messages, ...shape.links].map(({ row, ends }): [number, string[]] => [row, ends.map(writtenName)]),
    ];
    for (const included of texts) {
      const byRows = doubtedByRows(shape, doubtedRows(shape, included));
      const byTexts = doubtedByTexts(shape.macros, included);
      for (const [row, names] of asked) {
        assert.equal(byRows(row, names), byTexts(row, names), `${row} ${names.join(" ")} in ${JSON.stringify(included)}`);
      }
    }
  }
});
