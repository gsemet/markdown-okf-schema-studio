/**
 * The MyST comment attack in the VS Code webview page, in Chromium, under the page's own
 * Content-Security-Policy: hostile `%` lines between paragraphs must show nothing from their text and
 * the paragraphs after them. Skipped, with a message, when no Chromium can start here, unless
 * STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job runs it with it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import { createContentSecurityPolicy } from "../../src/core/security/csp";
import { buildPage, launch, openPage } from "./chromiumPage";
import { assertCommentAttackHeld, COMMENT_ATTACK_DOCUMENT, recordPageEvents } from "./commentEscapeCases";

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S8
test("a MyST comment that closes itself shows nothing of its text in the webview page", { timeout: 120_000 }, async (t) => {
  const pagePath = await buildPage(COMMENT_ATTACK_DOCUMENT);
  const text = fs.readFileSync(pagePath, "utf8");
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/u.exec(text)?.[1];
  const nonce = /script-src 'nonce-([^']+)'/u.exec(policy ?? "")?.[1];
  assert.ok(policy && nonce, "the page carries a Content-Security-Policy with a nonce");
  assert.equal(policy, createContentSecurityPolicy("file:", nonce), "the page's policy is the webview's");

  const browser = await launch(t);
  if (!browser) return;
  try {
    let events: ReturnType<typeof recordPageEvents> | undefined;
    const page = await openPage(browser, pagePath, async (opened) => { events = recordPageEvents(opened); });
    await assertCommentAttackHeld(page.mainFrame(), events!, "webview page");
  } finally {
    await browser.close();
  }
});
