/**
 * The cost of listing the elements of a PlantUML diagram (CR 733): the characters read per character
 * of source, and those of the names looked up, do not grow with the source; and, for the lines a
 * pattern could go back over, neither does the time of the reading per character.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { readDiagram } from "../../../src/core/comments/readDiagram";
import { assertLinearTime } from "../../shared/readingGrowth";

/** The characters the patterns read of `source` and of the names looked up, and what was listed. */
function charactersRead(t: TestContext, source: string): { read: number; elements: number | undefined } {
  const { exec } = RegExp.prototype;
  let read = 0;
  // `test`, `matchAll` and `split` all run `exec`.
  t.mock.method(RegExp.prototype, "exec", function (this: RegExp, input: string) {
    const from = this.global || this.sticky ? this.lastIndex : 0;
    const found = exec.call(this, input);
    if (found) read += found.index + found[0].length - from;
    else read += this.sticky ? 1 : input.length - from;
    return found;
  });
  const { get } = Map.prototype;
  t.mock.method(Map.prototype, "get", function (this: Map<unknown, unknown>, key: unknown) {
    if (typeof key === "string") read += key.length;
    return get.call(this, key);
  });
  const listing = readDiagram(source, "plantuml");
  t.mock.restoreAll();
  return { read, elements: listing?.elements.length };
}

const uml = (size: number, line: (index: number) => string): string =>
  ["@startuml", ...Array.from({ length: size }, (_, index) => line(index)), "@enduml"].join("\n");
const one = (body: string): string => `@startuml\n${body}\n@enduml`;

const SHAPES: ReadonlyArray<[string, (size: number) => string]> = [
  ["messages", (size) => uml(size, (index) => `A${index} -> B${index} : to`)],
  ["relations", (size) => uml(size, (index) => `A${index} "1" <|-- "many" B${index} : is`)],
  ["transitions", (size) => uml(size, (index) => `a${index} --> b${index} : go`)],
  ["components", (size) => uml(size, (index) => `[Box ${index}] as b${index}`)],
  ["comments on one line", (size) => one(`${"/' c '/ ".repeat(size * 4)}A -> B`)],
  ["a comment never closed", (size) => one(`/' ${"word\n".repeat(size * 4)}`)],
  ["a run of dashes in a name", (size) => one(`a${"-a".repeat(size * 10)} -> c : x`)],
  ["a run of dashes in an arrow", (size) => one(`A ${"-".repeat(size * 20)} B`)],
  ["styles never closed in an arrow", (size) => one(`A -${"[".repeat(size * 10)}]-> B`)],
  ["a stereotype never closed", (size) => one(`class A ${"<< ".repeat(size * 10)}`)],
  ["generics never closed", (size) => one(`class A<${"<a".repeat(size * 10)}`)],
  ["a pair never closed", (size) => one(`(${" ".repeat(size * 20)} --> B`)],
  ["a quote never closed", (size) => one(`A "${"word ".repeat(size * 10)}`)],
  ["notes over many names", (size) => uml(size, (index) => `note over A${index}, B${index} : n`)],
  ["a note never closed", (size) => one(`note left of A\n${"word\n".repeat(size * 4)}`)],
  ["a class body never closed", (size) => one(`class A {\n${"+int x\n".repeat(size * 4)}`)],
  ["frames nested deeper than are read", (size) => one(`${"package p {\n".repeat(size)}${"}\n".repeat(size)}`)],
  ["names inside a long frame name", (size) =>
    one(`package ${"n".repeat(size * 10)} {\n${Array.from({ length: size }, (_, index) => `class C${index}`).join("\n")}\n}`)],
  ["a line of a definition", (size) => one(`!$data = {\n${"\"{[\": 1\n".repeat(size * 4)}}\nA -> B`)],
  ["many pages", (size) => uml(size, (index) => `A -> B : x\nnewpage\nbox\nparticipant C${index}\nend box`)],
  ["many pages ending on an unreadable line", (size) =>
    one(`A -> B\n${"newpage\nparticipant C\n".repeat(size * 2)}class D {`)],
  ["many branches", (size) => uml(size, (index) => `!if (0)\nA${index} --> B${index} : x\n!endif`)],
  ["branches nested in each other", (size) => one(`${"!if (1)\n".repeat(size * 4)}A -> B\n${"!endif\n".repeat(size * 4)}`)],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
for (const [name, shape] of SHAPES) {
  test(`CR 733 C4: the characters read per character of source do not grow: ${name}`, (t) => {
    const small = shape(100);
    const large = shape(200);
    const few = charactersRead(t, small);
    const many = charactersRead(t, large);
    assert.ok(few.read > 0 && many.read > 0, "the reads are counted");
    assert.ok(many.read / large.length <= (few.read / small.length) * 1.1,
      `${few.read} of ${small.length}, then ${many.read} of ${large.length}`);
  });
}

const blanks = (size: number): string => " ".repeat(size);

/* Lines that almost are a statement, timed: the count above does not see a pattern going back. */
const LINES: ReadonlyArray<[string, (size: number) => string]> = [
  ["a box line of blanks and an opening quote", (size) => one(`A -> B\nbox${blanks(size)}"`)],
  ["a ref line of blanks with a Unicode line separator", (size) => one(`A -> B\nref over${blanks(size)}A : x\u2028y`)],
  ["interface signs in a row", (size) => one(`${"() ".repeat(size)}x -- y`)],
  ["a message line of blanks", (size) => one(`A${blanks(size)}->${blanks(size)}B${blanks(size)}x`)],
  ["a hide line of blanks", (size) => one(`hide${blanks(size)}<<x${blanks(size)}`)],
  ["a note line of blanks", (size) => one(`note left${blanks(size)}of${blanks(size)}A${blanks(size)}: x`)],
  ["a declaration line of blanks", (size) => one(`participant${blanks(size)}A${blanks(size)}as${blanks(size)}?`)],
  ["an unnamed frame of stereotype signs", (size) => one(`cloud ${"<<a>>#".repeat(size)} x {`)],
  ["a long class name with many parents", (size) =>
    one(`class ${"A".repeat(size * 4)} extends ${Array.from({ length: size }, (_, index) => `B${index}`).join(", ")}`)],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
for (const [name, shape] of LINES) {
  test(`CR 733 C4: the time of a reading grows as its source: ${name}`, () => {
    assertLinearTime(shape, (source) => readDiagram(source, "plantuml"));
  });
}

const ARROWS: ReadonlyArray<[string, string]> = [
  ["sequence", "A -> B : x"],
  ["class", "A --|> B"],
  ["state", "[*] --> b"],
  ["component", "[A] --> [B]"],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
for (const [type, line] of ARROWS) {
  test(`CR 733 C2: a ${type} diagram of 500 arrows is listed, one of 501 is not`, () => {
    const elements = readDiagram(uml(500, () => line), "plantuml")?.elements;
    assert.equal(elements?.filter(({ element }) => element === "arrow").length, 500);
    assert.equal(readDiagram(uml(501, () => line), "plantuml"), undefined);
  });
}
