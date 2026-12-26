/**
 * The review threads on an element of a diagram, in the page (CR 696), for what needs no drawing: where
 * the badge of a thread stands when its element is not there, and what its popover says. The highlight
 * of a found element needs a browser: see `diagramElementsInChromium.test.ts`.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import { FakeDocument, FakeElement } from "./commentDom";
import { provideGlobalElement } from "./fakeDom";

const NOT_FOUND = "Target not found: the commented element is no longer in this diagram.";

function setup() {
  const document = new FakeDocument();
  provideGlobalElement(FakeElement);
  const window = { innerWidth: 800, innerHeight: 600, setTimeout: () => 1, clearTimeout: () => undefined };
  const comments = installCommentThreads(document as never, window as never, {});
  const marker = (end: "start" | "end"): void => {
    document.add("span", { [`data-okf-comment-${end}`]: "t_1", hidden: "" });
  };
  /** A figure of a diagram, drawn or not yet. */
  const diagram = (state?: string): { figure: FakeElement; chart: FakeElement } => {
    const figure = document.add("figure", { class: "myst-diagram-figure", "data-line": "3" });
    const chart = document.add("div", { class: "myst-diagram", ...(state ? { "data-render-state": state } : {}) }, figure);
    return { figure, chart };
  };
  const badges = () => document.querySelectorAll("[data-okf-comment-badge]");
  const popover = () => document.querySelector("[data-okf-comment-popover]");
  const open = (holder: FakeElement) => document.fire("click", { target: holder });
  return { document, comments, marker, diagram, badges, popover, open };
}

/** A thread of the document with a diagram target, as the host posts it. */
const thread = (target: Record<string, unknown> = {}, overrides: Record<string, unknown> = {}) => ({
  id: "t_1",
  source: "document",
  orphaned: false,
  anchor: { line: 1, endLine: 9, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-12-25T10:00:00Z",
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-25T10:00:00Z", body: "Who reviews here?" }],
  target: { kind: "diagram", diagram: 1, element: "box", ...target },
  ...overrides,
});

/** The element the badge of the only thread follows. */
const before = (badge: FakeElement): unknown => badge.parentNode!.childNodes[badge.parentNode!.childNodes.indexOf(badge) - 1];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S1
test("an element that is not in the source gets a badge below the diagram of its rank, else below the first one", () => {
  for (const [rank, beside] of [[1, 0], [2, 1], [3, 0]] as const) {
    const { comments, marker, diagram, badges, popover, open, document } = setup();
    marker("start");
    const figures = [diagram().figure, diagram().figure];
    marker("end");

    comments.setThreads([thread({ diagram: rank }, { targetNotFound: true })]);

    assert.equal(badges().length, 1, `rank ${rank}`);
    assert.equal(before(badges()[0]!), figures[beside], `rank ${rank}`);
    assert.equal(document.querySelectorAll("[data-okf-comment-orphan]").length, 0);
    open(badges()[0]!);
    assert.ok(popover()!.textContent.includes(NOT_FOUND));
    assert.ok(popover()!.textContent.includes("Who reviews here?"));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S1
test("with no diagram between its markers the badge is on the block, and the popover says the element is not found", () => {
  const { comments, marker, document, badges, popover, open } = setup();
  marker("start");
  const paragraph = document.add("p", { "data-line": "3" }, document.content, "No diagram here.");
  marker("end");

  comments.setThreads([thread({}, { targetNotFound: true })]);

  assert.equal(badges().length, 1);
  assert.equal(badges()[0]!.parentNode, paragraph);
  open(badges()[0]!);
  assert.ok(popover()!.textContent.includes(NOT_FOUND));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-090#S2
test("a diagram that fails to draw gets the badge and the line; one that is not drawn yet gets neither", () => {
  for (const [state, expected] of [["error", 1], [undefined, 0]] as const) {
    const { comments, marker, diagram, badges, popover, open } = setup();
    marker("start");
    const { figure } = diagram(state);
    marker("end");

    comments.setThreads([thread({ name: "B" })]);

    assert.equal(badges().length, expected, String(state));
    if (expected === 0) continue;
    assert.equal(before(badges()[0]!), figure);
    open(badges()[0]!);
    assert.ok(popover()!.textContent.includes(NOT_FOUND));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S3
test("a diagram of the old side of a comparison, or of another element that is not the document's, takes no thread", () => {
  const containers: ReadonlyArray<Record<string, string>> = [
    { "data-okf-sbs-card": "" }, { "data-sphinx-preview-included": "" }, { "data-footnotes": "" },
    { "data-okf-properties": "" }, { class: "okf-comment" }, { class: "math" },
  ];
  for (const attributes of containers) {
    for (const hasOwn of [true, false]) {
      const label = `${JSON.stringify(attributes)}, ${hasOwn ? "with" : "without"} a diagram of the document`;
      const { comments, marker, diagram, badges, document } = setup();
      marker("start");
      const paragraph = document.add("p", { "data-line": "3" }, document.content, "Before and after.");
      const other = document.add("div", { ...attributes });
      const excluded = document.add("figure", { class: "myst-diagram-figure" }, other);
      document.add("div", { class: "myst-diagram", "data-render-state": "error" }, excluded);
      const own = hasOwn ? diagram("error").figure : undefined;
      marker("end");

      comments.setThreads([thread({ name: "B" })]);

      // A diagram that fails to draw has its badge after it: the badge shows which diagram rank 1 is.
      assert.equal(badges().length, 1, label);
      if (own) assert.equal(before(badges()[0]!), own, label);
      else assert.equal(badges()[0]!.parentNode, paragraph, label);
    }
  }
});
