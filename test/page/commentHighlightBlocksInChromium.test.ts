/**
 * The highlight of an anchored thread in every kind of block (CR 570), in Chromium on the real
 * preview: a Markdown text with a thread block and its two markers is rendered, the page shows the
 * threads the host would post, and the test reads which words are highlighted and what pressing the
 * highlight opens. One test per block type, and the two sources an owner reported as not highlighted.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const start = (id: string): string => `<!-- COMMENT:${id}:start -->`;
const end = (id: string): string => `<!-- COMMENT:${id}:end -->`;
/** `words` between the two markers of thread `id`. */
const around = (id: string, words: string): string => `${start(id)}${words}${end(id)}`;
/** The thread block of `id`, with one message of `body`. */
const thread = (id: string, body: string): string => `<!-- COMMENT:${id}:thread\n`
  + `<comment id="c_${id}" name="Ada" date="2026-12-09T09:29:45.615Z">\n${body}\n</comment>\n-->\n`;

interface Shown {
  marks: Array<{ id: string; text: string; tag: string; parent: string; background: string }>;
  badges: number;
  orphans: number;
}

/** The page shows the threads of `source` as the host posts them, and reports what is drawn. */
async function showThreads(page: Page, source: string): Promise<Shown> {
  const ready = (await page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted))
    .find((message) => message.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewComments", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
    threads: await postedDocumentThreads(source),
  });
  await page.waitForSelector("mark[data-okf-comment-thread]", { timeout: TIMEOUT_MS });
  await drawn(page);
  return page.evaluate(() => ({
    marks: [...document.querySelectorAll<HTMLElement>("mark[data-okf-comment-thread]")].map((mark) => ({
      id: mark.dataset.okfCommentThread!,
      text: mark.textContent!,
      tag: mark.tagName,
      parent: mark.parentElement!.tagName,
      background: getComputedStyle(mark).backgroundColor,
    })),
    badges: document.querySelectorAll("[data-okf-comment-badge]").length,
    orphans: document.querySelectorAll("[data-okf-comment-orphan]").length,
  }));
}

/** Presses the first highlight of thread `id` and returns the text of the popover that opens. */
async function pressed(page: Page, id: string): Promise<string> {
  await page.click(`mark[data-okf-comment-thread=${id}]`, { timeout: TIMEOUT_MS });
  await page.waitForFunction(() => {
    const popover = document.querySelector("[data-okf-comment-popover]");
    return popover !== null && popover.getBoundingClientRect().height > 0;
  }, undefined, { timeout: TIMEOUT_MS });
  const text = await page.evaluate(() => document.querySelector("[data-okf-comment-popover]")!.textContent!);
  // Close it: an open popover can cover the next highlight.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("[data-okf-comment-popover]") === null, undefined, { timeout: TIMEOUT_MS });
  return text;
}

/**
 * Renders `source`, then checks that the highlights are exactly `expected` (the words and the tag of
 * the block that holds each), that no badge or orphan entry stands in for one, and that pressing the
 * highlight of each thread opens that thread's popover.
 */
