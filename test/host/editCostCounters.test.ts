/**
 * What an edit of a long document costs the host (CR-632), counted: the page parses, the full plans
 * and the whole page texts put together, through the shipped session (`showPreview`). The documents are
 * rendered by chunks, with a heading, a paragraph and a list per section (three blocks each).
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fullPlanCount, parsedPageCount, wholePageBuiltCount } from "../../src/core/preview/contentPatch";
import { closeHost, type HostSession, openPreview } from "./hostHarness";

const FILLER = "Words that make the paragraph long enough for the document to be rendered by chunks. ";

/** A document of `blocks` blocks (three per section); `tag` keeps its chunks out of the other tests' cache. */
function documentOfBlocks(blocks: number, tag: string, front = ""): { text: string; edited: string; math: string } {
  const sectionCount = Math.ceil(blocks / 3);
  const parts = (word: string, extra: string): string => Array.from({ length: sectionCount }, (_, index) => [
    `## Heading ${tag} ${index}`,
    "",
    `${FILLER.repeat(3)}${index === Math.floor(sectionCount / 2) ? word : "Plain"} ${tag} ${index}.`,
    "",
    `- item ${tag} ${index}`,
    "",
  ].join("\n")).join("\n") + extra;
  return { text: `${front}${parts("Before", "")}`, edited: `${front}${parts("After", "")}`, math: `${front}${parts("Before", "\nA formula $x^2$ at the end.\n")}` };
}

async function readyPreview(t: TestContext, text: string): Promise<{ host: HostSession; opened: number }> {
  const before = parsedPageCount();
  const host = await openPreview(t.mock.timers, text);
  t.after(() => closeHost(t.mock.timers));
  await host.ready();
  await host.settle();
  return { host, opened: parsedPageCount() - before };
}

/** Types `text`, lets the render run, and returns what the show of the render cost. */
async function edit(host: HostSession, text: string): Promise<{
  parsed: number;
  plans: number;
  built: number;
  patch: Record<string, unknown> | undefined;
  loaded: boolean;
}> {
  const parsed = parsedPageCount();
  const plans = fullPlanCount();
  const built = wholePageBuiltCount();
  const from = host.posted.length;
  const assignments = host.assignments.length;
  host.type(text);
  host.tick(40);
  await host.until(
    () => host.postedSince(from, "previewContentPatch").length > 0 || host.assignments.length > assignments,
    "the patch or the load of the page",
  );
  await host.settle();
  return {
    parsed: parsedPageCount() - parsed,
    plans: fullPlanCount() - plans,
    built: wholePageBuiltCount() - built,
    patch: host.postedSince(from, "previewContentPatch")[0],
    loaded: host.assignments.length > assignments,
  };
}

type Cost = Awaited<ReturnType<typeof edit>>;

/** What the one-word edit of a document of `blocks` blocks costs, after the first render and the ready report. */
async function oneWordEdit(t: TestContext, blocks: number): Promise<{ cost: Cost; opened: number; host: HostSession }> {
  const { text, edited } = documentOfBlocks(blocks, `w${blocks}`);
  const { host, opened } = await readyPreview(t, text);
  const cost = await edit(host, edited);
  assert.ok(cost.patch?.delta, "the edit is a delta");
  assert.equal(cost.loaded, false, "no document is loaded");
  return { cost, opened, host };
}

// Each counter has its own test: each one fails alone when its guarantee is lost.
for (const blocks of [250, 1000]) {
  // @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
  test(`a one-word edit of a long document of ${blocks} blocks parses no page`, async (t) => {
    const { cost, opened } = await oneWordEdit(t, blocks);
    assert.equal(opened, 1, "the first render parses the page once, every chunk being new");
    assert.equal(cost.parsed, 0, "no page parse: the unchanged chunks come from the cache, the plan reads the parts");
  });

  // @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
  test(`a one-word edit of a long document of ${blocks} blocks runs no full plan`, async (t) => {
    const { cost } = await oneWordEdit(t, blocks);
    assert.equal(cost.plans, 0, "the delta is planned first: no full plan");
  });

  // @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
  test(`a one-word edit of a long document of ${blocks} blocks puts no whole page text together`, async (t) => {
    const { cost } = await oneWordEdit(t, blocks);
    assert.equal(cost.built, 0, "no whole page text is put together");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
test("an edit with no delta runs the full plan once", async (t) => {
  const { text, math } = documentOfBlocks(250, "w250");
  const { host } = await readyPreview(t, text);
  // Without a delta the full plan runs, once: here the first formula changes the shell of the page.
  const shell = await edit(host, math);
  assert.equal(shell.patch, undefined, "a first formula changes the shell: the page is loaded");
  assert.equal(shell.plans, 1, "the full plan runs once, because there is no delta");
  assert.ok(shell.loaded);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-002#S6
test("a frontmatter edit of a long document is shown with no page parse", async (t) => {
  const front = (title: string): string => `---\ntitle: ${title}\n---\n\n`;
  const { text } = documentOfBlocks(250, "fm", front("One"));
  const { host } = await readyPreview(t, text);
  const { text: next } = documentOfBlocks(250, "fm", front("Two"));
  const cost = await edit(host, next);
  host.tick(400);
  await host.settle();
  assert.equal(cost.parsed, 0, "the table is replaced in the record's parts, the page is not parsed");
});
