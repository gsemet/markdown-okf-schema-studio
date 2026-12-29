/**
 * The cost of listing the elements of a sequence, class, state and ER diagram (CR 731), counted in
 * characters read, not in time: the characters read per character of source, and those of the names
 * looked up, do not grow with the source, hostile shapes included, and a diagram of more than 500
 * arrows gives no element.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { SourceReader } from "../../../src/core/comments/diagramSource";
import { readDiagram } from "../../../src/core/comments/readDiagram";

/** The characters the lister read of `source` and of the names it looked up, and what it listed. */
function charactersRead(t: TestContext, source: string): { read: number; elements: number | undefined } {
  const { match, search } = SourceReader.prototype;
  let read = 0;
  t.mock.method(SourceReader.prototype, "match", function (this: SourceReader, pattern: RegExp, at: number) {
    const found = match.call(this, pattern, at);
    read += found?.length ?? 0;
    return found;
  });
  t.mock.method(SourceReader.prototype, "search", function (this: SourceReader, pattern: RegExp, at: number) {
    const found = search.call(this, pattern, at);
    read += found ? found.index + found.found.length - at : this.text.length - at;
    return found;
  });
  const { get } = Map.prototype;
  // A name looked up is hashed, so read: a name built from the names around it counts whole.
  t.mock.method(Map.prototype, "get", function (this: Map<unknown, unknown>, key: unknown) {
    if (typeof key === "string") read += key.length;
    return get.call(this, key);
  });
  const listing = readDiagram(source);
  t.mock.restoreAll();
  return { read, elements: listing?.elements.length };
}

const lines = (header: string, size: number, line: (index: number) => string): string =>
  [header, ...Array.from({ length: size }, (_, index) => line(index))].join("\n");

const SHAPES: ReadonlyArray<[string, (size: number) => string]> = [
  ["messages", (size) => lines("sequenceDiagram", size, (index) => `  A${index}->>B${index}: to`)],
  ["messages of one line", (size) => `sequenceDiagram\n  ${"a->>b: x;".repeat(size)}`],
  ["a run of dashes in a name", (size) => `sequenceDiagram\n  a${"-".repeat(size * 20)}b->>c: x`],
  ["a message never ended", (size) => `sequenceDiagram\n  a->>${"b ".repeat(size * 10)}`],
  ["relations", (size) => lines("classDiagram", size, (index) => `  A${index} <|-- B${index} : is`)],
  ["namespaces", (size) => lines("classDiagram", size, (index) => `  namespace N${index} {\n  class C${index}\n  }`)],
  ["namespaces nested in one another", (size) => `classDiagram\n${"namespace n {\n".repeat(size)}${"}\n".repeat(size)}`],
  ["namespaces inside a long name", (size) =>
    `classDiagram\n  namespace ${"n".repeat(size * 10)} {\n${"namespace m {\n}\n".repeat(size)}  }`],
  ["a class body never closed", (size) => `classDiagram\n  class A {\n${"  +int x\n".repeat(size)}`],
  ["a quote never closed", (size) => `classDiagram\n  A "${"word ".repeat(size * 10)}`],
  ["transitions", (size) => lines("stateDiagram-v2", size, (index) => `  a${index} --> b${index} : go`)],
  ["composite states of one line", (size) => `stateDiagram-v2\n  ${"state a { b } ".repeat(size)}`],
  ["choices of one line", (size) => `stateDiagram-v2\n  ${"state a <<choice>> ".repeat(size)}`],
  ["a note never closed", (size) => `stateDiagram-v2\n  note left of a\n${"\n".repeat(size * 10)}`],
  ["relationships", (size) => lines("erDiagram", size, (index) => `  A${index} ||--o{ B${index} : has`)],
  ["attributes with tildes", (size) => `erDiagram\n  A {\n  ${"type~ name ".repeat(size * 10)}\n  }`],
  ["entities of one line", (size) => `erDiagram\n  ${"abc ".repeat(size * 10)}`],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
for (const [name, shape] of SHAPES) {
  test(`CR 731 C4: the characters read per character of source do not grow: ${name}`, (t) => {
    const small = shape(100);
    const large = shape(200);
    const few = charactersRead(t, small);
    const many = charactersRead(t, large);
    assert.ok(few.read > 0 && many.read > 0, "the reads are counted");
    assert.equal(few.elements === undefined, many.elements === undefined);
    assert.ok(many.read / large.length <= (few.read / small.length) * 1.1,
      `${few.read} of ${small.length}, then ${many.read} of ${large.length}`);
  });
}

const ARROWS: ReadonlyArray<[string, string, (index: number) => string]> = [
  ["sequence", "sequenceDiagram", () => "  A->>B: x"],
  ["class", "classDiagram", () => "  A --> B"],
  ["state", "stateDiagram-v2", () => "  a --> b"],
  ["ER", "erDiagram", () => "  A ||--o{ B : has"],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
for (const [type, header, line] of ARROWS) {
  test(`CR 731 C19: a ${type} diagram of 500 arrows is listed, one of 501 is not`, () => {
    const elements = readDiagram(lines(header, 500, line))?.elements;
    assert.equal(elements?.filter(({ element }) => element === "arrow").length, 500);
    assert.equal(readDiagram(lines(header, 501, line)), undefined);
  });
}
