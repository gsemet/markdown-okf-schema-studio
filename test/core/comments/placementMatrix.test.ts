/**
 * CR 653: the permanent matrix of where a start marker goes. `placementMatrix.cases.json` lists, for each
 * kind of line, the first, a middle and the last word of a passage, with the document the planner writes.
 * For each word, LF and CRLF, the test checks that the planner writes exactly that document, that Studio
 * reads the passage starting on the selected word, and that every reader of the lock files shows the same
 * page with and without the markers (the markers' comments and the thread block set aside). A difference
 * is failed and printed with the case, the reader and both pages; an allowed one is listed in the case
 * with its reason, in `allowed`, keyed by a reader, by `raw` (the readers that know no MyST directive) or by
 * `docutils` (MyST-Parser's HTML and Sphinx, which only the Python part runs). The document is the written
 * text, the thread block `thread` and what follows it, `rest`: the same documents are read by the Python part
 * (`sphinx/tests/test_comment_placement_matrix.py`).
 */

import * as assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import MarkdownIt from "markdown-it";
import { marked } from "marked";

import { planNewThread, type NewThread } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { resolveStart } from "../../../src/core/comments/inFileStart";
import { planDelete } from "../../../src/core/comments/inFileThreads";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import { loadEngine, MYST_PARSE_OPTIONS } from "../../../src/core/render/mystEngine";
import { renderMyst } from "../../../src/core/render/mystRenderer";

interface MatrixCase {
  id: string;
  name: string;
  source: string;
  /** The passage the three words are taken from. */
  target: string;
  /** Readers (or `raw`) whose page may differ, and why. */
  allowed?: Record<string, string>;
  passes: Array<{ word: string; place: string; written: string; rest?: string }>;
}

const MATRIX = JSON.parse(readFileSync(path.join(__dirname, "../../../../test/core/comments/placementMatrix.cases.json"), "utf8")) as
  { thread: string; cases: MatrixCase[] };
const CASES = MATRIX.cases;
const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};
const EOLS: Array<[string, (text: string) => string]> = [["LF", (text) => text], ["CRLF", (text) => text.replace(/\n/gu, "\r\n")]];
const MARKERS = /<!--\s*COMMENT:[^\s:]+:(?:start|end|thread)\b[\s\S]*?-->/gu;

/** What a reader shows of a text, and whether it is one of those that know no MyST directive. */
interface Reader {
  name: string;
  raw: boolean;
  page: (text: string) => Promise<string> | string;
}

/** An HTML page compared as a reader's user sees it: the space between and inside tags does not count. */
const normalised = (html: string): string => html
  .replace(MARKERS, "")
  .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
  .replace(/\bmyst-(tab|tabpanel|radio-group|radio)-\d+/gu, "myst-$1")
  .replace(/\s+/gu, " ")
  .replace(/ ?(<\/?[a-z][^>]*>) ?/gu, "$1")
  .trim();

