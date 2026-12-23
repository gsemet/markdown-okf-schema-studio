/**
 * The cost of reading the threads of a Markdown source (CR 668): the whole document is scanned, and its
 * thread comments listed, as many times for many threads as for a few. The cost is counted in calls, not
 * in time. The second part checks that the scan and the comments shared between the threads change no
 * result.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { planMarkerRepair } from "../../../src/core/comments/inFileRepair";
import { readThreadSource, textBetween } from "../../../src/core/comments/inFileSource";
import * as threadComments from "../../../src/core/comments/inFileThreads";
import * as scans from "../../../src/core/mapping/rawCopyScan";

const S = (id: string): string => markerText(id, "start");
const E = (id: string): string => markerText(id, "end");

const block = (id: string): string => serializeThreadBlock(
  id,
  false,
  [{ id: `c_${id}`, author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
  "\n",
);

/** Thread `id` and the text it is on: paragraph `index` of the document. */
type Passage = (id: string, index: number) => string;

const IN_A_LINE: Passage = (id, index) => `Paragraph ${index} holds ${S(id)}some${E(id)} words.`;
const ABOVE_A_PARAGRAPH_LINE: Passage = (id, index) => `${S(id)}\nWord${E(id)} of paragraph ${index}.`;
const WHOLE_BLOCK: Passage = (id, index) => `${S(id)}\n\nWhole paragraph ${index}.\n\n${E(id)}`;

/** `count` passages, each with a thread, written in the places of `places` in turn, and their thread blocks. */
function manyThreads(tag: string, count: number, places: readonly Passage[] = [IN_A_LINE]): string {
  const ids = Array.from({ length: count }, (_, index) => `t_${tag}_${index}`);
  const passages = ids.map((id, index) => places[index % places.length]!(id, index));
  return `# ${tag}\n\n${passages.join("\n\n")}\n\n${ids.map(block).join("\n\n")}\n`;
}

/** The whole-document scans and comment listings `run` makes. */
async function work(t: TestContext, run: () => Promise<void>): Promise<{ scans: number; listings: number }> {
  const scan = t.mock.method(scans, "scanSource");
  const listing = t.mock.method(threadComments, "findThreadComments");
  await run();
  const counted = { scans: scan.mock.callCount(), listings: listing.mock.callCount() };
  t.mock.restoreAll();
  return counted;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S9
test("CR 668: one read scans the document and lists its comments as often for 40 threads as for 2", async (t) => {
  const read = (count: number) => work(t, async () => {
    const { threads } = await readThreadSource(manyThreads(`read${count}`, count));
    assert.equal(threads.length, count);
    assert.ok(threads.every((thread) => thread.retarget === "text"));
  });
  const few = await read(2);
  const many = await read(40);
  assert.ok(few.scans > 0 && few.listings > 0, "the reads are counted");
  assert.deepEqual(many, few);
});

// Only these three places: others in place, at the start of a heading for one, still cost a check per thread.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S2
test("CR 668: the marker repair scans and lists as often for 40 threads as for 2, markers in a line, above a paragraph line or around a whole block", async (t) => {
  const repair = async (count: number) => {
    const source = manyThreads(`repair${count}`, count, [IN_A_LINE, ABOVE_A_PARAGRAPH_LINE, WHOLE_BLOCK]);
    // The read of the source is counted by the test above: it is made and kept before the count.
    assert.equal((await readThreadSource(source)).threads.length, count);
    return work(t, async () => assert.deepEqual(await planMarkerRepair(source), []));
  };
  const few = await repair(2);
  const many = await repair(40);
  assert.ok(few.scans > 0 && few.listings > 0, "the repair is counted");
  assert.deepEqual(many, few);
});

/** A thread on a whole block: the markers alone on lines of their own around it. */
const around = (id: string, content: string): string => `${S(id)}\n\n${content}\n\n${E(id)}`;

/** Threads everywhere a marker can stand, with the `retarget` each one has. */
const PLACES: ReadonlyArray<readonly [id: string, retarget: string | undefined, content: string]> = [
  ["t_heading", "text", `## A ${S("t_heading")}heading${E("t_heading")} title`],
  ["t_paragraph", "text", `Some ${S("t_paragraph")}paragraph${E("t_paragraph")} words.`],
  ["t_item", "text", `- ${S("t_item")}item${E("t_item")} one\n- two`],
  ["t_cell", "text", `| Name | Value |\n| --- | --- |\n| ${S("t_cell")}cell${E("t_cell")} | 2 |`],
  ["t_footnote", "text", `Note.[^1]\n\n[^1]: A ${S("t_footnote")}footnote${E("t_footnote")} body.`],
  ["t_titled", "text", `:::{admonition} A ${S("t_titled")}titled${E("t_titled")} box\nBody.\n:::`],
  ["t_whole", "text", around("t_whole", "A whole paragraph.")],
  ["t_two", "content", around("t_two", "First of two.\n\nSecond of two.")],
  ["t_code", "codeBlock", around("t_code", "```ts\nconst a = 1;\n```")],
  ["t_inner", "innerCodeBlock", `:::{note}\n${around("t_inner", "```ts\nconst b = 2;\n```")}\n:::`],
  ["t_picture", "text", around("t_picture", "![A picture](picture.png)")],
  ["t_first", "text", `Over ${S("t_first")}one ${S("t_second")}two${E("t_first")} three${E("t_second")} four.`],
  ["t_second", "text", ""],
  // Invalid threads: a lost end marker, an end before its start, a block that cannot be read.
  ["t_lost", undefined, `A ${S("t_lost")}lost end.`],
  ["t_reversed", undefined, `A ${E("t_reversed")}reversed${S("t_reversed")} pair.`],
  ["t_bad", undefined, `Bad ${S("t_bad")}date${E("t_bad")} here.`],
];

function everywhere(eol: string, frontMatter: boolean): string {
  const contents = PLACES.map(([, , content]) => content).filter(Boolean);
  const blocks = PLACES.map(([id]) => id === "t_bad" ? block(id).replace("2026-12-03", "2026-13-45") : block(id));
  const body = `${[...contents, ...blocks].join("\n\n")}\n`;
  return `${frontMatter ? "---\ntitle: Threads\n---\n\n" : ""}${body}`.replaceAll("\n", eol);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S8
test("CR 668: the scan and the comments shared between the threads of a read change no result", async () => {
  for (const [name, eol] of [["LF", "\n"], ["CRLF", "\r\n"], ["CR", "\r"]] as const) {
    for (const frontMatter of [false, true]) {
      const label = `${name}${frontMatter ? " with front matter" : ""}`;
      const source = everywhere(eol, frontMatter);
      const { threads } = await readThreadSource(source);
      assert.deepEqual(
        Object.fromEntries(threads.map((thread) => [thread.id, thread.retarget])),
        Object.fromEntries(PLACES.map(([id, retarget]) => [id, retarget])),
        label,
      );
      const shared = {
        scan: scans.scanSource(source),
        comments: new Map(threadComments.findThreadComments(source).map((comment) => [comment.start, comment])),
      };
      let held = 0;
      for (const thread of threads) {
        const alone = textBetween(source, thread);
        assert.equal(textBetween(source, thread, shared), alone, `${label}: ${thread.id}`);
        if (alone !== undefined) held += 1;
      }
      assert.ok(held > 8, `${label}: ${held} threads hold the text of one block`);
    }
  }
});
