/**
 * A `+++` line (the MyST block break) inside a container renders as text; only a root-level one
 * stays a block break. None of these inputs may throw. A `{code-cell}`, which the parser also
 * returns as a `block`, shows no `+++` paragraph.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { findElements, hasClass, parseHtml, textContent } from "./dom";

async function paragraphs(source: string): Promise<string[]> {
  const { html } = await renderMyst(source);
  return findElements(parseHtml(html), (element) => element.tagName === "p")
    .map((element) => textContent(element).replace(/\s+/gu, " ").trim());
}

const CASES: ReadonlyArray<readonly [name: string, source: string, expected: readonly string[]]> = [
  ["a directive body", ":::{note}\na\n+++\nb\n:::", ["Note", "a", "+++", "b"]],
  ["a directive body with metadata", ":::{note}\na\n+++ {\"a\": 1}\nb\n:::", ["Note", "a", "+++ {\"a\": 1}", "b"]],
  ["a quote", "> +++", ["+++"]],
  ["a list item", "- +++", ["+++"]],
  ["an alert followed by a list item", "> [!NOTE]\n> a\n- +++", ["Note", "a", "+++"]],
  ["the end of an alert", "> [!NOTE]\n> a\n> +++", ["Note", "a", "+++"]],
];

for (const [name, source, expected] of CASES) {
  // @tests_req SwRS-MDOKFSTUDIO-MYST-030#S1
  test(`a +++ line in ${name} renders as text`, async () => {
    assert.deepEqual(await paragraphs(source), expected);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-030#S2
test("a +++ line at the root stays a block break", async () => {
  assert.deepEqual(await paragraphs("a\n\n+++\n\nb\n"), ["a", "b"]);
});

const CELL = "```{code-cell} python\nprint(1)\n```";

const prefixed = (first: string, next: string, text: string): string =>
  text.split("\n").map((line, index) => `${index === 0 ? first : next}${line}`).join("\n");

/** The paragraphs, code blocks and output notes of the page, in document order. */
async function shown(source: string): Promise<string[]> {
  const { html } = await renderMyst(source);
  return findElements(parseHtml(html), (element) =>
    element.tagName === "p" || element.tagName === "pre" || hasClass(element, "myst-code-cell-output"))
    .map((element) => hasClass(element, "myst-code-cell-output")
      ? "(output note)"
      : `${element.tagName}: ${textContent(element).replace(/\s+/gu, " ").trim()}`);
}

const SHOWN_CELL = ["pre: print(1)", "(output note)"] as const;

const CELL_CASES: ReadonlyArray<readonly [name: string, source: string, expected: readonly string[]]> = [
  ["at the root", CELL, SHOWN_CELL],
  ["in a note", `:::{note}\n${CELL}\n:::`, ["p: Note", ...SHOWN_CELL]],
  ["in a quote", prefixed("> ", "> ", CELL), SHOWN_CELL],
  ["in a list item", prefixed("- ", "  ", CELL), SHOWN_CELL],
  ["in a GitHub alert", `> [!NOTE]\n${prefixed("> ", "> ", CELL)}`, ["p: Note", ...SHOWN_CELL]],
  ["between context tags", `<context>\n\n${CELL}\n\n</context>`, ["p: <context>", ...SHOWN_CELL]],
  ["between context tags with no blank line", `<context>\n${CELL}\n</context>`, ["p: <context>", ...SHOWN_CELL]],
  ["after a +++ line at the root", `a\n\n+++\n\n${CELL}`, ["p: a", ...SHOWN_CELL]],
];

for (const [name, source, expected] of CELL_CASES) {
  // @tests_req SwRS-MDOKFSTUDIO-MYST-030#S1
  test(`a code cell ${name} shows its code and its output note, with no +++ paragraph`, async () => {
    assert.deepEqual(await shown(source), expected);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-030#S1
test("a +++ line written after a code cell in a note is the only +++ paragraph", async () => {
  assert.deepEqual(await shown(`:::{note}\n${CELL}\n+++\nb\n:::`), ["p: Note", ...SHOWN_CELL, "p: +++", "p: b"]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-030#S1
test("a written +++ line that names the kind of a code cell still renders as text", async () => {
  assert.deepEqual(await paragraphs(":::{note}\na\n+++ {\"kind\": \"notebook-code\"}\nb\n:::"),
    ["Note", "a", "+++ {\"kind\": \"notebook-code\"}", "b"]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-030#S1
test("a +++ line in the code of a cell stays in its code block", async () => {
  assert.deepEqual(await shown("```{code-cell} python\na = 1\n+++\nb = 2\n```"),
    ["pre: a = 1 +++ b = 2", "(output note)"]);
});
