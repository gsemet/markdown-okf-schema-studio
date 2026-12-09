/**
 * Tests of the source/Studio pair decisions (CR 575): what is a split, what the linked pair follows,
 * when it ends, and which record is restored.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  canRestoreSourceStudioPair,
  decideFollow,
  isSourceColumn,
  isSplitOfStudioTab,
  parseSourceStudioPairRecord,
  relinkDocument,
  sourceStudioPairEnds,
  tabKey,
  type PairPane,
  type PairTab,
} from "../../../src/core/navigation/sourceStudioPair";

const studio = (id: string, isPreview = false): PairTab => ({ kind: "studio", documentId: id, markdown: true, isPreview });
const text = (id: string, isPreview = false): PairTab => ({ kind: "text", documentId: id, markdown: true, isPreview });
const plain = (id: string): PairTab => ({ kind: "text", documentId: id, markdown: false, isPreview: false });
const pane = (active: PairTab | undefined, seen: PairTab | undefined = active, extra: PairTab[] = []): PairPane => ({
  tabs: active ? [active, ...extra] : extra,
  active,
  seenKey: tabKey(seen),
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S1
test("a new group whose only tab is a Studio tab of the active Studio tab's document is a split", () => {
  assert.equal(isSplitOfStudioTab({ newGroupTabs: [studio("a")], previousActiveTab: studio("a"), pairExists: false }), true);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S2
test("a group of another document, a text tab, several tabs or an existing pair is no split", () => {
  const base = { newGroupTabs: [studio("a")], previousActiveTab: studio("a"), pairExists: false };
  assert.equal(isSplitOfStudioTab({ ...base, newGroupTabs: [studio("b")] }), false);
  assert.equal(isSplitOfStudioTab({ ...base, newGroupTabs: [text("a")] }), false);
  assert.equal(isSplitOfStudioTab({ ...base, newGroupTabs: [studio("a"), studio("b")] }), false);
  assert.equal(isSplitOfStudioTab({ ...base, previousActiveTab: text("a") }), false);
  assert.equal(isSplitOfStudioTab({ ...base, previousActiveTab: undefined }), false);
  assert.equal(isSplitOfStudioTab({ ...base, pairExists: true }), false);
  assert.equal(isSplitOfStudioTab({ ...base, newGroupTabs: [{ ...studio("a"), markdown: false }] }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-199#S1
test("the lower column is the source pane", () => {
  assert.equal(isSourceColumn(1, 2), true);
  assert.equal(isSourceColumn(2, 1), false);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
test("a Markdown document opened in either pane is followed by the other, in the right role", () => {
  const fromSource = decideFollow({ pairDocument: "a", source: pane(text("b"), text("a")), studio: pane(studio("a")), studioIsActive: false });
  assert.deepEqual(fromSource, { origin: "source", documentId: "b", preview: false, replaceOrigin: false });
  const fromStudio = decideFollow({ pairDocument: "a", source: pane(text("a")), studio: pane(studio("b", true), studio("a")), studioIsActive: true });
  assert.deepEqual(fromStudio, { origin: "studio", documentId: "b", preview: true, replaceOrigin: false });
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S1
test("a Studio tab opened in the source pane, or a text tab in the Studio pane, is replaced", () => {
  assert.equal(decideFollow({ pairDocument: "a", source: pane(studio("b"), text("a")), studio: pane(studio("a")), studioIsActive: false })?.replaceOrigin, true);
  assert.equal(decideFollow({ pairDocument: "a", source: pane(text("a")), studio: pane(text("b"), studio("a")), studioIsActive: true })?.replaceOrigin, true);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S2
test("no document, a non-Markdown file, the pair's own document or an unchanged tab is no following", () => {
  const same = pane(text("a"));
  assert.equal(decideFollow({ pairDocument: "a", source: same, studio: pane(studio("a")), studioIsActive: false }), undefined);
  assert.equal(decideFollow({ pairDocument: "a", source: pane(plain("n.txt"), text("a")), studio: pane(studio("a")), studioIsActive: false }), undefined);
  assert.equal(decideFollow({ pairDocument: "a", source: pane(undefined, text("a")), studio: pane(studio("a")), studioIsActive: false }), undefined);
  assert.equal(decideFollow({ pairDocument: "a", source: pane(studio("a"), text("a")), studio: pane(text("a"), studio("a")), studioIsActive: true }), undefined);
  assert.equal(decideFollow({ pairDocument: "a", source: pane(text("b")), studio: pane(studio("a")), studioIsActive: false }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-200#S2
test("when both panes changed, the active one leads", () => {
  const input = { pairDocument: "a", source: pane(text("b"), text("a")), studio: pane(studio("c"), studio("a")) };
  assert.equal(decideFollow({ ...input, studioIsActive: true })?.documentId, "c");
  assert.equal(decideFollow({ ...input, studioIsActive: false })?.documentId, "b");
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-203#S1
test("the pair ends when a group is gone or a pane has no tab in its role", () => {
  assert.equal(sourceStudioPairEnds({ sourceTabs: undefined, studioTabs: [studio("a")] }), true);
  assert.equal(sourceStudioPairEnds({ sourceTabs: [text("a")], studioTabs: undefined }), true);
  assert.equal(sourceStudioPairEnds({ sourceTabs: [studio("a")], studioTabs: [studio("a")] }), true);
  assert.equal(sourceStudioPairEnds({ sourceTabs: [text("a")], studioTabs: [text("a")] }), true);
  assert.equal(sourceStudioPairEnds({ sourceTabs: [], studioTabs: [studio("a")] }), true);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-203#S2
test("a pane that still holds a tab in its role, with other tabs, keeps the pair", () => {
  assert.equal(sourceStudioPairEnds({ sourceTabs: [plain("n.txt"), text("a")], studioTabs: [studio("a")] }), false);
  assert.equal(sourceStudioPairEnds({ sourceTabs: [text("a")], studioTabs: [plain("n.txt"), studio("b")] }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-201#S1
test("the relink target is the Studio pane's document, unless the source pane shows it", () => {
  assert.equal(relinkDocument({ studioActive: studio("a"), sourceActive: text("b") }), "a");
  assert.equal(relinkDocument({ studioActive: studio("a"), sourceActive: undefined }), "a");
  assert.equal(relinkDocument({ studioActive: studio("a"), sourceActive: text("a") }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-201#S2
test("nothing to relink without a Studio tab of a document in the Studio pane", () => {
  assert.equal(relinkDocument({ studioActive: undefined, sourceActive: text("a") }), undefined);
  assert.equal(relinkDocument({ studioActive: text("a"), sourceActive: text("b") }), undefined);
  assert.equal(relinkDocument({ studioActive: { ...studio("a"), documentId: undefined }, sourceActive: text("b") }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-202#S1
test("a record of two distinct columns is read back and restored over the right tabs", () => {
  assert.deepEqual(parseSourceStudioPairRecord({ sourceViewColumn: 1, studioViewColumn: 2 }), { sourceViewColumn: 1, studioViewColumn: 2 });
  assert.equal(canRestoreSourceStudioPair({ sourceTabs: [text("a")], studioTabs: [studio("a")] }), true);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-202#S2
test("a missing or malformed record, or groups without the right tabs, restore nothing", () => {
  for (const raw of [undefined, null, "x", 3, {}, { sourceViewColumn: 1 }, { sourceViewColumn: 1, studioViewColumn: 1 }, { sourceViewColumn: 0, studioViewColumn: 2 }, { sourceViewColumn: 1.5, studioViewColumn: 2 }, { sourceViewColumn: "1", studioViewColumn: 2 }]) {
    assert.equal(parseSourceStudioPairRecord(raw), undefined, JSON.stringify(raw));
  }
  assert.equal(canRestoreSourceStudioPair({ sourceTabs: undefined, studioTabs: [studio("a")] }), false);
  assert.equal(canRestoreSourceStudioPair({ sourceTabs: [text("a")], studioTabs: [text("a")] }), false);
});
