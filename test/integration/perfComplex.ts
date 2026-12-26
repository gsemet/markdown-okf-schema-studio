/**
 * The real-window scenario `perf-complex` of the performance campaign (`just perf-campaign`,
 * `STUDIO_REAL_INPUT_SCENARIO=perf-complex`, driven by perfCampaign.ts). Real mouse and keyboard
 * through CDP. `STUDIO_PERF_COMPLEX` holds the run as JSON:
 *
 *   {"size":"500k"|"2m","variant":"mix"|"diagrams"|"nesting"|"comments"|"references"|"chunks",
 *    "journeys":["open","scroll","select","comment","type","live","thread"],
 *    "profile":false,"profileCommits":1,"noQuietWait":false,"session":false,"output":"<absolute .json path>"}
 *
 * `noQuietWait` makes the journeys issue each edit as soon as the previous one has shown (no wait for
 * the page at rest). `profile` repeats each journey of the list once under a Chromium trace (CPU samples) and the
 * extension host's V8 profiler and writes the summaries; its `type` journey makes `profileCommits` block
 * commits (1 by default). `session` runs the work session
 * (`sessionMinutes`, 10 by default) and the rest phases (`restSeconds`, 120) instead of the journeys.
 * The report is written after every step. A journey that fails is recorded as `{failed}` and the
 * campaign fails on it.
 */
import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as inspector from "node:inspector";
import * as os from "node:os";
import * as path from "node:path";
import type { Browser, Frame, Page } from "playwright-core";
import * as vscode from "vscode";

import { getActivePreviewForTests } from "./extensionApi";
import { addLaterFigures } from "./perfCampaignReport";
import { closeAllEditors, createFixture, openSidePreview, openStudioEditor } from "./realInput/harness";
import {
  PERF_COMPLEX_FILE, perfComplexDigest, perfComplexDocument, type PerfComplexSize, type PerfComplexVariant,
} from "../probe/perfComplexDocument";
import {
  arm, awaitProbe, type ProbeRequest, CONTENT, cpuBetween, hotSpotsOf, pause, previewFrame, processTree, profileRenderer, readPageState,
  series, takeLongTasks, watchLongTasks, webviewMemory, type CpuNode, type PageState, type ProcessInfo,
} from "../probe/perfComplexMeasure";

type Journey = "open" | "scroll" | "select" | "comment" | "type" | "live" | "thread";

interface Run {
  size: PerfComplexSize;
  variant: PerfComplexVariant;
  journeys: Journey[];
  profile?: boolean;
  /** Block commits of the `type` journey under a profile; 1 when absent. */
  profileCommits?: number;
  /** Each edit follows the previous one at once: `quiet` returns without waiting (`--no-quiet-wait`). */
  noQuietWait?: boolean;
  session?: boolean;
  sessionMinutes?: number;
  restSeconds?: number;
  output: string;
}

const SAMPLES = { open: 3, scroll: 30, select: 8, comment: 5, type: 15, commit: 3, live: 8, thread: 3, otherBlock: 3, arrow: 4 };
const SECOND_SEED = 593;
const LONG = 180_000;
const TOGGLE = "[data-sphinx-preview-edit-toggle]";
const EDITOR = "[data-sphinx-preview-block-editor] textarea";
const BUTTON = "[data-okf-comment-create]";
const BOX = "[data-okf-comment-compose]";
const POPOVER = "[data-okf-comment-popover]";
const ENTRY = `${POPOVER} [data-okf-comment-entry]`;

interface Context {
  browser: Browser;
  page: Page;
  run: Run;
  report: Record<string, unknown>;
  document: vscode.TextDocument;
  save(): void;
  log(line: string): void;
}

const userData = (): string => process.env.STUDIO_USER_DATA_DIR ?? "";
const tree = (): Promise<ProcessInfo[]> => processTree(process.pid, userData());

// ----------------------------------------------------------------------------------- the fixture

function initRepository(directory: string): void {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  const git = (...args: string[]): void => {
    execFileSync("git", args, { cwd: directory, env, stdio: "pipe" });
  };
  git("init", "--quiet");
  git("config", "--local", "user.name", "Lorem Reviewer");
}

interface GitApi {
  openRepository(root: vscode.Uri): Promise<unknown>;
  getRepository(uri: vscode.Uri): { rootUri: vscode.Uri } | null;
}

async function openRepository(directory: string, uri: vscode.Uri): Promise<void> {
  const extension = vscode.extensions.getExtension<{ getAPI(version: 1): GitApi }>("vscode.git");
  assert.ok(extension);
  const api = (await extension.activate()).getAPI(1);
  await api.openRepository(vscode.Uri.file(directory));
  await until("the fixture repository", () => {
    const root = api.getRepository(uri)?.rootUri.fsPath;
    return root !== undefined && path.relative(root, directory) === "";
  });
}

async function until(what: string, holds: () => boolean | Promise<boolean>, timeoutMs = LONG): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!await holds()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await pause(50);
  }
}

