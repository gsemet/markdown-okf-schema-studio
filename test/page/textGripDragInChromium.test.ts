/**
 * Dragging a grip of a comment on text (CR 629), in Chromium on the real preview: the limits of the
 * drag, the one message of the release, the refusals and the timeout, the answer that changes
 * nothing, and the read-only Studio.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import type { CommentSelection } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { resolveStart } from "../../src/core/comments/inFileStart";
import { planTextMove } from "../../src/core/comments/inFileTextMove";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { around, boundary, dragGrip, grips, highlighted, hostSays, postThreads, posted, thread } from "./textGripsPage";

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
const mark = "mark[data-okf-comment-thread=t_1]";
const BLOCK = "p[data-line='3']";
const PASSAGE = "beta gamma delta";
const SOURCE = `Intro words.\n\nAlpha ${around("t_1", PASSAGE)} epsilon.\n\nTail words.\n\n${thread("t_1", "About the middle.")}`;
const TEXT = "Alpha beta gamma delta epsilon.";
const BAD = "The comment cannot be placed here.";

/** Runs `body` on a page of `source` with its threads shown. */
async function withSource(t: TestContext, source: string, body: (page: Page) => Promise<void>, before?: (page: Page) => Promise<void>): Promise<void> {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(source), before);
    await postThreads(page, source);
    await body(page);
  } finally {
    await browser.close();
  }
}

/** Hovers the highlight so its grips show. */
async function hover(page: Page, selector = mark): Promise<void> {
  await page.hover(selector);
  await drawn(page);
}

/** The words the highlight holds after a drag of `end` to `to`, the button still down. */
async function draggedTo(page: Page, end: "start" | "end", to: { x: number; y: number }): Promise<string> {
  await hover(page);
  await dragGrip(page, end, to, false);
  const shown = await highlighted(page, "t_1");
  // Escape drops the drag: nothing is sent and the next one starts from the stored passage.
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await drawn(page);
  return shown;
}

