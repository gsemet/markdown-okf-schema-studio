/**
 * Host tests of the source/Studio pair against the fake `vscode` module: how it reads editor tabs,
 * and that an activation without a pair answers as no pair (the Studio panes keep their own
 * anchor mode and open links where they always did).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

// The harness first: it installs the fake `vscode` module the production imports below need.
import { fake, workspaceRoot } from "./lifeReqHarness";
import { SourceStudioPair, readPairTab } from "../../src/host-vscode/sourceStudioPair";

const vscode = fake.vscode as unknown as typeof import("vscode");
const STUDIO_TYPE = "markdown-okf-schema-studio.editor";
const tab = (input: unknown, isPreview = false): import("vscode").Tab => ({ input, isPreview, label: "x", isActive: true } as never);

// @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S2
test("the pair reads a Studio tab, a text tab and any other tab by the input kind and the file extension", () => {
  const md = vscode.Uri.file("C:/docs/a.md");
  const txt = vscode.Uri.file("C:/docs/a.txt");
  assert.deepEqual(readPairTab(tab(new vscode.TabInputCustom(md, STUDIO_TYPE), true)), { kind: "studio", documentId: md.toString(), markdown: true, isPreview: true });
  assert.deepEqual(readPairTab(tab(new vscode.TabInputText(md))), { kind: "text", documentId: md.toString(), markdown: true, isPreview: false });
  assert.equal(readPairTab(tab(new vscode.TabInputText(txt))).markdown, false, "a .txt file is no Markdown document");
  assert.equal(readPairTab(tab(new vscode.TabInputCustom(md, "other.editor"))).kind, "other", "another custom editor is not Studio");
  assert.equal(readPairTab(tab(new vscode.TabInputTextDiff(md, md))).kind, "other", "a diff is no pair tab");
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-201#S2
test("with no pair, no pane is the Studio pane, no link is imposed and a mode change does nothing", () => {
  const pair = new SourceStudioPair({
    manager: {} as never,
    studioSelections: {} as never,
    logger: { error: () => undefined } as never,
    state: { get: () => undefined, update: () => Promise.resolve() } as never,
    startingLink: () => true,
  });
  assert.equal(pair.exists, false);
  assert.equal(pair.linked, undefined);
  assert.equal(pair.isStudioPane(2), false);
  assert.equal(pair.linkForNewStudioTab(2), undefined);
  assert.equal(pair.paneForLinks(), undefined);
  pair.anchorModeChanged(2, true);
  assert.equal(pair.exists, false);
});

// ---------------------------------------------------------------------------------------------
// A pair on stable groups (the shared fake builds new group objects at each read; the pair keeps groups by identity).
// ---------------------------------------------------------------------------------------------

interface PairGroup {
  viewColumn: number;
  tabs: unknown[];
  activeTab: unknown;
}

const groupTab = (input: unknown, isPreview = false): unknown => ({ input, isPreview, label: "x", isActive: true });

function mdFile(name: string): import("vscode").Uri {
  const file = path.join(workspaceRoot, name);
  fs.writeFileSync(file, `# ${name}\n`);
  return vscode.Uri.file(file);
}

async function withGroups(
  groups: PairGroup[],
  record: unknown,
  body: (api: { pair: SourceStudioPair; fire: () => void; updates: unknown[] }) => Promise<void>,
): Promise<void> {
  const window = fake.vscode.window as unknown as Record<string, unknown>;
  const original = Object.getOwnPropertyDescriptor(window, "tabGroups");
  const listeners: Array<() => void> = [];
  const subscribe = (listener: () => void): { dispose: () => void } => {
    listeners.push(listener);
    return { dispose: () => undefined };
  };
  const tabGroups = {
    get all() { return groups; },
    get activeTabGroup() { return groups[0]; },
    onDidChangeTabGroups: subscribe,
    onDidChangeTabs: subscribe,
    close: () => Promise.resolve(true),
  };
  Object.defineProperty(window, "tabGroups", { value: tabGroups, configurable: true, writable: true });
  const updates: unknown[] = [];
  const pair = new SourceStudioPair({
    manager: { latest: () => undefined, events: { onVisibleEditorsChanged: () => undefined } } as never,
    studioSelections: { expect: () => undefined } as never,
    logger: { error: (message: string, error: unknown) => { throw new Error(message + String(error)); } } as never,
    state: { get: () => record, update: (_key: string, value: unknown) => { updates.push(value); return Promise.resolve(); } } as never,
    startingLink: () => true,
  });
  const disposables = pair.start();
  try {
    await body({ pair, updates, fire: () => listeners.forEach((listener) => listener()) });
  } finally {
    for (const disposable of disposables) disposable.dispose();
    if (original) Object.defineProperty(window, "tabGroups", original);
  }
}

const until = async (what: string, condition: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`timed out waiting for ${what}`);
};

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 60));

function restoredLayout(a: import("vscode").Uri): { groups: PairGroup[]; source: PairGroup; studio: PairGroup } {
  const sourceTab = groupTab(new vscode.TabInputText(a));
  const studioTab = groupTab(new vscode.TabInputCustom(a, STUDIO_TYPE));
  const source: PairGroup = { viewColumn: 1, tabs: [sourceTab], activeTab: sourceTab };
  const studio: PairGroup = { viewColumn: 2, tabs: [studioTab], activeTab: studioTab };
  return { groups: [source, studio], source, studio };
}

// @tests_req SwRS-MDOKFSTUDIO-LIFE-202#S1
test("a restored pair opens, moves and closes nothing, and the tabs that follow it are not read as a split", async () => {
  const a = mdFile("restore-a.md");
  const { groups } = restoredLayout(a);
  const before = fake.controls.executedCommands.length;
  const closedBefore = fake.controls.closedTabs.length;
  await withGroups(groups, { sourceViewColumn: 1, studioViewColumn: 2 }, async ({ pair, fire, updates }) => {
    assert.equal(pair.exists, true, "the pair is back from its record");
    assert.equal(pair.linked, true);
    assert.equal(pair.isStudioPane(2), true);
    assert.equal(pair.isStudioPane(1), false);
    // A third group showing a Studio tab of the same document, as a reload lays the groups out: no new pair, no change.
    const third: PairGroup = { viewColumn: 3, tabs: [], activeTab: undefined };
    const thirdTab = groupTab(new vscode.TabInputCustom(a, STUDIO_TYPE));
    third.tabs = [thirdTab];
    third.activeTab = thirdTab;
    groups.push(third);
    fire();
    await settled();
    assert.equal(pair.exists, true);
    assert.equal(pair.isStudioPane(2), true, "the pair keeps its own groups");
    assert.equal(pair.isStudioPane(3), false, "a Studio tab of the pair's document in a new group is not a split");
    assert.equal(fake.controls.executedCommands.length, before, "the restore and the events that follow open nothing");
    assert.equal(fake.controls.closedTabs.length, closedBefore, "and close nothing");
    assert.deepEqual(updates.filter((value) => value === undefined), [], "the record is kept");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-202#S1
test("a record whose groups lost their roles is dropped and restores no pair", async () => {
  const a = mdFile("restore-lost.md");
  const { groups, studio } = restoredLayout(a);
  studio.tabs = [groupTab(new vscode.TabInputText(a))];
  studio.activeTab = studio.tabs[0];
  await withGroups(groups, { sourceViewColumn: 1, studioViewColumn: 2 }, async ({ pair, updates }) => {
    assert.equal(pair.exists, false);
    assert.deepEqual(updates, [undefined], "the record is cleared");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
test("the tab kind of the opening reaches the other pane: a preview tab opens a preview tab, a kept tab a kept tab", async () => {
  const a = mdFile("kind-a.md");
  const b = mdFile("kind-b.md");
  const c = mdFile("kind-c.md");
  const d = mdFile("kind-d.md");
  const { groups, source, studio } = restoredLayout(a);
  await withGroups(groups, { sourceViewColumn: 1, studioViewColumn: 2 }, async ({ fire }) => {
    const opened = (): Array<{ id: string; options: Record<string, unknown> }> => fake.controls.executedCommands
      .filter((command) => command.id === "vscode.openWith")
      .map((command) => ({ id: command.id, options: command.args[2] as Record<string, unknown> }));
    // A preview tab of b in the source pane: the Studio pane gets a preview tab.
    const previewTab = groupTab(new vscode.TabInputText(b), true);
    source.tabs = [...source.tabs, previewTab];
    source.activeTab = previewTab;
    fire();
    await until("the Studio pane's opening of b", () => opened().length === 1);
    assert.equal(opened()[0]!.options.preview, true);
    assert.equal(opened()[0]!.options.viewColumn, 2);
    await settled();
    // A kept tab of c: a kept tab.
    const keptTab = groupTab(new vscode.TabInputText(c), false);
    source.tabs = [...source.tabs, keptTab];
    source.activeTab = keptTab;
    fire();
    await until("the Studio pane's opening of c", () => opened().length === 2);
    assert.equal(opened()[1]!.options.preview, false);
    await settled();
    // The same from the Studio pane: its preview tab is shown as a preview tab in the source pane.
    const shownBefore = fake.controls.shownTextOptions.length;
    const studioPreview = groupTab(new vscode.TabInputCustom(d, STUDIO_TYPE), true);
    studio.tabs = [...studio.tabs, studioPreview];
    studio.activeTab = studioPreview;
    fire();
    await until("the source pane's opening of d", () => fake.controls.shownTextOptions.length === shownBefore + 1);
    const shown = fake.controls.shownTextOptions[shownBefore] as Record<string, unknown>;
    assert.equal(shown.preview, true);
    assert.equal(shown.viewColumn, 1);
  });
});