/** The preview of `document` shows its current version and nothing is deferred for a second. */
async function settled(document: vscode.TextDocument): Promise<void> {
  let last = "";
  let since = Date.now();
  const failed = (error: unknown): never => {
    throw new Error(`${String(error)} (${document.uri.path.split("/").slice(-2).join("/")} v${document.version}; preview ${last.replace(/file:[^"]*perf-complex[^/"]*\//gu, "")})`);
  };
  await until("the preview to settle", () => {
    const preview = getActivePreviewForTests();
    const now = JSON.stringify([preview?.documentUri, preview?.htmlAssignments, preview?.contentPatches,
      preview?.renderedStages, preview?.phase, preview?.deferredWorkPending, preview?.documentVersion]);
    if (now !== last) {
      last = now;
      since = Date.now();
    }
    return preview?.documentUri === document.uri.toString() && preview.phase === "ready" && !preview.deferredWorkPending
      // The model of a closed document can be disposed and opened again: ask the one that is open now.
      && preview.documentVersion === (vscode.workspace.textDocuments
        .find((item) => item.uri.toString() === document.uri.toString()) ?? document).version
      && Date.now() - since >= 1_000;
  }).catch(failed);
}

/**
 * The host has done no full load and no patch for 8 s, the preview is settled and no diagram is
 * pending: the state a user waits for before the next edit. A late full reload is thus not hit.
 */
async function quiet(context: Context): Promise<void> {
  if (context.run.noQuietWait) return;
  let last = "";
  let since = Date.now();
  await until("the preview to stay quiet", async () => {
    const now = JSON.stringify(renders());
    if (now !== last) {
      last = now;
      since = Date.now();
    }
    if (Date.now() - since < 8_000) return false;
    await settled(context.document);
    return (await (await frameOf(context)).evaluate(readPageState))?.pendingDiagrams === 0
      && JSON.stringify(renders()) === last;
  });
}

async function frameBox(frame: Frame): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await (await frame.frameElement()).boundingBox();
  assert.ok(box, "the preview frame is visible");
  return box;
}

async function click(page: Page, frame: Frame, x: number, y: number): Promise<void> {
  const box = await frameBox(frame);
  await page.mouse.click(box.x + x, box.y + y);
}

async function centreOf(frame: Frame, selector: string): Promise<{ x: number; y: number }> {
  return frame.evaluate((query) => {
    const rect = document.querySelector(query)!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }, selector);
}

/** The preview frame of the context's document. */
const frameOf = (context: Context): Promise<Frame> => previewFrame(context.page, context.document.uri.toString());

/** The host times of the content patches posted since `since` (a `performance.now()`), for the report. */
const patchesSince = (since: number): unknown[] =>
  (getActivePreviewForTests()?.patchTimings ?? []).filter((timing) => timing.postedAt >= since);

/** Full reloads, in-place patches and thread updates that fell back to a render, on the active preview so far. */
const renders = (): { reloads: number; patches: number; threadChangeFallbacks: number } => ({
  reloads: getActivePreviewForTests()?.htmlAssignments ?? 0, patches: getActivePreviewForTests()?.contentPatches ?? 0,
  threadChangeFallbacks: getActivePreviewForTests()?.threadChangeFallbacks ?? 0,
});

/**
 * Arms `request` in the preview, makes the gesture and gives the ms to its result. When the host
 * reloads the page meanwhile (the in-page probe is lost), the result is awaited in the new page and
 * timed from just before the gesture, and `reloaded` is true.
 */
async function timed(context: Context, request: ProbeRequest, gesture: () => Promise<unknown>):
  Promise<{ ms: number; start: number; end: number; reloaded: boolean }> {
  const frame = await frameOf(context);
  await arm(frame, request);
  const sent = Date.now();
  const before = renders().reloads;
  await gesture();
  try {
    const result = await awaitProbe(frame);
    return { ...result, reloaded: renders().reloads > before };
  } catch (error) {
    if (!/detached|destroyed|Cannot find context/iu.test(String(error))) throw error;
  }
  for (;;) {
    try {
      const next = await frameOf(context);
      await arm(next, { until: request.until, timeoutMs: LONG });
      const result = await awaitProbe(next);
      return { ms: result.end - sent, start: sent, end: result.end, reloaded: true };
    } catch (error) {
      if (!/detached|destroyed|Cannot find context/iu.test(String(error))) throw error;
    }
  }
}

// -------------------------------------------------------------------------------------- journeys

/** Opens the side preview and times the first readable content and the complete preview. */
async function openOnce(context: Context): Promise<Record<string, unknown> & { first: number; complete: number; firstIsPaint: boolean }> {
  const { page, document } = context;
  await closeAllEditors();
  await pause(1_500);
  await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
  await pause(1_000);
  const before = await tree();
  const start = Date.now();
  const command = openSidePreview(document);
  let state: PageState | null = null;
  let frame: Frame | undefined;
  let seen = 0;
  await until("the first content of the preview", async () => {
    for (const candidate of page.frames()) {
      try {
        const read = await candidate.evaluate(readPageState);
        if (read && read.textLength > 1_000) {
          frame = candidate;
          state = read;
          seen = read.now;
          return true;
        }
      } catch {
        // detached
      }
    }
    return false;
  });
  await command;
  const paint = (state as PageState | null)?.fcp;
  // Without a recorded paint the figure is the time of the probe's own read, not a paint.
  const first = (paint ?? seen) - start;
  let complete = 0;
  let last: PageState = state!;
  await until("every diagram and image of the preview", async () => {
    frame = await previewFrame(page);
    const read = await frame.evaluate(readPageState);
    if (!read) return false;
    last = read;
    if (read.pendingDiagrams > 0 || read.pendingImages > 0) return false;
    complete = read.now - start;
    return true;
  }, 300_000).catch((error: unknown) => {
    context.log(`open: not complete: ${String(error)} ${JSON.stringify(last)}`);
    complete = -1;
  });
  await settled(document);
  const settledMs = Date.now() - start - 1_000;
  const after = await tree();
  const state2 = await (await previewFrame(page)).evaluate(readPageState);
  return {
    first, firstIsPaint: paint !== undefined, complete, settledMs, state: state2,
    cpu: cpuBetween(before, after, (Date.now() - start) / 1000),
  };
}

