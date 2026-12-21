/**
 * The highlight of a comment follows the pointer at every move of a drag of its edge grip (CR 651),
 * in Chromium on the real preview: the pointer moves 1 pixel at a time and the highlight is read after
 * every move. While the pointer goes outwards the edge never goes back and never passes the character
 * under the pointer. The grip under the pointer must not take the place of the text under it.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import { buildPage, drawn, launch, openPage } from "./chromiumPage";
import { around, grips, highlighted, postThreads, thread } from "./textGripsPage";

const WORDS = "Alpha beta gamma delta epsilon zeta eta theta iota kappa.";
const PASSAGE = "beta gamma";
const MOVES = 24;
const MARKS = "[data-okf-comment-thread=t_1]:not(pre)";
const CODE_TARGET = '<target kind="code" block="1" start="1:11" end="1:14">\nbeta\n</target>\n';
const CODE_LINE = "x = alpha beta gamma delta epsilon zeta eta theta iota kappa";

const line = `Alpha ${around("t_1", PASSAGE)} delta epsilon zeta eta theta iota kappa.`;
const TEXT_CASES: Array<[string, string]> = [
  ["a paragraph", `${line}\n\n${thread("t_1", "About it.")}`],
  ["a list item", `- First item.\n- ${line}\n\n${thread("t_1", "About it.")}`],
  ["a table cell", `| A | B |\n| --- | --- |\n| one | ${line} |\n\n${thread("t_1", "About it.")}`],
  ["a nested admonition", `::::{note}\n:::{warning}\n${line}\n:::\n::::\n\n${thread("t_1", "About it.")}`],
];
const CODE_SOURCE = `<!-- COMMENT:t_1:start -->\n\n\`\`\`python\n${CODE_LINE}\n\`\`\`\n\n<!-- COMMENT:t_1:end -->\n\n`
  + `<!-- COMMENT:t_1:thread\n${CODE_TARGET}<comment id="c_t_1" name="Ada" date="2026-12-09T09:29:45.615Z">\nAbout it.\n</comment>\n-->\n`;

interface Reading { text: string; left: number; right: number }

/** What the highlight of t_1 holds and where it begins and ends on the screen. */
const read = (page: Page): Promise<Reading> => page.evaluate((selector) => {
  const rects = [...document.querySelectorAll(selector)].flatMap((one) => [...one.getClientRects()]);
  const text = [...document.querySelectorAll(selector)].map((one) => one.textContent).join("");
  return { text, left: Math.min(...rects.map((rect) => rect.left)), right: Math.max(...rects.map((rect) => rect.right)) };
}, MARKS);

/** Counts the marks and grips the page adds, and the changes of the highlight, until `stop` is called. */
const watch = (page: Page): Promise<void> => page.evaluate(() => {
  const counts = { marks: 0, grips: 0 };
  (window as unknown as { __counts: typeof counts }).__counts = counts;
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        for (const one of [node, ...node.querySelectorAll("*")]) {
          if (one.matches("mark[data-okf-comment-thread]")) counts.marks += 1;
          if (one.matches("[data-okf-comment-text-grip], [data-okf-comment-grip]")) counts.grips += 1;
        }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
});

/** One drag of an edge, 1 pixel at a time, the highlight checked after every move. Returns the counts. */
async function drag(
  page: Page, t: TestContext, name: string, end: "start" | "end", gripSelector: string,
): Promise<{ changes: number; marks: number; grips: number }> {
  const all = await page.$$eval(gripSelector, (found, wanted) => found.map((one) => {
    const rect = one.getBoundingClientRect();
    return { end: one.getAttribute("data-okf-comment-text-grip") ?? one.getAttribute("data-okf-comment-grip"), x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }).filter((one) => one.end === wanted), end);
  assert.equal(all.length > 0, true, `${name}: a ${end} grip`);
  const grip = all[0]!;
  const sign = end === "end" ? 1 : -1;
  await watch(page);
  const first = await read(page);
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  let previous = first;
  let changes = 0;
  // The first wrong move is kept, the drag goes on so the counts are of all the moves; it fails after them.
  let wrong = "";
  const expect = (ok: boolean, message: string): void => { if (!ok && !wrong) wrong = message; };
  for (let step = 1; step <= MOVES; step += 1) {
    const x = grip.x + sign * step;
    await page.mouse.move(x, grip.y);
    await drawn(page);
    const now = await read(page);
    if (now.text !== previous.text) changes += 1;
    if (end === "end") {
      expect(now.right >= previous.right - 0.01, `${name}, end grip, move ${step}: the edge went back (${previous.text.length} to ${now.text.length} characters: "${now.text}")`);
      expect(now.right <= x + 10, `${name}, end grip, move ${step}: the edge passed the pointer ("${now.text}")`);
    } else {
      expect(now.left <= previous.left + 0.01, `${name}, start grip, move ${step}: the edge went back (${previous.text.length} to ${now.text.length} characters: "${now.text}")`);
      expect(now.left >= x - 10, `${name}, start grip, move ${step}: the edge passed the pointer ("${now.text}")`);
    }
    previous = now;
  }
  const added = await page.evaluate(() => (window as unknown as { __counts: { marks: number; grips: number } }).__counts);
  t.diagnostic(`${name}, ${end} grip, ${MOVES} moves: ${changes} changes of the highlight, ${added.marks} marks added, ${added.grips} grips added`);
  assert.equal(wrong, "");
  assert.ok(previous.text.length > first.text.length, `${name}, ${end} grip: the highlight grew`);
  // Escape drops the drag, so the next one starts from the stored passage.
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await drawn(page);
  assert.equal((await read(page)).text, first.text, `${name}: Escape puts the highlight back`);
  return { changes, ...added };
}

async function open(t: TestContext, source: string, body: (page: Page) => Promise<void>): Promise<void> {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(source));
    await postThreads(page, source);
    await body(page);
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S9
test("a drag of a grip of a comment on text follows the pointer at every 1 pixel move, for both grips, twice", { timeout: 300_000 }, async (t) => {
  for (const [name, source] of TEXT_CASES) {
    await open(t, source, async (page) => {
      for (const grabbed of ["end", "start"] as const) {
        for (const round of ["first", "second"]) {
          await page.hover(`mark[data-okf-comment-thread=t_1]`);
          await drawn(page);
          assert.equal((await grips(page)).length, 2, `${name}: grips shown`);
          assert.equal(await highlighted(page, "t_1"), PASSAGE);
          await drag(page, t, `${name}, ${round} drag`, grabbed, "[data-okf-comment-text-grip]");
        }
      }
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-061#S2
test("a drag of a grip of a comment on a code block follows the pointer at every 1 pixel move, for both grips, twice", { timeout: 300_000 }, async (t) => {
  await open(t, CODE_SOURCE, async (page) => {
    for (const grabbed of ["end", "start"] as const) {
      for (const round of ["first", "second"]) {
        // The popover of the thread shows the grips; one may still be open after the Escape of the last drag.
        if (await page.$("[data-okf-comment-grip]") === null) await page.click("pre [data-okf-comment-thread=t_1], pre[data-okf-comment-thread=t_1]");
        await page.waitForSelector("[data-okf-comment-grip]", { state: "attached" });
        await drag(page, t, `a code block, ${round} drag`, grabbed, "[data-okf-comment-grip]");
      }
    }
  });
});
