/**
 * The MyST comment attack in the web host, in Chromium, in the Studio frame with its own policy:
 * hostile `%` lines between paragraphs must show nothing from their text and the paragraphs after
 * them. Skipped, with a message, when no Chromium or no built web host is here, unless
 * STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job runs it with it, see `just ci-visual 1`).
 */
import { test } from "node:test";

import { assertCommentAttackHeld, COMMENT_ATTACK_DOCUMENT, recordPageEvents } from "../page/commentEscapeCases";
import { launchHost, openHostPage, shownFrame, startStudio } from "./hostPage";

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S8
test("a MyST comment that closes itself shows nothing of its text in the web host", { timeout: 120_000 }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const events = recordPageEvents(page);
      await startStudio(page, { text: COMMENT_ATTACK_DOCUMENT, mode: "readwrite", files: { "doc.md": COMMENT_ATTACK_DOCUMENT } });
      await assertCommentAttackHeld(await shownFrame(page), events, "web host");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