async function open(context: Context): Promise<void> {
  const runs = [];
  for (let index = 0; index < SAMPLES.open; index += 1) {
    const result = await openOnce(context);
    context.log(`open ${index}: first ${Math.round(result.first)} ms, complete ${Math.round(result.complete)} ms`);
    runs.push(result);
  }
  context.report.open = {
    firstContent: series(runs.map((run) => run.first)),
    // How many of the first-content samples are a paint and how many the probe's own read.
    firstContentSource: { paint: runs.filter((run) => run.firstIsPaint).length, probeRead: runs.filter((run) => !run.firstIsPaint).length },
    complete: series(runs.map((run) => run.complete)),
    runs,
  };
}

/** The long tasks the page saw since `watchLongTasks`; none when the page was reloaded since. */
const takeLong = async (context: Context): Promise<number[]> => (await frameOf(context)).evaluate(takeLongTasks);

async function scroll(context: Context, count = SAMPLES.scroll): Promise<void> {
  const { page } = context;
  const frame = await frameOf(context);
  const counted = renders();
  await frame.evaluate(() => window.scrollTo(0, 0));
  const box = await frameBox(frame);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await pause(1_000);
  await frame.evaluate(watchLongTasks);
  const samples: number[] = [];
  for (let index = 0; index < count; index += 1) {
    await arm(frame, { start: "wheel", until: { kind: "event", type: "scroll" }, timeoutMs: 30_000 });
    // Mostly one screen at a time, every sixth a long jump down.
    await page.mouse.wheel(0, index % 6 === 5 ? 20_000 : 700);
    samples.push((await awaitProbe(frame)).ms);
    await pause(250);
  }
  const longTasks = await frame.evaluate(takeLongTasks);
  context.report.scroll = { wheelToFrame: series(samples), longTasks, renders: { before: counted, after: renders() } };
}

interface Drag {
  from: { x: number; y: number };
  to: { x: number; y: number };
  problem?: string;
}

/** Runs in the page: brings probe paragraph `index` to the middle and gives the ends of a drag over it. */
function probeTarget({ index, words }: { index: number; words: boolean }): Drag {
  const paragraphs = [...document.querySelectorAll("#sphinx-myst-preview-content p")]
    .filter((item) => (item.textContent ?? "").startsWith("Probe ") && !item.closest("li, table"));
  const paragraph = paragraphs[index % paragraphs.length];
  const empty = { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } };
  if (!paragraph) return { ...empty, problem: "no probe paragraph" };
  paragraph.scrollIntoView({ block: "center", behavior: "instant" });
  const texts = [...paragraph.childNodes].filter((node): node is Text => node.nodeType === 3 && node.nodeValue!.trim() !== "");
  const first = texts[0]!;
  const last = texts[texts.length - 1]!;
  const rect = (node: Text, offset: number): DOMRect => {
    const range = document.createRange();
    range.setStart(node, offset);
    range.setEnd(node, offset + 1);
    return range.getClientRects()[0]!;
  };
  const from = words ? rect(last, 12) : rect(first, 0);
  const to = words ? rect(last, 30) : rect(last, last.length - 2);
  return {
    from: { x: from.left + 1, y: from.top + from.height / 2 },
    to: { x: to.right - 1, y: to.top + to.height / 2 },
  };
}

async function clearSelection(frame: Frame): Promise<void> {
  await frame.evaluate(() => window.getSelection()?.removeAllRanges());
  await frame.waitForFunction((button) => document.querySelector(button) === null, BUTTON, { timeout: LONG });
}

/** Drags over a probe paragraph; the ms from the release to the Comment button. */
async function selectOnce(context: Context, index: number, words: boolean): Promise<number> {
  const { page } = context;
  const frame = await frameOf(context);
  await clearSelection(frame);
  await frame.evaluate(probeTarget, { index, words });
  await pause(600);
  const target = await frame.evaluate(probeTarget, { index, words });
  assert.ok(!target.problem, target.problem);
  await pause(300);
  const box = await frameBox(frame);
  await page.mouse.move(box.x + target.from.x, box.y + target.from.y);
  await arm(frame, { start: "mouseup", until: { kind: "selector", selector: BUTTON }, timeoutMs: LONG });
  await page.mouse.down();
  for (let step = 1; step <= 20; step += 1) {
    await page.mouse.move(box.x + target.from.x + ((target.to.x - target.from.x) * step) / 20,
      box.y + target.from.y + ((target.to.y - target.from.y) * step) / 20);
    await pause(20);
  }
  await page.mouse.up();
  return (await awaitProbe(frame)).ms;
}

async function select(context: Context, count = SAMPLES.select): Promise<void> {
  const samples: number[] = [];
  const counted = renders();
  const frame = await previewFrame(context.page);
  await frame.evaluate(watchLongTasks);
  for (let index = 0; index < count; index += 1) {
    samples.push(await selectOnce(context, 3 + index * 7, false));
    context.log(`select ${index}: ${Math.round(samples[index]!)} ms`);
  }
  context.report.select = {
    releaseToButton: series(samples), longTasks: await takeLong(context), renders: { before: counted, after: renders() },
  };
  await clearSelection(frame);
}