/** What the page posted of a retarget, then answered ok so the next drag starts from a quiet page. */
const retargets = (page: Page) => posted(page, "previewCommentRetarget");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S4
test("an edge stops at the limit of its block, on both sides and for both edges, with no swap", { timeout: 120_000 }, async (t) => {
  await withSource(t, SOURCE, async (page) => {
    const length = TEXT.length;
    const before = await boundary(page, BLOCK, 0);
    const past = await boundary(page, BLOCK, length);
    // Before the first character, and past the last one.
    assert.equal(await draggedTo(page, "start", { x: before.x - 30, y: before.y }), "Alpha beta gamma delta");
    assert.equal(await draggedTo(page, "end", { x: past.x + 300, y: past.y }), "beta gamma delta epsilon.");
    // In another block, above and below.
    const above = await boundary(page, "p[data-line='1']", 3);
    const below = await boundary(page, "p[data-line='5']", 3);
    assert.equal(await draggedTo(page, "start", above), "Alpha beta gamma delta");
    assert.equal(await draggedTo(page, "end", below), "beta gamma delta epsilon.");
    // Past the other edge: one visible character is left.
    assert.equal(await draggedTo(page, "start", { x: past.x + 300, y: past.y }), "a");
    assert.equal(await draggedTo(page, "end", { x: before.x - 30, y: before.y }), "b");
    assert.equal(await page.evaluate(() => document.querySelector("[data-okf-comment-popover]")), null, "no alert, no popover");
    assert.deepEqual(await retargets(page), [], "nothing is sent by a drag that is cancelled by the page");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S4
test("an edge dragged into another cell of the table stops at the limit of its own cell", { timeout: 120_000 }, async (t) => {
  const source = `| A | B | C |\n| --- | --- | --- |\n| one | x ${around("t_1", "two three")} four | five |\n\n${thread("t_1", "About the cell.")}`;
  await withSource(t, source, async (page) => {
    const left = await boundary(page, "td:nth-child(1)", 1);
    const right = await boundary(page, "td:nth-child(3)", 2);
    assert.equal(await draggedTo(page, "start", left), "x two three");
    assert.equal(await draggedTo(page, "end", right), "two three four");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S4
test("the other edge behind spaces, a zero-width character or an image leaves one visible character", { timeout: 120_000 }, async (t) => {
  const cases: Array<[string, string, string]> = [
    ["spaces", `Alpha ${around("t_1", "beta   ")}epsilon.`, "a"],
    ["a zero-width character", `Alpha ${around("t_1", "beta\u200B")}epsilon.`, "a"],
    ["an image", `Alpha ${around("t_1", `beta ![pic](${PIXEL})`)} epsilon.`, "a\uFFFC"],
  ];
  for (const [name, text, expected] of cases) {
    await withSource(t, `${text}\n\n${thread("t_1", "About it.")}`, async (page) => {
      const block = "p[data-line='1']";
      const past = await boundary(page, block, 40).catch(() => boundary(page, block, 14));
      const shown = await draggedTo(page, "start", { x: past.x + 300, y: past.y });
      assert.equal(shown.replace(/[\s\u200B]/gu, ""), expected, name);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S4
test("an edge dragged over an image takes it whole or leaves it whole", { timeout: 120_000 }, async (t) => {
  const source = `Alpha ${around("t_1", "beta")} ![pic](${PIXEL}) gamma.\n\n${thread("t_1", "About it.")}`;
  await withSource(t, source, async (page) => {
    const box = async (): Promise<{ left: number; right: number; y: number }> => page.evaluate(() => {
      const rect = document.querySelector("p[data-line='1'] img")!.getBoundingClientRect();
      return { left: rect.left, right: rect.right, y: rect.top + rect.height / 2 };
    });
    const image = await box();
    const after = { x: image.right + 1, y: image.y };
    assert.equal((await draggedTo(page, "end", after)).replace(/\s/gu, ""), "beta\uFFFC", "past the picture: taken");
    const middle = { x: (image.left + image.right) / 2 - 0.1, y: image.y };
    const shown = (await draggedTo(page, "end", middle)).replace(/\s/gu, "");
    assert.ok(shown === "beta" || shown === "beta\uFFFC", `an image is never split: ${shown}`);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S5
test("a drag sends nothing, the release sends one message, Escape and a release at the start send none", { timeout: 120_000 }, async (t) => {
  await withSource(t, SOURCE, async (page) => {
    await hover(page);
    const past = await boundary(page, BLOCK, TEXT.length);
    await dragGrip(page, "end", { x: past.x + 300, y: past.y }, false);
    assert.equal((await retargets(page)).length, 0, "none during the drag");
    assert.equal(await highlighted(page, "t_1"), "beta gamma delta epsilon.");
    await page.keyboard.press("Escape");
    await drawn(page);
    assert.equal(await highlighted(page, "t_1"), PASSAGE, "Escape puts the highlight back");
    await page.mouse.up();
    await drawn(page);
    assert.equal((await retargets(page)).length, 0, "none on Escape");
    // A release where the drag started.
    await hover(page);
    const grip = (await grips(page)).find((one) => one.end === "end")!;
    await page.mouse.move(grip.x, grip.y);
    await page.mouse.down();
    await page.mouse.up();
    await drawn(page);
    assert.equal((await retargets(page)).length, 0, "none on a release at the start");
    // A release elsewhere.
    await hover(page);
    await dragGrip(page, "end", { x: past.x + 300, y: past.y });
    const sent = await retargets(page);
    assert.equal(sent.length, 1, "one on the release");
    assert.equal(sent[0]!.target!.kind, "text");
    assert.equal(sent[0]!.target!.selection.kind, "range");
    assert.equal(await highlighted(page, "t_1"), "beta gamma delta epsilon.", "the highlight stays at the new place until the answer");
  });
});

/** Drags the end grip to the end of the block and releases; returns the id the host knows the thread by. */
async function release(page: Page, selector = mark, block = BLOCK, id = "t_1"): Promise<string> {
  await page.hover(selector);
  await drawn(page);
  const past = await boundary(page, block, TEXT.length);
  const before = (await retargets(page)).length;
  await dragGrip(page, "end", { x: past.x + 300, y: past.y }, true, id);
  const sent = await retargets(page);
  assert.equal(sent.length, before + 1, `a message for ${id}`);
  return sent[sent.length - 1]!.threadId!;
}

const refuse = (page: Page, threadId: string, reason = BAD): Promise<void> => hostSays(page, {
  type: "previewCommentResult", kind: "retarget", ok: false, reason, threadId,
});

const alertOf = (page: Page): Promise<string> => page.evaluate(() => {
  const popover = document.querySelector("[data-okf-comment-popover]");
  return popover?.querySelector("[role=alert]")?.textContent ?? "";
});

const TWO = `Intro words.\n\nAlpha ${around("t_1", PASSAGE)} epsilon.\n\nOther ${around("t_2", "words here")} too.\n\n${thread("t_1", "About one.")}\n${thread("t_2", "About two.")}`;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S6
test("a refusal puts the highlight back and shows the alert in the thread's popover, one case for each row of the table", { timeout: 180_000 }, async (t) => {
  // Its own popover is open: it stays, with the alert.
  await withSource(t, SOURCE, async (page) => {
    await page.click(mark);
    await page.waitForSelector("[data-okf-comment-popover]", { timeout: TIMEOUT_MS });
    const id = await release(page);
    await refuse(page, id);
    assert.equal(await highlighted(page, "t_1"), PASSAGE, "the highlight goes back");
    assert.equal(await alertOf(page), BAD, "own popover open: the alert shows in it");
  });
  // None is open: the thread's popover opens with the alert.
  await withSource(t, SOURCE, async (page) => {
    const id = await release(page);
    await refuse(page, id);
    assert.equal(await highlighted(page, "t_1"), PASSAGE);
    assert.equal(await alertOf(page), BAD, "none open: the popover opens with the alert");
  });
  // Another with no typed reply: replaced.
  await withSource(t, TWO, async (page) => {
    await page.click("mark[data-okf-comment-thread=t_2]");
    await page.waitForSelector("[data-okf-comment-popover]", { timeout: TIMEOUT_MS });
    const id = await release(page);
    await refuse(page, id);
    const text = await page.evaluate(() => document.querySelector("[data-okf-comment-popover]")!.textContent!);
    assert.match(text, /About one/u, "the refused thread's popover replaces the other");
    assert.equal(await alertOf(page), BAD);
  });
  // Another holding a typed reply: it and its text stay, and the alert shows the next time.
  await withSource(t, TWO, async (page) => {
    await page.click("mark[data-okf-comment-thread=t_2]");
    await page.waitForSelector("[data-okf-comment-popover] textarea", { timeout: TIMEOUT_MS });
    await page.fill("[data-okf-comment-popover] textarea", "my unsent words");
    const id = await release(page);
    await refuse(page, id);
    assert.equal(await page.inputValue("[data-okf-comment-popover] textarea"), "my unsent words", "the typed reply is kept");
    assert.match(await page.evaluate(() => document.querySelector("[data-okf-comment-popover]")!.textContent!), /About two/u);
    assert.equal(await page.evaluate(() => document.body.textContent!.includes("Discard this reply?")), false, "no question shows");
    assert.equal(await alertOf(page), "", "no alert in the other popover");
    // The reviewer leaves that popover, and discards the typed reply on purpose.
    await page.keyboard.press("Escape");
    await page.click("[data-okf-comment-popover] button:text-is('Discard')");
    await drawn(page);
    await page.click(mark);
    await page.waitForSelector("[data-okf-comment-popover]", { timeout: TIMEOUT_MS });
    assert.equal(await alertOf(page), BAD, "the alert is there when the refused thread is next opened");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S6
test("no answer within 15 seconds puts the highlight back with an alert", { timeout: 120_000 }, async (t) => {
  await withSource(t, SOURCE, async (page) => {
    const id = await release(page);
    assert.ok(id);
    const asked = await page.evaluate(() => (window as unknown as { __delays: number[] }).__delays);
    assert.ok(asked.includes(15000), `the page waits 15 seconds: ${asked.join(",")}`);
    await page.waitForFunction(() => document.querySelector("[data-okf-comment-popover] [role=alert]") !== null, undefined, { timeout: TIMEOUT_MS });
    assert.equal(await highlighted(page, "t_1"), PASSAGE);
    assert.match(await alertOf(page), /No answer/u);
  }, async (page) => {
    // The wait is shortened to a tenth of a second here; the page is still seen asking for 15000.
    await page.addInitScript(() => {
      const delays: number[] = [];
      const original = window.setTimeout.bind(window);
      Object.assign(window, { __delays: delays });
      window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
        delays.push(delay ?? 0);
        return original(handler, delay === 15000 ? 100 : delay, ...args);
      }) as typeof window.setTimeout;
    });
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S7
test("an answer that changes nothing puts the highlight back and the buttons work again, with no new post", { timeout: 120_000 }, async (t) => {
  await withSource(t, SOURCE, async (page) => {
    await page.click(mark);
    await page.waitForSelector("[data-okf-comment-popover]", { timeout: TIMEOUT_MS });
    const id = await release(page);
    const disabled = (): Promise<number> => page.evaluate(() => document.querySelectorAll("[data-okf-comment-popover] button[disabled], [data-okf-comment-popover] button[aria-disabled=true]").length);
    assert.ok(await disabled() > 0, "the buttons wait for the answer");
    await hostSays(page, { type: "previewCommentResult", kind: "retarget", ok: true, unchanged: true, threadId: id });
    assert.equal(await highlighted(page, "t_1"), PASSAGE, "the highlight returns to the stored passage");
    assert.equal(await disabled(), 0, "the buttons work again");
    assert.equal((await posted(page, "previewComments")).length, 0, "the page posts no threads");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S7
test("an accepted move keeps the dragged highlight until the host posts the threads", { timeout: 120_000 }, async (t) => {
  await withSource(t, SOURCE, async (page) => {
    const id = await release(page);
    await hostSays(page, { type: "previewCommentResult", kind: "retarget", ok: true, threadId: id });
    assert.equal(await highlighted(page, "t_1"), "beta gamma delta epsilon.", "no flicker back before the post");
    // The host's page change moves the end marker element, then posts the threads.
    await page.evaluate(() => {
      const marker = document.querySelector("[data-okf-comment-end=t_1]")!;
      marker.parentElement!.appendChild(marker);
    });
    await postThreads(page, SOURCE);
    assert.equal(await highlighted(page, "t_1"), "beta gamma delta epsilon.");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S8
test("a read-only page shows no grip, loses the grips it showed and cancels a running drag, and they come back", { timeout: 120_000 }, async (t) => {
  await withSource(t, SOURCE, async (page) => {
    await hover(page);
    assert.equal((await grips(page)).length, 2);
    const past = await boundary(page, BLOCK, TEXT.length);
    await dragGrip(page, "end", { x: past.x + 300, y: past.y }, false);
    await hostSays(page, { type: "previewMode", mode: "readonly" });
    assert.equal((await grips(page)).length, 0, "the grips go away");
    assert.equal(await highlighted(page, "t_1"), PASSAGE, "the running drag is cancelled");
    await page.mouse.up();
    await drawn(page);
    assert.equal((await retargets(page)).length, 0, "nothing was sent");
    await page.mouse.move(700, 500);
    await hover(page);
    assert.equal((await grips(page)).length, 0, "no grip on hover");
    await page.click(mark);
    await page.waitForSelector("[data-okf-comment-popover]", { timeout: TIMEOUT_MS });
    assert.equal((await grips(page)).length, 0, "none with the popover open");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Shift");
    await page.focus(mark);
    await drawn(page);
    assert.equal((await grips(page)).length, 0, "none on focus");
    for (const mode of ["limited", "readwrite"]) {
      await hostSays(page, { type: "previewMode", mode });
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.mouse.move(700, 500);
      await hover(page);
      assert.equal((await grips(page)).length, 2, `${mode}: they show again`);
    }
  });
});

// A page that starts read-only is told so before its threads arrive.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S8
test("a page that is read-only from the start shows no grip", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(SOURCE));
    await hostSays(page, { type: "previewMode", mode: "readonly" });
    await postThreads(page, SOURCE);
    await hover(page);
    assert.equal((await grips(page)).length, 0);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1
test("the start grip dragged to the first character of an untitled admonition and of a task item is accepted by the host", { timeout: 240_000 }, async (t) => {
  const rows: Array<[string, string, string]> = [
    ["an untitled admonition", ":::{note}\nAlpha beta gamma delta\n:::", "p"],
    ["a task item", "- [ ] Alpha beta gamma delta", "li"],
  ];
  for (const [name, body, block] of rows) {
    const marked = body.replace("beta gamma", around("t_1", "beta gamma"));
    const source = `Intro words.\n\n${marked}\n\n${thread("t_1", "About the middle.")}`;
    await withSource(t, source, async (page) => {
      await hover(page);
      const before = await boundary(page, block === "li" ? "li" : ":is(aside, .admonition) p:not(.admonition-title)", 0);
      await dragGrip(page, "start", { x: before.x - 30, y: before.y });
      const sent = await retargets(page);
      assert.equal(sent.length, 1, `${name}: one message on the release`);
      const selection = sent[0]!.target!.selection as unknown as Extract<CommentSelection, { kind: "range" }>;
      const current = (await readThreadSource(source)).threads.find((one) => one.id === "t_1")!;
      const planned = await planTextMove(source, current, selection, undefined, "stale");
      assert.ok("edits" in planned, `${name}: ${"refused" in planned ? planned.refused : ""}`);
      const after = applyTextEdits(source, planned.edits);
      const read = (await readThreadSource(after)).threads.find((one) => one.id === "t_1")!;
      assert.equal(read.retarget, "text", `${name}: both grips stay`);
      const at = resolveStart(after, read);
      assert.equal(at === undefined ? "" : after.slice(at, at + "Alpha".length), "Alpha", `${name}: the passage starts on the first character`);
    });
  }
});