const READERS: Reader[] = [
  { name: "markdown-it commonmark", raw: true, page: (text) => normalised(new MarkdownIt("commonmark", { html: true }).render(text)) },
  { name: "markdown-it default", raw: true, page: (text) => normalised(new MarkdownIt({ html: true }).render(text)) },
  { name: "marked", raw: true, page: (text) => normalised(marked.parse(text, { async: false })) },
  {
    name: "myst-parser",
    raw: false,
    page: async (text) => {
      const tree = (await loadEngine()).mystParse(text, MYST_PARSE_OPTIONS);
      return JSON.stringify(cleaned(tree as unknown as Node), (key, value: unknown) => key === "position" ? undefined : value);
    },
  },
  {
    name: "studio",
    raw: false,
    page: async (text) => normalised((await renderMyst(text)).html
      .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")),
  },
];

interface Node {
  type?: string;
  value?: string;
  children?: Node[];
  [key: string]: unknown;
}

/** A raw directive text without the markers and with its line breaks as spaces. */
const bare = (text: string): string => text.replace(MARKERS, "").replace(/\s+/gu, " ").trim();

/** The tree of the parser without positions, without the markers' `html` nodes, and with the text around them joined. */
function cleaned(node: Node): unknown {
  const { position: _position, children, value, ...held } = node as Node & { position?: unknown };
  // A directive keeps its raw body: the markers and the line breaks in it are no content.
  const rest: Record<string, unknown> = typeof value === "string" ? { ...held, value: node.type === "mystDirective" ? bare(value) : value } : held;
  if (typeof rest.args === "string") rest.args = bare(rest.args);
  if (!children) return rest;
  const kept: Node[] = [];
  for (const child of children) {
    // A marker is no content, and the parser can read it with the raw HTML block that follows it as one node.
    if (child.type === "html" && /<!--\s*COMMENT:/u.test(child.value ?? "")) {
      const rest = (child.value ?? "").replace(MARKERS, "").trim();
      if (rest === "") continue;
      kept.push({ ...child, value: rest });
      continue;
    }
    const previous = kept.at(-1);
    if (child.type === "text" && previous?.type === "text") previous.value = (previous.value ?? "") + (child.value ?? "");
    else kept.push({ ...child });
  }
  const tidy = (text: string): string => text.replace(/\s+/gu, " ");
  return {
    ...rest,
    children: kept.map((child) => child.type === "text" ? { ...child, value: tidy(child.value ?? "").trim() } : cleaned(child))
      .filter((child) => !(child as Node).type || (child as Node).value !== ""),
  };
}

/** The part of a document that holds the text: the thread block, written after it, and what follows it are cut. */
const withoutBlock = (text: string): string => text.replace(/\r?\n<!-- COMMENT:t_1:thread[\s\S]*$/u, "");

/** The keys a case's `allowed` may use: a reader of the JavaScript part, `raw`, or `docutils` (the Python part). */
const ALLOWED_KEYS = new Set(["raw", "docutils", ...READERS.map((reader) => reader.name)]);

test("every allowed difference of the case list names a reader and gives its reason", () => {
  for (const row of CASES) {
    for (const [key, reason] of Object.entries(row.allowed ?? {})) {
      assert.ok(ALLOWED_KEYS.has(key), `${row.id}: unknown reader ${key}`);
      assert.ok(reason.length > 20, `${row.id}: ${key} has no reason`);
    }
  }
});

for (const [eol, convert] of EOLS) {
  for (const row of CASES) {
    for (const pass of row.passes) {
      /** @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4 */
      test(`matrix, ${row.id}: "${pass.word}" is a ${pass.place} start (${eol})`, async () => {
        const source = convert(row.source);
        // A passage that spans lines (a selection from a title into a body) takes the line ending of the document.
        const [target, word] = [convert(row.target), convert(pass.word)];
        const start = source.indexOf(target) + target.indexOf(word);
        const placed = await planNewThread(source, { kind: "offsets", start, end: start + word.length }, THREAD);
        assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
        const after = applyTextEdits(source, placed.edits);
        assert.equal(withoutBlock(after), convert(pass.written));
        // The thread block and what follows it are the ones the Python part reads.
        assert.equal(after.slice(withoutBlock(after).length).replace(/^\r?\n/u, ""), convert(MATRIX.thread + (pass.rest ?? "")));
        // Studio reads the passage starting on the selected word (a whole block starts at its first line).
        const thread = (await readThreadSource(after)).threads.find((one) => one.id === "t_1");
        assert.ok(thread && !thread.reason, `the thread reads back: ${thread?.reason}`);
        if (pass.place !== "R4") {
          const at = resolveStart(after, thread);
          assert.ok(at !== undefined);
          assert.equal(after.slice(at, at + pass.word.length), pass.word);
        }
        const differences: string[] = [];
        for (const reader of READERS) {
          const allowed = row.allowed?.[reader.name] ?? (reader.raw ? row.allowed?.raw : undefined);
          const [with_, without] = [await reader.page(after), await reader.page(source)];
          if (allowed === undefined && with_ !== without) {
            differences.push(`${row.id}, ${pass.word}, ${reader.name}:\nwith markers:  ${with_}\nwithout markers: ${without}`);
          }
        }
        assert.deepEqual(differences, [], differences.join("\n"));
        // Deleting the thread gives the document back (the pipes a table gains apart).
        const deleted = applyTextEdits(after, planDelete(after, thread));
        if (!/^\|/u.test(pass.written) || /^\|/u.test(row.source)) assert.equal(deleted, source);
      });
    }
  }
}