async function commentOnce(context: Context, index: number): Promise<{ saveToMark: number; open: number; reloaded: boolean }> {
  const { page } = context;
  await selectOnce(context, index, true);
  const frame = await frameOf(context);
  await arm(frame, { start: "click", until: { kind: "selector", selector: BOX }, timeoutMs: LONG });
  await frame.locator(BUTTON).click({ timeout: LONG });
  const open = (await awaitProbe(frame)).ms;
  await frame.locator("[data-okf-comment-compose-input]").fill(`Lorem ipsum review comment ${index}.`);
  await pause(300);
  const before = (await frame.evaluate(readPageState))!.marks;
  const saved = await timed(context, {
    start: "click", startOn: "[data-okf-comment-compose-save]",
    until: { kind: "moreMarks", box: BOX, before }, timeoutMs: LONG,
  }, () => frame.locator("[data-okf-comment-compose-save]").click({ timeout: LONG }));
  await pause(1_500);
  return { saveToMark: saved.ms, open, reloaded: saved.reloaded };
}

async function comment(context: Context, count = SAMPLES.comment): Promise<void> {
  const samples: number[] = [];
  const opens: number[] = [];
  let reloaded = 0;
  const counted = renders();
  const frame = await frameOf(context);
  await frame.evaluate(watchLongTasks);
  const before = await tree();
  const start = Date.now();
  for (let index = 0; index < count; index += 1) {
    const result = await commentOnce(context, 11 + index * 9);
    if (result.reloaded) reloaded += 1;
    samples.push(result.saveToMark);
    opens.push(result.open);
    context.log(`comment ${index}: box ${Math.round(result.open)} ms, save ${Math.round(result.saveToMark)} ms`);
    await settled(context.document);
  }
  context.report.comment = {
    buttonToBox: series(opens), saveToHighlight: series(samples), longTasks: await takeLong(context),
    reloadedDuringSave: reloaded, renders: { before: counted, after: renders() },
    cpu: cpuBetween(before, await tree(), (Date.now() - start) / 1000),
  };
}

async function setEditMode(context: Context, on: boolean): Promise<number> {
  const frame = await frameOf(context);
  const wanted = on ? "on" : "off";
  if (await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode")) === wanted) return 0;
  await arm(frame, {
    start: "click",
    until: { kind: "selector", selector: `html[data-sphinx-preview-edit-mode="${wanted}"]` },
    timeoutMs: LONG,
  });
  await frame.locator(TOGGLE).click({ timeout: LONG });
  return (await awaitProbe(frame)).ms;
}

/** Runs in the page: the first sentence of probe paragraph `index`, which its source starts with too. */
function probeStarts(index: number): string {
  const paragraphs = [...document.querySelectorAll("#sphinx-myst-preview-content p")]
    .filter((item) => (item.textContent ?? "").startsWith("Probe ") && !item.closest("li, table"));
  return (paragraphs[index % paragraphs.length]!.textContent ?? "").split(". ")[0] + ".";
}

/** Clicks probe paragraph `index` in edit mode; the ms from the click to its textarea. */
async function openBlock(context: Context, index: number): Promise<{ ms: number; starts: string }> {
  const { page } = context;
  const frame = await frameOf(context);
  await frame.evaluate(probeTarget, { index, words: false });
  await pause(800);
  const target = await frame.evaluate(probeTarget, { index, words: false });
  const starts = await frame.evaluate(probeStarts, index);
  await arm(frame, { start: "click", until: { kind: "selector", selector: EDITOR }, timeoutMs: LONG });
  await click(page, frame, target.from.x + 40, target.from.y);
  return { ms: (await awaitProbe(frame)).ms, starts };
}

/**
 * The two actions of the edit mode that look blocks up in the page: a click on another block with a
 * changed editor open, to that block's editor (the save and its render included), and an arrow key
 * with no editor open, to the new selection.
 */
async function otherBlockAndArrows(context: Context): Promise<{ clickToOtherEditor: unknown; arrowToSelection: unknown }> {
  const { page } = context;
  const clicks: number[] = [];
  for (let round = 0; round < SAMPLES.otherBlock; round += 1) {
    await quiet(context);
    await setEditMode(context, true);
    const from = 60 + round * 11;
    await openBlock(context, from);
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" zq");
    await pause(500);
    const frame = await frameOf(context);
    await frame.evaluate(probeTarget, { index: from + 1, words: false });
    await pause(800);
    const target = await frame.evaluate(probeTarget, { index: from + 1, words: false });
    const starts = await frame.evaluate(probeStarts, from + 1);
    const done = await timed(context, { start: "click", until: { kind: "editorStarts", starts }, timeoutMs: LONG },
      () => click(page, frame, target.from.x + 40, target.from.y));
    clicks.push(done.ms);
    context.log(`type ${round}: another block open in ${Math.round(done.ms)} ms${done.reloaded ? " (reloaded)" : ""}`);
    await settled(context.document);
    await page.keyboard.press("Escape");
    await until("the editor to close", async () => (await (await frameOf(context)).locator(EDITOR).count()) === 0);
  }
  await quiet(context);
  const frame = await frameOf(context);
  const arrows: number[] = [];
  // A first key gives the page a selection to move from.
  await page.keyboard.press("ArrowDown");
  await pause(1_000);
  for (let index = 0; index < SAMPLES.arrow; index += 1) {
    await arm(frame, { start: "keydown", until: { kind: "selectionMoved" }, timeoutMs: LONG });
    await page.keyboard.press("ArrowDown");
    arrows.push((await awaitProbe(frame)).ms);
    context.log(`type: arrow key ${index}: ${Math.round(arrows[index]!)} ms`);
    await pause(200);
  }
  context.log(`type: arrow keys median ${series(arrows).median} ms`);
  await setEditMode(context, false);
  await settled(context.document);
  return { clickToOtherEditor: series(clicks), arrowToSelection: series(arrows) };
}

