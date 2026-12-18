/**
 * The grips of a comment on text (CR 629), in Chromium on the real preview: when they show, which
 * threads have them, and that they change nothing of the text of the block.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Browser, Page } from "playwright-core";

import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { around, grips, pageWithThreads, postThreads, thread } from "./textGripsPage";

const PARAGRAPH = `Alpha ${around("t_1", "beta gamma delta")} epsilon.\n\n${thread("t_1", "About the middle.")}`;

/** Runs `body` on a page of `source`, with the threads shown; skipped when no Chromium starts. */
export async function withPage(t: TestContext, source: string, body: (page: Page, browser: Browser) => Promise<void>): Promise<void> {
  const browser = await launch(t);
  if (!browser) return;
  try {
    await body(await pageWithThreads(browser, source), browser);
  } finally {
    await browser.close();
  }
}

const countOf = async (page: Page): Promise<number> => (await grips(page)).length;
const textOf = (page: Page): Promise<string> => page.evaluate(() => document.querySelector("p[data-line]")!.textContent!);
const mark = "mark[data-okf-comment-thread=t_1]";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S1
test("the grips show on hover, on the open popover and on the keyboard focus, and the text does not change", { timeout: 120_000 }, async (t) => {
  await withPage(t, PARAGRAPH, async (page) => {
    const text = await textOf(page);
    assert.equal(await countOf(page), 0, "none at rest");
    await page.hover(mark);
    await drawn(page);
    assert.deepEqual((await grips(page)).map((grip) => grip.end).sort(), ["end", "start"], "two on hover of the highlight");
    assert.equal(await textOf(page), text);
    const [first] = await grips(page);
    await page.mouse.move(first!.x, first!.y);
    await drawn(page);
    assert.equal(await countOf(page), 2, "still there with the pointer on a grip");
    await page.mouse.move(700, 500);
    await drawn(page);
    assert.equal(await countOf(page), 0, "gone when the pointer leaves");
    await page.click(mark);
    await page.waitForSelector("[data-okf-comment-popover]", { timeout: TIMEOUT_MS });
    await page.mouse.move(700, 500);
    await drawn(page);
    assert.equal(await countOf(page), 2, "two while the popover is open");
    assert.equal(await textOf(page), text);
    await page.keyboard.press("Escape");
    await drawn(page);
    assert.equal(await countOf(page), 0, "none from the focus a mouse click left");
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    // The last input is a key: the focus is a keyboard focus.
    await page.keyboard.press("Shift");
    await page.focus(mark);
    await drawn(page);
    assert.equal(await countOf(page), 2, "two with the keyboard focus");
    assert.equal(await textOf(page), text);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await drawn(page);
    assert.equal(await countOf(page), 0, "gone when the focus leaves");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S1
test("no grip shows while the comments are hidden", { timeout: 120_000 }, async (t) => {
  await withPage(t, PARAGRAPH, async (page) => {
    await page.evaluate(() => document.documentElement.setAttribute("data-okf-show-comments", "false"));
    await page.hover("p[data-line]");
    await page.mouse.move(100, 100);
    await page.hover(mark, { force: true });
    await drawn(page);
    assert.equal(await countOf(page), 0);
  });
});

/** Which threads have grips: the thread `t_1` of `source`, hovered at its first highlight. */
async function gripsOf(t: TestContext, source: string, selector = mark): Promise<number | undefined> {
  const browser = await launch(t);
  if (!browser) return undefined;
  try {
    const page = await openPage(browser, await buildPage(source));
    await postThreads(page, source, false);
    await page.waitForTimeout(300);
    const target = await page.$(selector);
    if (!target) return -1;
    await target.hover({ force: true });
    await drawn(page);
    return await countOf(page);
  } finally {
    await browser.close();
  }
}

const note = (id: string): string => thread(id, "About it.");

const WITH_GRIPS: Array<[string, string]> = [
  ["a paragraph", `Alpha ${around("t_1", "beta gamma")} delta.\n\n${note("t_1")}`],
  ["a heading", `## Alpha ${around("t_1", "beta gamma")} delta\n\n${note("t_1")}`],
  ["a table cell", `| A | B |\n| --- | --- |\n| one ${around("t_1", "two three")} four | x |\n\n${note("t_1")}`],
  ["a list item", `- Alpha ${around("t_1", "beta gamma")} delta\n- Other\n\n${note("t_1")}`],
  ["the paragraph of a quote", `> Alpha ${around("t_1", "beta gamma")} delta\n\n${note("t_1")}`],
  ["the paragraph of a note", `:::{note}\nAlpha ${around("t_1", "beta gamma")} delta\n:::\n\n${note("t_1")}`],
  ["a comment that starts at the first character", `Intro.\n\n${start1()}\nAlpha beta${end1()} gamma.\n\n${note("t_1")}`],
  ["markers on their own lines around one paragraph", `${start1()}\nAlpha beta gamma.\n${end1()}\n\n${note("t_1")}`],
  ["markers on their own lines around one heading", `${start1()}\n## Alpha beta\n${end1()}\n\n${note("t_1")}`],
];
function start1(): string { return "<!-- COMMENT:t_1:start -->"; }
function end1(): string { return "<!-- COMMENT:t_1:end -->"; }

for (const [name, source] of WITH_GRIPS) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S3
  test(`a thread on ${name} has two grips`, { timeout: 120_000 }, async (t) => {
    const found = await gripsOf(t, source);
    if (found !== undefined) assert.equal(found, 2);
  });
}

test("a thread on a passage with text and an image has two grips", { timeout: 120_000 }, async (t) => {
  const source = `Alpha ${around("t_1", "beta ![pic](data:image/gif;base64,R0lGODlhAQABAAAAACw=) gamma")} delta.\n\n${note("t_1")}`;
  const found = await gripsOf(t, source);
  if (found !== undefined) assert.equal(found, 2);
});

const WITHOUT_GRIPS: Array<[string, string]> = [
  ["two blocks", `Alpha ${start1()}beta\n\ngamma${end1()} delta.\n\n${note("t_1")}`],
  ["two list items", `- Alpha ${start1()}beta\n- gamma${end1()} delta\n\n${note("t_1")}`],
  ["markers on their own lines around a list", `${start1()}\n- Alpha\n- Beta\n${end1()}\n\n${note("t_1")}`],
  ["an image alone", `${start1()}![pic](data:image/gif;base64,R0lGODlhAQABAAAAACw=)${end1()}\n\n${note("t_1")}`],
  ["a code block", `${start1()}\n\`\`\`text\ncode\n\`\`\`\n${end1()}\n\n${note("t_1")}`],
];

for (const [name, source] of WITHOUT_GRIPS) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S3
  test(`a thread on ${name} has no text grip`, { timeout: 120_000 }, async (t) => {
    const found = await gripsOf(t, source, "[data-okf-comment-thread=t_1]");
    if (found !== undefined) assert.ok(found <= 0, `${found} grips`);
  });
}
