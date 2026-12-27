import * as assert from "node:assert/strict";
import { test } from "node:test";

import { HARNESS_PAGE } from "../shared/previewIdentity";
import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";

/**
 * The whole page replaced while a comment box holds typed text: the new page runtime reads the text
 * from the saved state of the old one, asks the host where the passage is and opens the box again.
 */

const DRAFT = {
  boxId: "box-1",
  documentId: HARNESS_PAGE.documentId,
  kind: "comment",
  text: "Half typed",
  hosted: true,
  quote: "needle",
  selection: { kind: "element", line: 50, endLine: 50 },
  revision: HARNESS_PAGE.revision,
};

const load = (savedState: Record<string, unknown>): RuntimeHarness => {
  const harness = createRuntimeHarness({ commentsEnabled: true, captureOrder: true, savedState });
  harness.dispatchMessage({ type: "previewComments", ...HARNESS_PAGE, threads: [] });
  return harness;
};

const locates = (harness: RuntimeHarness): Record<string, unknown>[] => harness.messages
  .filter((message) => message.type === "previewCommentBoxLocate");

const answer = (harness: RuntimeHarness): void => {
  harness.dispatchMessage({
    type: "previewCommentBoxLocateResult",
    documentId: HARNESS_PAGE.documentId,
    revision: HARNESS_PAGE.revision,
    boxId: DRAFT.boxId,
    place: { line: 50, endLine: 50 },
  });
};

const boxes = (harness: RuntimeHarness): RuntimeElement[] => harness.createdElements
  .filter((element) => element.getAttribute("data-okf-comment-compose") !== null && !element.removed);

const typed = (harness: RuntimeHarness): string[] => harness.createdElements
  .filter((element) => element.getAttribute("data-okf-comment-compose-input") !== null)
  .map((element) => element.value);

const keptTexts = (state: unknown): unknown[] =>
  ((state as { commentDrafts?: { text: string }[] }).commentDrafts ?? []).map((draft) => draft.text);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a replaced page asks where the passage is and opens the box with the typed text, twice in a row", () => {
  let state: Record<string, unknown> = { commentDrafts: [DRAFT] };
  for (let replacement = 0; replacement < 2; replacement += 1) {
    const harness = load(state);
    assert.deepEqual(locates(harness).map((message) => message.boxId), [DRAFT.boxId]);
    assert.equal(boxes(harness).length, 0, "no box before the host says where the passage is");
    answer(harness);
    assert.equal(boxes(harness).length, 1);
    assert.deepEqual(typed(harness), ["Half typed"]);
    state = harness.getWebviewState() as Record<string, unknown>;
    assert.deepEqual(keptTexts(state), ["Half typed"]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S4
test("the setting false takes the box of a kept text away without a question and true brings it back", () => {
  const harness = load({ commentDrafts: [DRAFT] });
  answer(harness);
  harness.dispatchMessage({ type: "previewShowComments", ...HARNESS_PAGE, showComments: false });
  assert.equal(boxes(harness).length, 0);
  assert.deepEqual(keptTexts(harness.getWebviewState()), ["Half typed"]);
  harness.dispatchMessage({ type: "previewShowComments", ...HARNESS_PAGE, showComments: true });
  assert.equal(boxes(harness).length, 1);
  assert.equal(typed(harness).at(-1), "Half typed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S5
test("a replaced page brings a text typed on an element of a diagram back on its element", () => {
  const target = {
    kind: "diagram", diagram: 1, element: "box", id: "B",
    start: { line: 2, column: 20 }, end: { line: 2, column: 28 }, text: "B[Review]",
  };
  const draft = { ...DRAFT, quote: "B[Review]", target, selection: { kind: "block", line: 50, endLine: 60 } };
  const harness = load({ commentDrafts: [draft] });
  assert.deepEqual(locates(harness).map((message) => message.target), [target], "the host is asked about the element");
  harness.dispatchMessage({
    type: "previewCommentBoxLocateResult", documentId: HARNESS_PAGE.documentId, revision: HARNESS_PAGE.revision,
    boxId: DRAFT.boxId, place: { line: 52, endLine: 62, target },
  });
  assert.equal(boxes(harness).length, 1);
  assert.deepEqual(typed(harness), ["Half typed"]);
  assert.deepEqual((harness.getWebviewState() as { commentDrafts: { target?: unknown }[] }).commentDrafts
    .map((kept) => kept.target), [target], "the text stays on that element");
});
