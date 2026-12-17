/**
 * What the edit that follows a comment posts to the page (CR-632), counted in characters of
 * `previewContentPatch`: after a comment the page took in place, the host still knows the page, so the
 * next edit is a delta as small as the edit of a document that never had a comment. The documents are
 * rendered by chunks, with a heading, a paragraph and a list per section (three blocks each); the comment
 * and the edit are in chunks far apart.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { closeHost, type HostSession, openPreview } from "./hostHarness";

/** The lines of a section: a heading, then nine paragraphs of three lines, each one followed by a blank line (ten blocks, 38 lines). */
const SECTION_LINES = 38;

/**
 * A document of `blocks` blocks (ten per section) with a heading every 38 lines, so that the chunks are cut at
 * headings: lines a comment adds to a chunk do not move the cuts. `tag` keeps its chunks out of the other
 * tests' cache; `word` stands in the paragraph the edit changes.
 */
function documentOf(blocks: number, tag: string, word: string): string {
  const sectionCount = Math.ceil(blocks / 10);
  const edited = Math.floor(sectionCount * 0.75);
  return Array.from({ length: sectionCount }, (_, section) => [
    `## Heading ${tag} ${section}`,
    "",
    ...Array.from({ length: 9 }, (_item, index) => [
      `${section === edited && index === 4 ? word : "Plain"} paragraph ${tag} ${section} ${index}, with words that make`,
      "the document long enough to be rendered by chunks, as the paragraphs of a real document do,",
      "and three lines long.",
      "",
    ]).flat(),
  ].join("\n") + "\n").join("");
}

/** The line (1-based) of the first line of the paragraph `index` of the section `section`. */
const paragraphLine = (section: number, index: number): number => section * SECTION_LINES + 3 + index * 4;

async function readyPreview(t: TestContext, text: string): Promise<HostSession> {
  const host = await openPreview(t.mock.timers, text);
  t.after(() => closeHost(t.mock.timers));
  await host.ready();
  await host.settle();
  host.enableHostEdits();
  return host;
}

/** Types `text` and returns the characters of the patch the page is sent for it (the load of the page counts as the whole text). */
async function typed(host: HostSession, text: string): Promise<{ characters: number; delta: boolean; loaded: boolean }> {
  const from = host.posted.length;
  const assignments = host.assignments.length;
  host.type(text);
  host.tick(40);
  await host.until(
    () => host.postedSince(from, "previewContentPatch").length > 0 || host.assignments.length > assignments,
    "the patch or the load of the page",
  );
  await host.settle();
  const patch = host.postedSince(from, "previewContentPatch")[0];
  return {
    characters: patch ? JSON.stringify(patch).length : text.length * 10,
    delta: Boolean(patch?.delta),
    loaded: host.assignments.length > assignments,
  };
}

/** The page takes in place the thread change the host just posted, as the page does. */
async function pageTakes(host: HostSession, from: number): Promise<void> {
  host.tick(40);
  await host.until(
    () => host.postedSince(from, "previewThreadChange").length > 0,
    `the thread change posted to the page (${JSON.stringify(host.postedSince(from, "previewCommentResult"))})`,
  );
  const change = host.postedSince(from, "previewThreadChange")[0]!;
  await host.fromPage({ type: "previewThreadChangeApplied", ...host.loadedIdentity(), newRevision: change.newRevision });
  await host.settle();
}

/** Characters posted by each case, to compare the sizes of the documents. */
const posted = new Map<string, number>();
/** The edit changes the paragraph of a section at three quarters of the document; the comment is far from it, before or after. */
const COMMENT_PLACES = { above: 0.1, below: 0.9 } as const;

for (const blocks of [250, 1000]) {
  // The guard: a plain one-word edit is a delta already, whatever the size of the document.
  // @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
  test(`a one-word edit of a document of ${blocks} blocks posts a delta`, async (t) => {
    const tag = `p${blocks}`;
    const host = await readyPreview(t, documentOf(blocks, tag, "Before"));
    const plain = await typed(host, documentOf(blocks, tag, "After"));
    assert.ok(plain.delta && !plain.loaded, "a plain edit is a delta");
    posted.set(`alone ${blocks}`, plain.characters);
  });

  for (const [place, where] of Object.entries(COMMENT_PLACES)) {
    // @tests_req SwRS-MDOKFSTUDIO-WORK-015#S16
    test(`the edit after a comment ${place} the edit, in a document of ${blocks} blocks, posts a delta as small as the edit alone`, async (t) => {
      const tag = `c${blocks}${place}`;
      const text = documentOf(blocks, tag, "Before");
      const host = await readyPreview(t, text);
      const from = host.posted.length;
      const loads = host.assignments.length;
      const line = paragraphLine(Math.floor(Math.ceil(blocks / 10) * where), 2);
      await host.fromPage({
        type: "previewCommentCreate", ...host.loadedIdentity(), selection: { kind: "block", line, endLine: line + 2 }, body: "A new thread",
      });
      await pageTakes(host, from);
      assert.equal(host.assignments.length, loads, "the comment loads no new document");
      const current = host.document.getText();
      assert.notEqual(current, text, "the comment is in the document");
      const edited = current.replace("Before", "After");
      assert.notEqual(edited, current);
      const afterComment = await typed(host, edited);
      assert.ok(afterComment.delta && !afterComment.loaded, "the edit after a comment is a delta");
      const alone = posted.get(`alone ${blocks}`);
      assert.ok(alone !== undefined, "the edit alone was measured first");
      assert.ok(
        afterComment.characters <= alone * 1.1,
        `the edit after a comment posts ${afterComment.characters} characters, the edit alone ${alone}`,
      );
      posted.set(`${place} ${blocks}`, afterComment.characters);
    });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S16
test("the characters posted do not grow with the size of the document: 250 and 1,000 blocks, within 10 %", () => {
  for (const kind of ["alone", ...Object.keys(COMMENT_PLACES)]) {
    const [small, large] = [posted.get(`${kind} 250`), posted.get(`${kind} 1000`)];
    assert.ok(small !== undefined && large !== undefined, `${kind}: both sizes were measured`);
    assert.ok(large <= small * 1.1 && small <= large * 1.1, `${kind}: ${small} characters at 250 blocks, ${large} at 1,000`);
  }
});
