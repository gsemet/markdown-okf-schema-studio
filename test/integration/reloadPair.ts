/**
 * The source/Studio pair across a real window reload (CR-575, Evidence 3). The reload campaign's
 * window has no test extension host, so this reads the window as the reader sees it: the editor
 * groups, their tabs, which one shows a text editor and which one a Studio page, by the DOM of the
 * workbench. The files `pair-*.md` open in Studio by the workspace setting `workbench.editorAssociations`
 * (reload-suite.ts writes it). Every step saves its groups and a screenshot in
 * `out/reports/e2e/source-studio-pair-reload/`.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { type Frame, type Page } from "playwright-core";

import { E2E_REPORT_ROOT } from "../reportPaths";

/** The files the campaign writes in its workspace for the pair, and the Studio association of their names. */
export const PAIR_RELOAD_FILES = ["pair-a.md", "pair-b.md", "pair-c.md"] as const;
export const PAIR_RELOAD_ASSOCIATIONS = { "pair-*.md": "markdown-okf-schema-studio.editor" };

interface GroupView {
  readonly tabs: string[];
  readonly active: string;
  readonly kind: "text" | "studio" | "empty" | "other";
}

export async function wait(label: string, predicate: () => boolean | Promise<boolean>, timeoutMs = 45_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { if (await predicate()) return; } catch { /* the window is reloading */ }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The editor groups on screen, left to right: their tabs, the active one, and what the active one shows. */
async function groupsOf(page: Page): Promise<GroupView[]> {
  return page.evaluate(() => {
    const shown = (element: Element): boolean => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
    const found: Array<{ left: number; top: number; view: { tabs: string[]; active: string; kind: "text" | "studio" | "empty" | "other" } }> = [];
    for (const container of Array.from(document.querySelectorAll<HTMLElement>(".editor-group-container"))) {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const tabs = Array.from(container.querySelectorAll(".tab")).map((tab) => tab.getAttribute("data-resource-name") ?? "?");
      if (tabs.length === 0) continue;
      const active = container.querySelector(".tab[aria-selected='true']")?.getAttribute("data-resource-name") ?? "";
      const text = Array.from(container.querySelectorAll(".monaco-editor")).some(shown);
      // A Studio page is a webview that the workbench lays over its group (not a child of the group).
      const studio = Array.from(document.querySelectorAll<HTMLElement>("iframe.webview, .webview")).some((webview) => {
        const box = webview.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        return shown(webview) && box.width > 50 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
      });
      found.push({ left: rect.left, top: rect.top, view: { tabs, active, kind: studio ? "studio" : text ? "text" : "other" } });
    }
    return found.sort((a, b) => a.left - b.left || a.top - b.top).map((entry) => entry.view);
  });
}

const layoutOf = (groups: readonly GroupView[]): string[] => groups.map((group) => `${group.kind}:${group.active}`);

async function waitForLayout(page: Page, label: string, expected: readonly string[]): Promise<void> {
  try {
    await wait(`${label}: the layout is ${expected.join(" | ")}`, async () => JSON.stringify(layoutOf(await groupsOf(page))) === JSON.stringify(expected));
  } catch (error) {
    const dom = await page.evaluate(() => Array.from(document.querySelectorAll(".monaco-workbench *"))
      .filter((element) => /webview|iframe|monaco-editor\b/u.test(`${element.tagName} ${String(element.className)}`))
      .slice(0, 12).map((element) => `${element.tagName}.${String(element.className)} box=${JSON.stringify(element.getBoundingClientRect())} rects=${element.getClientRects().length} vis=${getComputedStyle(element).visibility}`));
    throw new Error(`${String(error)} Window: ${JSON.stringify(await groupsOf(page))} DOM: ${JSON.stringify(dom)}`);
  }
}

export async function palette(page: Page, label: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.keyboard.press("F1");
  const input = page.locator(".quick-input-widget:visible input");
  await input.fill(`>${label}`);
  await page.locator(".quick-input-list .monaco-list-row").first().waitFor();
  await wait(`the selected command ${label}`, async () =>
    (await page.locator(".quick-input-list .monaco-list-row").first().textContent())?.includes(label) === true);
  await page.keyboard.press("Enter");
}

/** A real click on the Explorer row of a file of the workspace: it opens in the active group. */
export async function openFile(page: Page, name: string): Promise<void> {
  const row = page.locator(".explorer-folders-view .monaco-list-row")
    .filter({ has: page.locator(".label-name", { hasText: new RegExp(`^${name.replace(".", "\\.")}$`, "u") }) });
  await wait(`the Explorer row ${name}`, async () => await row.count() === 1);
  await row.click();
}

/** The Studio page of the Studio pane on screen (the one whose frame is visible and has the anchor button). */
async function studioFrame(page: Page): Promise<Frame> {
  let found: Frame | undefined;
  await wait("the Studio pane's page", async () => {
    for (const candidate of page.frames()) {
      if (await candidate.locator("[data-sphinx-preview-anchor]").count() === 0) continue;
      if (!(await (await candidate.frameElement()).isVisible())) continue;
      found = candidate;
      return true;
    }
    return false;
  });
  return found!;
}

export async function reload(page: Page, label: string): Promise<void> {
  await page.evaluate(() => { (window as unknown as { __pairReload?: boolean }).__pairReload = true; });
  await palette(page, "Developer: Reload Window");
  await wait(`${label}: the window reloaded`, async () => !(await page.evaluate(() => (window as unknown as { __pairReload?: boolean }).__pairReload === true)));
  await page.locator(".monaco-workbench").waitFor();
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-053#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-053#S2
/**
 * Split a Studio tab by a real click (the pair), reload the window: the same groups, the same tabs,
 * the pair linked (a following works); anchor off stays off over a reload; the Studio group closed and
 * a reload leave no pair.
 */
export async function runPairReloadSteps(page: Page, step: (name: string) => void, profileDirectory: string): Promise<void> {
  try {
    await runPairSteps(page, step);
  } catch (error) {
    // The extension host's logs say why a following did not happen; the window is gone once the campaign ends.
    fs.cpSync(path.join(profileDirectory, "logs"), path.join(E2E_REPORT_ROOT, "source-studio-pair-reload-logs"), { recursive: true, force: true });
    throw error;
  }
}

/** The first line number the text editor of the pair shows: where its text is scrolled to. */
async function firstLineShown(page: Page): Promise<number> {
  return page.evaluate(() => Math.min(...Array.from(document.querySelectorAll(".editor-group-container .monaco-editor .line-numbers"))
    .filter((element) => element.getClientRects().length > 0)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .slice(0, 3).map((element) => Number(element.textContent))));
}

async function wheelOver(page: Page, box: { x: number; y: number; width: number; height: number } | null, down: number): Promise<void> {
  assert.ok(box, "the pane has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, down);
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-010#S1
// @accepts_req StRS-MDOKFSTUDIO-WORK-010#S2
async function runPairSteps(page: Page, step: (name: string) => void): Promise<void> {
  const directory = path.join(E2E_REPORT_ROOT, "source-studio-pair-reload");
  fs.rmSync(directory, { recursive: true, force: true });
  fs.mkdirSync(directory, { recursive: true });
  const shoot = async (name: string): Promise<GroupView[]> => {
    await pause(800);
    const groups = await groupsOf(page);
    fs.writeFileSync(path.join(directory, `${name}.json`), `${JSON.stringify(groups, null, 2)}\n`);
    await page.screenshot({ path: path.join(directory, `${name}.png`) });
    console.log(`PASS source-studio-pair reload snapshot: ${name} ${JSON.stringify(layoutOf(groups))}`);
    return groups;
  };
  const focusSourcePane = async (): Promise<void> => {
    await page.keyboard.press("Escape");
    await page.locator(".editor-group-container:visible .monaco-editor:visible").first().click();
  };

  step("source/Studio pair: a fresh editor area, a Studio tab of pair-a.md");
  await palette(page, "View: Close All Editors");
  await wait("no editor group tab left", async () => (await groupsOf(page)).length === 0);
  await openFile(page, "pair-a.md");
  await waitForLayout(page, "pair-a.md opens in Studio", ["studio:pair-a.md"]);

  step("source/Studio pair: a real click on Split Editor");
  const split = page.locator(".editor-actions .codicon-split-horizontal");
  await wait("the Split Editor button of the editor title bar", async () => await split.count() > 0);
  await split.first().click();
  await waitForLayout(page, "the split", ["text:pair-a.md", "studio:pair-a.md"]);
  await pause(2500); // the pair keeps its record after the tab events settle
  const beforeReload = await shoot("01-pair-before-reload");

  step("source/Studio pair: reloading the window");
  await reload(page, "the pair");
  await waitForLayout(page, "the pair is back on the same groups", ["text:pair-a.md", "studio:pair-a.md"]);
  await pause(3000); // a restore that was read as a split, or that opened a tab, shows within this time
  const afterReload = await shoot("02-pair-after-reload");
  assert.deepEqual(afterReload, beforeReload, "the reload opened, moved or closed no tab and made no new group");

  step("source/Studio pair: the restored pair follows");
  await focusSourcePane();
  await openFile(page, "pair-b.md");
  await waitForLayout(page, "the restored pair follows pair-b.md", ["text:pair-b.md", "studio:pair-b.md"]);
  await shoot("03-following-after-reload");

  step("source/Studio pair: reload after the pair followed a second file");
  await reload(page, "the pair after it followed");
  await waitForLayout(page, "the pair is back on pair-b.md", ["text:pair-b.md", "studio:pair-b.md"]);
  await pause(3000);

  step("source/Studio pair: anchor off, reload");
  let frame = await studioFrame(page);
  const anchor = (): ReturnType<Frame["locator"]> => frame.locator("[data-sphinx-preview-anchor]");
  assert.equal(await anchor().getAttribute("aria-pressed"), "true", "the restored pair is linked");
  await anchor().click();
  await wait("the anchor off", async () => await anchor().getAttribute("aria-pressed") === "false");
  await pause(1500);
  await reload(page, "the unlinked pair");
  await waitForLayout(page, "the unlinked pair is back", ["text:pair-b.md", "studio:pair-b.md"]);
  await pause(3000);
  frame = await studioFrame(page);
  assert.equal(await anchor().getAttribute("aria-pressed"), "false", "the anchor stays off over the reload");
  assert.equal(await anchor().isDisabled(), false, "the button of the Studio pane stays enabled");
  const studioTabs = (await groupsOf(page))[1]!.tabs;
  const sourceEditor = (): ReturnType<Page["locator"]> => page.locator(".editor-group-container:visible .monaco-editor:visible").first();
  const studioBox = async (): Promise<{ x: number; y: number; width: number; height: number } | null> =>
    (await frame.frameElement()).boundingBox();
  const studioPlace = (): Promise<number> => frame.evaluate(() => window.scrollY);

  step("source/Studio pair: anchor off, each pane scrolls alone");
  const lineBefore = await firstLineShown(page);
  await wheelOver(page, await studioBox(), 800);
  await wait("the Studio pane scrolled", async () => await studioPlace() > 400);
  await pause(1500);
  assert.equal(await firstLineShown(page), lineBefore, "with the button off, the text does not follow the Studio pane");
  const placeBefore = await studioPlace();
  await wheelOver(page, await sourceEditor().boundingBox(), 800);
  await wait("the text scrolled", async () => await firstLineShown(page) > lineBefore);
  await pause(1500);
  assert.equal(await studioPlace(), placeBefore, "with the button off, the Studio pane does not follow the text");
  await focusSourcePane();
  await openFile(page, "pair-c.md");
  await pause(3000);
  const unlinked = await shoot("04-unlinked-after-reload");
  assert.deepEqual(unlinked[1]!.tabs, studioTabs, "an unlinked pair after a reload does not follow: the Studio pane keeps its tabs");
  assert.equal(unlinked[1]!.active, "pair-b.md");

  step("source/Studio pair: anchor on again by a click");
  frame = await studioFrame(page);
  await anchor().click();
  await wait("the anchor on", async () => await anchor().getAttribute("aria-pressed") === "true");
  await waitForLayout(page, "the text shows the document of the Studio pane again", ["text:pair-b.md", "studio:pair-b.md"]);
  await pause(1500);
  const lineLinked = await firstLineShown(page);
  await wheelOver(page, await studioBox(), 900);
  await wait("the text follows the Studio pane", async () => await firstLineShown(page) !== lineLinked);

  step("source/Studio pair: the Studio group closed, reload");
  await page.locator(".editor-group-container:visible").nth(1).locator(".tab").first().click();
  await palette(page, "View: Close All Editors in Group");
  await wait("only the source group left", async () => (await groupsOf(page)).length === 1);
  await openFile(page, "pair-c.md");
  await pause(3000);
  const alone = await groupsOf(page);
  assert.equal(alone.length, 1, "after a pane is closed, a file opened changes the other pane only");
  assert.equal(alone[0]!.active, "pair-c.md");
  await pause(1500);
  await reload(page, "the closed Studio group");
  await wait("the workbench restored its editors", async () => (await groupsOf(page)).length >= 1);
  await pause(3000);
  const noPair = await shoot("05-no-pair-after-reload");
  assert.equal(noPair.length, 1, "no pair is restored and no group is made");
  await openFile(page, "pair-a.md");
  await pause(3000);
  assert.equal((await groupsOf(page)).length, 1, "with no pair, opening a file follows nothing");
}