/**
 * Adds the figures of `otherBlockAndArrows` to the `type` report, already complete without them, so that
 * the other figures measure what they measured before these two were added.
 */
async function addOtherBlockAndArrows(context: Context): Promise<void> {
  const failed = await addLaterFigures(context.report.type as Record<string, unknown>,
    ["clickToOtherEditor", "arrowToSelection"], () => context.save(), () => otherBlockAndArrows(context));
  if (failed === undefined) return;
  context.log(`type: click on another block and arrow keys FAILED, the other figures of type are kept: ${failed}`);
  // The journeys that follow start outside the edit mode, with no editor open.
  try {
    await context.page.keyboard.press("Escape");
    await setEditMode(context, false);
    await settled(context.document);
  } catch (error) {
    context.log(`type: the edit mode was not left: ${String(error)}`);
  }
}

async function type(context: Context, keys = SAMPLES.type, commits = SAMPLES.commit, others = false): Promise<void> {
  const { page } = context;
  const counted = renders();
  const startedAt = performance.now();
  let reloaded = 0;
  const toggle = [await setEditMode(context, true)];
  await settled(context.document);
  const opened: number[] = [];
  const typed: number[] = [];
  const committed: number[] = [];
  let typingCpu: unknown;
  const longTasks: number[] = [];
  for (let round = 0; round < commits; round += 1) {
    await quiet(context);
    toggle.push(await setEditMode(context, true));
    context.log(`type ${round}: opening a block, reloads ${renders().reloads}, edit mode `
      + `${await (await frameOf(context)).evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"))}`);
    const block = await openBlock(context, 20 + round * 13);
    context.log(`type ${round}: block open in ${Math.round(block.ms)} ms`);
    opened.push(block.ms);
    const frame = await frameOf(context);
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" zq");
    await pause(500);
    await frame.evaluate(watchLongTasks);
    const before = await tree();
    const start = Date.now();
    for (let key = 0; key < keys; key += 1) {
      await arm(frame, { start: "keydown", until: { kind: "event", type: "input" }, timeoutMs: LONG });
      await page.keyboard.press("abcdefghijklmnopqrstuvwxyz"[key % 26]!);
      typed.push((await awaitProbe(frame).catch(async (error: unknown) => {
        const state = await (await frameOf(context)).evaluate((selector) => ({
          editor: document.querySelector(selector) !== null, focused: document.activeElement?.tagName,
          mode: document.documentElement.getAttribute("data-sphinx-preview-edit-mode"),
        }), EDITOR);
        throw new Error(`key ${key} of round ${round} never reached an editor (${String(error)}): `
          + `${JSON.stringify(state)}, renders ${JSON.stringify(renders())}`);
      })).ms);
      await pause(120);
    }
    context.log(`type ${round}: keys done, renders ${JSON.stringify(renders())}`);
    typingCpu = cpuBetween(before, await tree(), (Date.now() - start) / 1000);
    longTasks.push(...await takeLong(context));
    // What the host does between the commit and the rendered block, for the report.
    const timeline: string[] = [];
    let seen = "";
    const pressed = Date.now();
    const watch = setInterval(() => {
      const preview = getActivePreviewForTests();
      const now = `loads ${preview?.htmlAssignments} patches ${preview?.contentPatches} `
        + `${preview?.phase} pageReady ${preview?.webviewReady}`;
      if (now !== seen) timeline.push(`${Date.now() - pressed} ms: ${now}`);
      seen = now;
    }, 50);
    const done = await timed(context, {
      start: "keydown",
      until: { kind: "paragraph", starts: block.starts, contains: " zq", editorGone: true },
      timeoutMs: LONG,
    }, () => page.keyboard.press("Control+Enter"));
    await quiet(context);
    clearInterval(watch);
    context.log(`type ${round}: commit shown at ${Math.round(done.ms)} ms; host: ${timeline.join("; ")}`);
    committed.push(done.ms);
    if (done.reloaded) reloaded += 1;
    context.log(`type ${round}: open ${Math.round(block.ms)} ms, commit ${Math.round(committed[round]!)} ms, `
      + `keys median ${series(typed.slice(-keys)).median} ms`);
    await settled(context.document);
  }
  await quiet(context);
  toggle.push(await setEditMode(context, false));
  context.report.type = {
    editModeToggle: toggle.map(Math.round),
    // The leaving toggle, after the commits: the long one, lost in the median of `editModeToggle`.
    editModeLeave: toggle.slice(-1).map(Math.round),
    blockOpen: series(opened), keyToCharacter: series(typed),
    commitToRender: series(committed), longTasks, typingCpu, reloadedDuringCommit: reloaded,
    renders: { before: counted, after: renders() }, patches: patchesSince(startedAt),
  };
  if (others) await addOtherBlockAndArrows(context);
}

