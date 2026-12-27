/**
 * Review threads on an element of a diagram, on the host side (CR 696): what the page is told about
 * one, and which messages of the page may carry a diagram target.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import type { DiagramTarget } from "../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { isPageToHostMessage } from "../../src/core/protocol/pageToHost";
import { lastThreads, postNow, results, setup, w } from "./commentHarness";

const CHANGED = "The document changed meanwhile. Try again.";
const MESSAGES = [{ id: "c_1", author: "Ada", createdAt: "2026-12-25T13:00:00Z", body: "Who reviews here?" }];
const BOX: DiagramTarget = {
  kind: "diagram", diagram: 1, element: "box", id: "B", start: { line: 2, column: 19 }, end: { line: 2, column: 26 }, text: "[Review]",
};
const CHART = "```mermaid\nflowchart LR\n  A[Request] --> B[Review]\n```";
const CODE = "first = 1\nanswer = 42";
const PICTURE = "![A](a.png)";
const SHOWN = "https://page.test/a.png";

/** A document whose markers of thread t_1 wrap the chart, a code block and a picture. */
const wrapped = (target: DiagramTarget, chart = CHART): string => [
  "# Title", "", markerText("t_1", "start"), "", chart, "", "```py", CODE, "```", "", PICTURE, "",
  markerText("t_1", "end"), "", serializeThreadBlock("t_1", false, MESSAGES, "\n", target), "",
].join("\n");

async function posted(source: string): Promise<Array<Record<string, any>>> {
  const s = setup();
  s.openDocument(source);
  const preview = s.preview();
  await postNow(s, preview);
  const threads = lastThreads(s);
  s.controller.clear(preview);
  return threads;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S1
test("the page is told the rank and the element found, or that it is not found, and never an orphan", async () => {
  const renamed = CHART.replace("B[Review]", "C[Merge]");
  for (const [name, source, expected] of [
    ["found", wrapped(BOX), [{ kind: "diagram", diagram: 1, element: "box", name: "B" }, undefined, false]],
    ["gone", wrapped(BOX, renamed), [{ kind: "diagram", diagram: 1, element: "box" }, true, false]],
    ["no diagram of that rank", wrapped({ ...BOX, diagram: 2 }), [{ kind: "diagram", diagram: 2, element: "box" }, true, false]],
  ] as const) {
    assert.deepEqual((await posted(source)).map((thread) => [thread.target, thread.targetNotFound, thread.orphaned]), [expected], name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-075#S4
test("a diagram thread takes no code passage and no frame, found or not, and the document stays", async () => {
  const messages = [
    { target: codeTargetAt(CODE, 1, 10, 16) },
    { target: { kind: "image", image: 1, src: SHOWN, width: 200, height: 150, frames: [{ x: 1, y: 1, width: 9, height: 9 }] } },
  ];
  for (const source of [wrapped(BOX), wrapped({ ...BOX, id: "Z", text: "[Gone]" })]) {
    for (const message of messages) {
      const s = setup();
      const document = s.openDocument(source);
      const preview = s.preview({ webview: { resources: new Map([[SHOWN, w("a.png")]]) } });

      await s.send("previewCommentRetarget", { threadId: "t_1", revision: 2, ...message }, preview);

      assert.deepEqual(results(s), [[false, CHANGED]], message.target.kind);
      assert.equal(document.getText(), source);
      s.controller.clear(preview);
    }
  }
});

// CR 696 asserted both messages dropped: the page sent no diagram target then. Since CR 698 it picks
// elements, so a well-formed one is accepted and only a malformed one drops the message.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S2
test("a message of the page that carries a malformed diagram target is dropped", () => {
  const create = {
    type: "previewCommentCreate", documentId: "doc", revision: 1, requestId: 1,
    selection: { kind: "block", line: 3, endLine: 6 }, body: "Q",
  };
  assert.equal(isPageToHostMessage(create), true);
  assert.equal(isPageToHostMessage({ ...create, target: BOX }), true);
  assert.equal(isPageToHostMessage({ ...create, target: { ...BOX, id: undefined } }), false);
  const move = { type: "previewCommentRetarget", documentId: "doc", revision: 1, requestId: 1, threadId: "t_1" };
  assert.equal(isPageToHostMessage({ ...move, target: codeTargetAt(CODE, 1, 10, 16) }), true);
  assert.equal(isPageToHostMessage({ ...move, target: BOX }), true);
  assert.equal(isPageToHostMessage({ ...move, target: { ...BOX, element: "node" } }), false);
});
