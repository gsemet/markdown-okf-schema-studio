/**
 * Host tests of CR-742 on the first render of a preview: it skips the typing delay, its pending page
 * is written once, and it does not wait for the lock of the editor group.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test, type TestContext } from "node:test";

// The harness first: it installs the fake `vscode` module the production imports below need.
import {
  COMMAND_ID, fake, type FakeWebviewPanel, setRenderOverrideForTests, start, type Studio, Uri, workspaceRoot, writeFile,
} from "./lifeReqHarness";

const SOURCE = "# Title\n\nText.\n";
const LOCK = "workbench.action.lockEditorGroup";
const STATUS_PAGE = /data-sphinx-preview-status-page/u;

/** Replaces the render, which ends when the test lets it; returns the texts asked and the release. */
function heldRender(): { asked: string[]; release: () => void } {
  const asked: string[] = [];
  let release!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  setRenderOverrideForTests(async (source) => {
    asked.push(source);
    await released;
    return { html: "<p data-sphinx-source-line=\"1\">done</p>" };
  });
  return { asked, release };
}

/** Opens a side preview without waiting; resolves with its panel once it exists. */
async function openPanel(studio: Studio): Promise<{ panel: FakeWebviewPanel; command: Promise<unknown> }> {
  const before = fake.controls.panels.length;
  const command = studio.runCommand(COMMAND_ID);
  command.catch(() => undefined);
  await studio.until(() => fake.controls.panels.length > before, "the preview panel");
  return { panel: fake.controls.panels.at(-1)!, command };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-010#S1
test("the first render starts without the typing delay; the render of a later edit keeps it", async (t) => {
  const studio = start(t);
  const asked: string[] = [];
  setRenderOverrideForTests(async (source) => {
    asked.push(source);
    return { html: "<p data-sphinx-source-line=\"1\">done</p>" };
  });
  const document = await studio.show(writeFile(SOURCE));
  const { panel } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render, with the clock still");
  await studio.renderDone(panel);
  fake.controls.changeDocument(document, "# Edited\n");
  await studio.settle();
  assert.equal(asked.length, 1, "no render before the typing delay");
  await studio.advance(100);
  assert.equal(asked.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-008#S4
test("a first render that fails replaces the pending page with the error page", async (t) => {
  const studio = start(t);
  setRenderOverrideForTests(() => Promise.reject(new Error("first render broke")));
  await studio.show(writeFile(SOURCE));
  const { panel } = await openPanel(studio);
  await studio.until(() => panel.htmlAssignments.at(-1)!.includes("first render broke"), "the error page");
  await studio.settle();
  const pendingPages = panel.htmlAssignments.filter((html) => html.includes('<aside data-sphinx-preview-status="pending"'));
  assert.equal(pendingPages.length, 1, "the pending page is written once");
  assert.match(panel.htmlAssignments.at(-1)!, /<aside data-sphinx-preview-status="error"[\s\S]*first render broke/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-010#S2
test("a source deleted during the first render replaces the pending page with the missing-source page", async (t) => {
  const studio = start(t);
  const { asked, release } = heldRender();
  const filePath = writeFile(SOURCE);
  await studio.show(filePath);
  const { panel } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render");
  fs.rmSync(filePath);
  studio.dependencyWatcherOf(workspaceRoot).deleted.fire(Uri.file(filePath));
  await studio.settle();
  assert.match(panel.htmlAssignments.at(-1)!, /source was deleted/u);
  release();
});

/** The panels of this test are the active ones, alone in their group: their group gets locked. */
function activePanels(t: TestContext, lock: () => unknown): void {
  const window = fake.vscode.window as unknown as { createWebviewPanel: (...args: unknown[]) => { active: boolean } };
  const createPanel = window.createWebviewPanel;
  window.createWebviewPanel = (...args: unknown[]) => {
    const panel = createPanel(...args);
    panel.active = true;
    return panel;
  };
  fake.controls.commands.set(LOCK, lock);
  t.after(() => {
    window.createWebviewPanel = createPanel;
    fake.controls.commands.delete(LOCK);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S1
test("the first render does not wait for the group lock, and the group is locked when the command completes", async (t) => {
  let asked = false;
  let unlock!: () => void;
  const locked = new Promise<void>((resolve) => { unlock = resolve; });
  activePanels(t, () => { asked = true; return locked; });
  const studio = start(t);
  await studio.show(writeFile(SOURCE));
  const { panel, command } = await openPanel(studio);
  let completed = false;
  void command.then(() => { completed = true; });
  await studio.renderDone(panel);
  assert.ok(asked, "the lock was asked");
  await studio.settle();
  assert.equal(completed, false, "the command still waits for the lock");
  unlock();
  await studio.until(() => completed, "the command");
  assert.notEqual([...studio.manager.sessions()].at(-1)!.lockedColumn, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S1
test("a lock command that fails leaves the preview rendered", async (t) => {
  activePanels(t, () => Promise.reject(new Error("no lock")));
  const studio = start(t);
  await studio.show(writeFile(SOURCE));
  const { panel, command } = await openPanel(studio);
  await studio.renderDone(panel);
  await command;
  assert.doesNotMatch(panel.htmlAssignments.at(-1)!, STATUS_PAGE);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S1
test("a group lock that fails before the render ends is reported by the command, never as unhandled", async (t) => {
  const studio = start(t);
  const { asked, release } = heldRender();
  t.mock.method(studio.manager, "lockNewGroup", () => Promise.reject(new Error("lock failed")));
  await studio.show(writeFile(SOURCE));
  const { panel, command } = await openPanel(studio);
  await studio.until(() => asked.length === 1, "the first render");
  await studio.settle();
  release();
  await studio.renderDone(panel);
  await assert.rejects(command, /lock failed/u);
});