async function live(context: Context, count = SAMPLES.live): Promise<void> {
  const { page, document } = context;
  await quiet(context);
  const editor = await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
  const line = document.getText().split("\n").findIndex((text) => text.startsWith("Livemarker paragraph."));
  assert.ok(line >= 0);
  const end = document.lineAt(line).range.end;
  editor.selection = new vscode.Selection(end, end);
  editor.revealRange(new vscode.Range(end, end), vscode.TextEditorRevealType.InCenter);
  await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
  await page.evaluate(() => {
    const holder = window as unknown as { __key?: number; __keyWatch?: boolean };
    if (holder.__keyWatch) return;
    holder.__keyWatch = true;
    window.addEventListener("keydown", (event) => { holder.__key = performance.timeOrigin + event.timeStamp; }, true);
  });
  await page.keyboard.type(" ");
  await pause(1_000);
  await settled(document);
  const frame = await frameOf(context);
  await frame.evaluate(() => window.scrollTo(0, 0));
  await pause(500);
  const counted = renders();
  const startedAt = performance.now();
  let reloaded = 0;
  const samples: number[] = [];
  let typed = "";
  await frame.evaluate(watchLongTasks);
  const before = await tree();
  const start = Date.now();
  for (let index = 0; index < count; index += 1) {
    const letter = "qzxkwvjyfg"[index % 10]!;
    typed += letter;
    const probe = await timed(context, {
      until: { kind: "paragraph", starts: "Livemarker paragraph.", contains: typed, editorGone: false }, timeoutMs: LONG,
    }, () => page.keyboard.press(letter));
    if (probe.reloaded) reloaded += 1;
    const key = await page.evaluate(() => (window as unknown as { __key: number }).__key);
    samples.push(probe.end - key);
    context.log(`live ${index}: ${Math.round(samples[index]!)} ms`);
    await pause(2_500);
    await settled(document);
  }
  context.report.live = {
    keyToPreview: series(samples), longTasks: await takeLong(context), reloadedDuringKey: reloaded,
    renders: { before: counted, after: renders() }, patches: patchesSince(startedAt),
    cpu: cpuBetween(before, await tree(), (Date.now() - start) / 1000),
  };
}

/** Runs in the page: the id of an unresolved comment thread (the `index`th highlight), or null when there is none. */
function threadChoice({ index }: { index: number }): string | null {
  const marks = [...document.querySelectorAll("mark[data-okf-comment-thread]:not([data-okf-comment-resolved])")];
  return marks[index % Math.max(1, marks.length)]?.getAttribute("data-okf-comment-thread") ?? null;
}

/** Runs in the page: brings the unresolved highlight of the thread `id` to the middle and gives where to click. */
function threadTarget({ id }: { id: string }): { x: number; y: number } | null {
  const mark = [...document.querySelectorAll("mark[data-okf-comment-thread]:not([data-okf-comment-resolved])")]
    .find((candidate) => candidate.getAttribute("data-okf-comment-thread") === id);
  if (!mark) return null;
  mark.scrollIntoView({ block: "center", behavior: "instant" });
  const rect = mark.getClientRects()[0] ?? mark.getBoundingClientRect();
  return { x: rect.left + Math.min(rect.width / 2, 20), y: rect.top + rect.height / 2 };
}

/**
 * The time from the click on Reply, Resolve, Reopen and Delete in the popover of a thread to the change shown
 * (one more message, the resolved state, the open state, the popover gone). Each sample is one thread
 * going through the actions, found by its id. The generated threads are in a comments file: the first
 * reply moves the thread into the document (REVIEW-049) and is reported as the first action (move); a
 * second reply, on a thread now in the document, is the Reply.
 */