async function assertHighlighted(
  t: Parameters<typeof launch>[0],
  source: string,
  expected: Array<{ id: string; text: string; parent: string; body: string }>,
): Promise<void> {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(source));
    const shown = await showThreads(page, source);
    assert.deepEqual(shown.marks.map((mark) => ({ id: mark.id, text: mark.text, parent: mark.parent })),
      expected.map(({ id, text, parent }) => ({ id, text, parent })), JSON.stringify(shown));
    assert.equal(shown.badges, 0, "no badge stands in for a highlight");
    assert.equal(shown.orphans, 0, "no thread is listed as orphaned");
    for (const mark of shown.marks) {
      assert.notEqual(mark.background, "rgba(0, 0, 0, 0)", `the highlight of "${mark.text}" is painted`);
    }
    for (const { id, body } of expected) {
      assert.match(await pressed(page, id), new RegExp(body, "u"), `pressing the highlight of ${id} opens its thread`);
    }
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the words between two markers inside a heading are highlighted and open their thread", { timeout: 120_000 }, async (t) => {
  await assertHighlighted(t,
    `## Decisions\n\n### Daemon ${around("t_1", "per user")} design\n\n${thread("t_1", "About the heading.")}\nText.\n`,
    [{ id: "t_1", text: "per user", parent: "H3", body: "About the heading" }]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the words of a heading that starts with a number are highlighted and open their thread", { timeout: 120_000 }, async (t) => {
  await assertHighlighted(t,
    `## Decisions\n\n### D01. ${around("t_1", "One daemon per user, thin clients around it")}\n\n${thread("t_1", "About D01.")}\nText.\n`,
    [{ id: "t_1", text: "One daemon per user, thin clients around it", parent: "H3", body: "About D01" }]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the words of a paragraph that opens with bold text are highlighted and open their thread", { timeout: 120_000 }, async (t) => {
  await assertHighlighted(t,
    `**Why.** Sign-in.\n\n**Rejected.** A ${around("t_1", "self-contained CLI")} per call.\n\n${thread("t_1", "About the CLI.")}\nText.\n`,
    [{ id: "t_1", text: "self-contained CLI", parent: "P", body: "About the CLI" }]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the words of a list item are highlighted and open their thread, also after a bold lead", { timeout: 120_000 }, async (t) => {
  await assertHighlighted(t,
    `- First\n- Second ${around("t_1", "item words")} here\n- **Rejected.** A ${around("t_2", "plain CLI")} per call\n\n`
    + `${thread("t_1", "About the item.")}\n${thread("t_2", "About the bold lead item.")}`,
    [
      { id: "t_1", text: "item words", parent: "P", body: "About the item" },
      { id: "t_2", text: "plain CLI", parent: "P", body: "About the bold lead item" },
    ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the words of a table cell are highlighted and open their thread, also after a bold lead", { timeout: 120_000 }, async (t) => {
  await assertHighlighted(t,
    `| Step | Time |\n| --- | --- |\n| Back ${around("t_1", "end")} done | 120 ms |\n`
    + `| **Front.** A ${around("t_2", "late step")} | 80 ms |\n\n${thread("t_1", "About the cell.")}\n${thread("t_2", "About the bold cell.")}`,
    [
      { id: "t_1", text: "end", parent: "TD", body: "About the cell" },
      { id: "t_2", text: "late step", parent: "TD", body: "About the bold cell" },
    ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the words of a quote are highlighted and open their thread, also after a bold lead", { timeout: 120_000 }, async (t) => {
  await assertHighlighted(t,
    `> Quoted ${around("t_1", "some words")} here\n>\n> **Rejected.** A ${around("t_2", "quoted CLI")} per call\n\n`
    + `${thread("t_1", "About the quote.")}\n${thread("t_2", "About the bold quote.")}`,
    [
      { id: "t_1", text: "some words", parent: "P", body: "About the quote" },
      { id: "t_2", text: "quoted CLI", parent: "P", body: "About the bold quote" },
    ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("a definition term, a note line, a link text and a heading link are highlighted and open their thread",
  { timeout: 240_000 }, async (t) => {
    const rows: Array<[source: string, parent: string]> = [
      [`Term ${around("t_1", "words")}\n: The definition\n\n${thread("t_1", "About it.")}`, "DT"],
      [`:::{note}\nA line ${around("t_1", "of words")} here\n:::\n\n${thread("t_1", "About it.")}`, "P"],
      [`See [the ${around("t_1", "docs page")} here](b.md) now.\n\n${thread("t_1", "About it.")}`, "A"],
      [`### D01. [${around("t_1", "Docs")}](b.md)\n\n${thread("t_1", "About it.")}`, "A"],
    ];
    for (const [source, parent] of rows) {
      const words = /<!-- COMMENT:t_1:start -->(.*?)<!-- COMMENT:t_1:end -->/u.exec(source)![1]!;
      await assertHighlighted(t, source, [{ id: "t_1", text: words, parent, body: "About it" }]);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the two reported sources, with their thread blocks as written, are highlighted on the words between the markers",
  { timeout: 120_000 }, async (t) => {
    // A heading that starts with a number, and a paragraph that opens with bold text, of one document.
    const source = `---
title: Router design
---

# Router

The daemon is the only one that talks to the
outside.

## Decisions

### D01. <!-- COMMENT:t_d8ea1760:start -->One daemon per user, thin clients around it<!-- COMMENT:t_d8ea1760:end -->

<!-- COMMENT:t_d8ea1760:thread
<comment id="c_2ffadf12" name="az02065" date="2026-12-09T09:29:45.615Z">
that means this is a central point of failure, and if i disconnect, all remote client cannot use mcp tool anymore.
</comment>
-->

**Decision.** A background process per user owns the state: connections, tokens, catalog, skills.

**Why.** Sign-in sessions, upstream connections and stdio servers must outlive a single command.
A token refresh must happen in one place, or two processes race and one invalidates the other.
Starting on demand covers machines with no service manager.

**Rejected.** A <!-- COMMENT:t_34822abe:start -->self-contained CLI<!-- COMMENT:t_34822abe:end --> per call: it pays connection and sign-in checks on every call and needs file locks around every secret.

<!-- COMMENT:t_34822abe:thread
<comment id="c_dd9e2763" name="az02065" date="2026-12-09T09:31:47.900Z">
ok
</comment>
-->

Serves \`AGT-01\`, \`AUT-10\`, \`CON-02\`, \`UI-06\`.

### D02. Two agent interfaces with the same capabilities

**Decision.** The router offers a CLI and an MCP endpoint.
`;
    for (const text of [source, source.replace(/\n/gu, "\r\n")]) {
      await assertHighlighted(t, text, [
        { id: "t_d8ea1760", text: "One daemon per user, thin clients around it", parent: "H3", body: "central point of failure" },
        { id: "t_34822abe", text: "self-contained CLI", parent: "P", body: "ok" },
      ]);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("the highlight of a thread is painted on every preview theme", { timeout: 240_000 }, async (t) => {
  const source = `### D01. ${around("t_1", "One daemon")}\n\n${thread("t_1", "About D01.")}\nText.\n`;
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const mode of ["dark", "white", "cream"]) {
      const page = await openPage(browser, await buildPage(source));
      await page.evaluate((mode) => document.documentElement.setAttribute("data-sphinx-preview-theme-mode", mode), mode);
      await showThreads(page, source);
      // The colour the highlight is drawn in differs from the page background: seen on the screen, not only computed.
      const box = await page.evaluate(() => {
        const { x, y } = document.querySelector("mark[data-okf-comment-thread]")!.getBoundingClientRect();
        return { x: x + 1, y: y + 1 };
      });
      const highlight = await pixelAt(page, box.x, box.y);
      const background = await pixelAt(page, 790, 590);
      const distance = Math.max(...highlight.map((channel, index) => Math.abs(channel - background[index]!)));
      assert.ok(distance >= 40, `${mode}: the highlight ${highlight.join(",")} must differ from the page ${background.join(",")}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

/** The red, green and blue of the screen pixel at (x, y) of the page. */
async function pixelAt(page: Page, x: number, y: number): Promise<number[]> {
  const shot = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, shot.toString("base64"));
}
