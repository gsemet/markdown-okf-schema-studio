/**
 * The cost of listing the elements of a flowchart and of finding diagram targets (CR 696), counted in
 * characters read and in calls, not in time: the characters read per character of source do not grow
 * with the source, hostile shapes included, and one read lists a diagram once however many threads
 * name an element of it.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { DiagramTarget } from "../../../src/core/comments/diagramTarget";
import * as flowcharts from "../../../src/core/comments/flowchartSource";
import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";

/** The characters the lister read of `source`, and whether it found a flowchart. */
function charactersRead(t: TestContext, source: string): { read: number; elements: number | undefined } {
  const { match, search } = flowcharts.SourceReader.prototype;
  let read = 0;
  t.mock.method(flowcharts.SourceReader.prototype, "match", function (this: flowcharts.SourceReader, pattern: RegExp, at: number) {
    const found = match.call(this, pattern, at);
    read += found?.length ?? 0;
    return found;
  });
  t.mock.method(flowcharts.SourceReader.prototype, "search", function (this: flowcharts.SourceReader, pattern: RegExp, at: number) {
    const found = search.call(this, pattern, at);
    read += found ? found.index + found.found.length - at : this.text.length - at;
    return found;
  });
  const chart = flowcharts.readFlowchart(source);
  t.mock.restoreAll();
  return { read, elements: chart?.elements.length };
}

const lines = (size: number, line: (index: number) => string): string =>
  ["flowchart LR", ...Array.from({ length: size }, (_, index) => line(index))].join("\n");

const SHAPES: ReadonlyArray<[string, (size: number) => string]> = [
  ["statements", (size) => lines(size, (index) => `  A${index}[Box ${index}] -->|to| B${index}`)],
  ["statements of one line", (size) => `flowchart LR; ${Array.from({ length: size }, (_, index) => `a${index}-->b${index}`).join(";")}`],
  ["a run of one id", (size) => `flowchart LR\n  ${"a-".repeat(size * 20)}b`],
  ["a run of @", (size) => `flowchart LR\n  ${"a@".repeat(size * 20)}`],
  ["subgraphs", (size) => lines(size, (index) => `  subgraph s${index} [Group ${index}]\n  n${index}\n  end`)],
  ["comment and style lines", (size) => lines(size, (index) => `  %% note ${index}\n  style A${index} fill:#f00; A${index}`)],
  ["a link text never closed", (size) => `flowchart LR\n  A -- ${"word ".repeat(size * 10)}`],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
for (const [name, shape] of SHAPES) {
  test(`CR 696 C3: the characters read per character of source do not grow: ${name}`, (t) => {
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
test("CR 696 C3: a flowchart of more than 500 links, fewer than Mermaid draws, is not listed", () => {
  const boxes = (count: number, name: string): string => Array.from({ length: count }, (_, index) => `${name}${index}`).join(" & ");
  const linked = (from: number, to: number) => flowcharts.readFlowchart(`flowchart LR\n  ${boxes(from, "a")} --> ${boxes(to, "b")}`);
  assert.equal(linked(20, 25)?.elements.filter((element) => element.element === "arrow").length, 500);
  assert.equal(linked(3, 167), undefined);
  assert.equal(linked(30, 30), undefined);
  assert.equal(flowcharts.readFlowchart("flowchart LR\n  a & b --> c & d")?.elements.length, 8);
});

/** A document of one flowchart of `count` boxes with a thread on each. */
function manyThreads(tag: string, count: number): string {
  const chart = lines(count, (index) => `  ${tag}${index}[Box ${index}]`);
  const ids = Array.from({ length: count }, (_, index) => `t_${tag}_${index}`);
  const elements = flowcharts.readFlowchart(chart)!.elements;
  const blocks = ids.map((id, index) => {
    const { id: box, start, end, text } = elements[index]!;
    const target: DiagramTarget = { kind: "diagram", diagram: 1, element: "box", id: box!, start, end, text };
    const comment = { id: `c_${id}`, author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: "why?" };
    return serializeThreadBlock(id, false, [comment], "\n", target);
  });
  const starts = ids.map((id) => markerText(id, "start")).join("\n");
  const ends = ids.map((id) => markerText(id, "end")).join("\n");
  return `${starts}\n\n\`\`\`mermaid\n${chart}\n\`\`\`\n\n${ends}\n\n${blocks.join("\n\n")}\n`;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S6
test("CR 696 C3: one read lists the elements of a diagram as often for 40 threads as for 2", async (t) => {
  const listings = async (count: number): Promise<number> => {
    const source = manyThreads(`n${count}`, count);
    const listing = t.mock.method(flowcharts, "readFlowchart");
    const { threads } = await readThreadSource(source);
    assert.equal(threads.filter((thread) => thread.element).length, count);
    const calls = listing.mock.callCount();
    t.mock.restoreAll();
    return calls;
  };
  const few = await listings(2);
  assert.ok(few > 0, "the listing is counted");
  assert.equal(await listings(40), few);
});