async function thread(context: Context, count = SAMPLES.thread): Promise<void> {
  const { page } = context;
  const firstActions: number[] = [];
  const replies: number[] = [];
  const resolves: number[] = [];
  const reopens: number[] = [];
  const deletes: number[] = [];
  const counted = renders();
  let reloaded = 0;
  let frame = await frameOf(context);
  await frame.evaluate(watchLongTasks);
  const act = async (selector: string, change: ProbeRequest["until"], into: number[], name: string): Promise<void> => {
    frame = await frameOf(context);
    const done = await timed(context, { start: "click", startOn: selector, until: change, timeoutMs: LONG },
      () => frame.locator(`${POPOVER} ${selector}`).click({ timeout: LONG }));
    if (done.reloaded) reloaded += 1;
    into.push(done.ms);
    context.log(`thread ${name}: ${Math.round(done.ms)} ms`);
    await settled(context.document);
    await pause(500);
  };
  for (let index = 0; index < count; index += 1) {
    await quiet(context);
    frame = await frameOf(context);
    // The thread of the round is chosen once, by its id; a document with no unresolved highlight gets one first.
    let id = await frame.evaluate(threadChoice, { index });
    if (id === null) {
      await commentOnce(context, 11);
      await settled(context.document);
      frame = await frameOf(context);
      id = await frame.evaluate(threadChoice, { index });
    }
    assert.ok(id !== null, "an unresolved comment thread to act on");
    context.log(`thread round ${index}: ${id}`);
    const open = async (): Promise<void> => {
      frame = await frameOf(context);
      await pause(800);
      const target = await frame.evaluate(threadTarget, { id: id! });
      assert.ok(target, `the highlight of thread ${id}`);
      await pause(300);
      await click(page, frame, target.x, target.y);
      await until("the thread popover", async () => (await frame.locator(POPOVER).count()) === 1);
    };
    const reply = async (into: number[], name: string): Promise<void> => {
      const messages = await frame.locator(ENTRY).count();
      await frame.locator("[data-okf-comment-reply-input]").fill(`Lorem ipsum thread ${name} ${index}.`);
      await act("[data-okf-comment-reply-send]", { kind: "count", selector: ENTRY, atLeast: messages + 1 }, into, name);
    };
    await open();
    await reply(firstActions, "first action (move)");
    // The first action moved the thread into the document: the page may have drawn it again.
    if (await frame.locator(POPOVER).count() !== 1) await open();
    await reply(replies, "reply");
    await act("[data-okf-comment-resolve]", { kind: "selector", selector: `${POPOVER}[data-okf-comment-resolved]` },
      resolves, "resolve");
    await act("[data-okf-comment-resolve]", { kind: "gone", selector: `${POPOVER}[data-okf-comment-resolved]` },
      reopens, "reopen");
    await frame.locator(`${POPOVER} [data-okf-comment-delete]`).click({ timeout: LONG });
    await act("[data-okf-comment-delete-yes]", { kind: "gone", selector: POPOVER }, deletes, "delete");
  }
  context.report.thread = {
    firstAction: series(firstActions), reply: series(replies), resolve: series(resolves), reopen: series(reopens), delete: series(deletes),
    longTasks: await takeLong(context), reloadedDuringAction: reloaded, renders: { before: counted, after: renders() },
  };
}

// -------------------------------------------------------------------------------------- profiles

async function post<T>(session: inspector.Session, method: string, params?: object): Promise<T> {
  return new Promise((resolve, reject) => session.post(method, params, (error, result) =>
    (error ? reject(error) : resolve(result as T))));
}

/** One journey sample under both profilers. */
async function profiled(context: Context, action: () => Promise<unknown>): Promise<unknown> {
  const session = new inspector.Session();
  session.connect();
  await post(session, "Profiler.enable");
  await post(session, "Profiler.setSamplingInterval", { interval: 1_000 });
  await post(session, "Profiler.start");
  let result: unknown;
  const renderer = await profileRenderer(context.browser, context.page, async () => {
    result = await action();
  });
  const { profile } = await post<{ profile: { nodes: CpuNode[]; samples: number[]; timeDeltas: number[] } }>(
    session, "Profiler.stop");
  session.disconnect();
  return { result, renderer, extensionHost: hotSpotsOf(profile.nodes, profile.samples, profile.timeDeltas, 12) };
}

async function profiles(context: Context): Promise<void> {
  const out: Record<string, unknown> = {};
  context.report.profiles = out;
  const silent: Context = { ...context, report: {}, log: context.log };
  const actions: Record<Journey, () => Promise<unknown>> = {
    open: async () => {
      const result = await openOnce(context);
      return { first: result.first, complete: result.complete };
    },
    scroll: async () => { await scroll(silent, 8); return silent.report.scroll; },
    select: async () => { await select(silent, 2); return silent.report.select; },
    comment: async () => { await comment(silent, 1); return silent.report.comment; },
    type: async () => { await type(silent, 6, context.run.profileCommits ?? 1); return silent.report.type; },
    live: async () => { await live(silent, 2); return silent.report.live; },
    thread: async () => { await thread(silent, 1); return silent.report.thread; },
  };
  for (const journey of context.run.journeys) {
    if (journey !== "open" && !getActivePreviewForTests()) await openOnce(context);
    out[journey] = await profiled(context, actions[journey]);
    context.save();
    context.log(`profiled ${journey}`);
  }
}

// --------------------------------------------------------------------------------------- session

async function hostMemory(): Promise<Record<string, number>> {
  const session = new inspector.Session();
  session.connect();
  await post(session, "HeapProfiler.collectGarbage");
  session.disconnect();
  const memory = process.memoryUsage();
  const mb = (value: number): number => Math.round(value / 104857.6) / 10;
  return { rssMB: mb(memory.rss), heapUsedMB: mb(memory.heapUsed), externalMB: mb(memory.external) };
}

const summary = (list: ProcessInfo[]): unknown[] =>
  list.map(({ role, pid, workingSetMB, privateMB }) => ({ role, pid, workingSetMB, privateMB }));

async function session(context: Context, other: vscode.TextDocument): Promise<void> {
  const { page, run } = context;
  // VS Code disposes the model of a closed document after a while: each cycle opens it again.
  const uri = context.document.uri;
  const otherUri = other.uri;
  let document = context.document;
  const cycles: unknown[] = [];
  const minutes = run.sessionMinutes ?? 10;
  const result: Record<string, unknown> = { minutes, atStart: { host: await hostMemory(), processes: summary(await tree()) }, cycles };
  context.report.session = result;
  const started = Date.now();
  for (let cycle = 0; Date.now() - started < minutes * 60_000; cycle += 1) {
    const cycleStart = Date.now();
    const before = await tree();
    document = await vscode.workspace.openTextDocument(uri);
    other = await vscode.workspace.openTextDocument(otherUri);
    context.document = document;
    await openSidePreview(document);
    await settled(document);
    await live(context, 3);
    await comment(context, 1);
    await openStudioEditor(other.uri);
    await pause(3_000);
    await settled(other);
    await type({ ...context, document: other, report: {} }, 8, 1);
    const frame = await previewFrame(page, other.uri.toString());
    const webview = await webviewMemory(page, frame);
    const open = await tree();
    // Undo the cycle's edits so that every cycle works on the same documents.
    for (const edited of [document, other]) {
      await vscode.window.showTextDocument(edited, vscode.ViewColumn.One);
      await vscode.commands.executeCommand("workbench.action.files.revert");
    }
    await closeAllEditors();
    await pause(5_000);
    const closed = await tree();
    cycles.push({
      cycle, atMinute: Math.round((Date.now() - started) / 6_000) / 10, seconds: Math.round((Date.now() - cycleStart) / 1000),
      webviewWithPreviewsOpen: webview, host: await hostMemory(), processesOpen: summary(open), processesClosed: summary(closed),
      cpu: cpuBetween(before, closed, (Date.now() - cycleStart) / 1000),
    });
    context.save();
    context.log(`session cycle ${cycle}: ${JSON.stringify((cycles[cycle] as { host: unknown }).host)} ${JSON.stringify(webview)}`);
  }
  const rest = async (): Promise<unknown> => {
    const seconds = run.restSeconds ?? 120;
    await pause(10_000);
    const before = await tree();
    await pause(seconds * 1_000);
    const after = await tree();
    return { seconds, cpu: cpuBetween(before, after, seconds), processes: summary(after), host: await hostMemory() };
  };
  result.restClosed = await rest();
  context.save();
  document = await vscode.workspace.openTextDocument(uri);
  await openSidePreview(document);
  await settled(document);
  const webview = await webviewMemory(page, await previewFrame(page));
  result.restOpen = { ...await rest() as object, webview };
}

// ------------------------------------------------------------------------------------------ main

export async function scenarioPerfComplex(browser: Browser, page: Page): Promise<void> {
  const run = JSON.parse(process.env.STUDIO_PERF_COMPLEX ?? "") as Run;
  const generated = perfComplexDocument(run.size, run.variant);
  const files = { ...generated.files };
  // The session's second document: the same shape at 500 kB from another seed.
  if (run.session) {
    for (const [name, content] of Object.entries(perfComplexDocument("500k", "mix", SECOND_SEED).files)) {
      files[`second/${name}`] = content;
    }
  }
  const fixture = createFixture("perf-complex", files);
  const report: Record<string, unknown> = {
    schema: 1,
    run: { ...run, output: path.basename(run.output) },
    startedAt: new Date().toISOString(),
    environment: {
      vscode: vscode.version, node: process.versions.node, electron: process.versions.electron,
      extension: vscode.extensions.all.find((item) => item.id.endsWith("markdown-okf-schema-studio"))?.packageJSON.version,
      plantumlUseJar: vscode.workspace.getConfiguration("markdownOkfSchemaStudio.plantuml").get("useJar"),
      totalMemoryGB: Math.round(os.totalmem() / 2 ** 30), freeMemoryGB: Math.round(os.freemem() / 2 ** 30),
    },
    document: { ...generated.counts, sha256: perfComplexDigest(generated.files) },
  };
  const save = (): void => {
    fs.mkdirSync(path.dirname(run.output), { recursive: true });
    fs.writeFileSync(run.output, `${JSON.stringify(report, null, 2)}\n`);
  };
  const log = (line: string): void => console.log(`perf-complex ${line}`);
  try {
    initRepository(fixture.directory);
    const uri = vscode.Uri.file(fixture.path(PERF_COMPLEX_FILE));
    await openRepository(fixture.directory, uri);
    const document = await vscode.workspace.openTextDocument(uri);
    const context: Context = { browser, page, run, report, document, save, log };
    if (run.session) {
      await session(context, await vscode.workspace.openTextDocument(vscode.Uri.file(fixture.path(`second/${PERF_COMPLEX_FILE}`))));
    } else if (run.profile) {
      await profiles(context);
    } else {
      const journeys: Record<Exclude<Journey, "open">, () => Promise<void>> = {
        scroll: () => scroll(context), select: () => select(context), comment: () => comment(context),
        type: () => type(context, SAMPLES.type, SAMPLES.commit, true), live: () => live(context), thread: () => thread(context),
      };
      if (run.journeys.includes("open")) await open(context);
      else await openOnce(context);
      save();
      const frame = await previewFrame(page);
      report.memoryAfterOpen = { webview: await webviewMemory(page, frame), processes: summary(await tree()), host: await hostMemory() };
      report.contentChildren = await frame.locator(`${CONTENT} > *`).count();
      for (const journey of run.journeys) {
        if (journey === "open") continue;
        try {
          await journeys[journey]();
        } catch (error) {
          log(`${journey} FAILED: ${String(error)}`);
          report[journey] = { failed: String(error) };
        }
        save();
      }
    }
    report.completedAt = new Date().toISOString();
  } finally {
    save();
    for (const edited of vscode.workspace.textDocuments.filter((item) => item.isDirty)) {
      await vscode.window.showTextDocument(edited);
      await vscode.commands.executeCommand("workbench.action.files.revert");
    }
    await closeAllEditors();
    await fs.promises.rm(fixture.directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    fixture.dispose();
  }
}
