import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createFocusWorkTracker, focusGroupCommand, groupsToUnlock } from "../../src/host-vscode/groupFocus";

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S6
test("a group position that exists maps to its focus command", () => {
  assert.equal(focusGroupCommand(1, 2), "workbench.action.focusFirstEditorGroup");
  assert.equal(focusGroupCommand(2, 2), "workbench.action.focusSecondEditorGroup");
  assert.equal(focusGroupCommand(3, 3), "workbench.action.focusThirdEditorGroup");
});

test("a position past the last group gets no command, because the command would create a group", () => {
  // The user's group moved from position 3 to 2 when the empty preview group closed.
  assert.equal(focusGroupCommand(3, 2), undefined);
  assert.equal(focusGroupCommand(1, 0), undefined);
});

test("positions outside the supported range or not known get no command", () => {
  assert.equal(focusGroupCommand(undefined, 3), undefined);
  assert.equal(focusGroupCommand(0, 3), undefined);
  assert.equal(focusGroupCommand(9, 9), undefined);
  assert.equal(focusGroupCommand(1.5, 3), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S6
// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S3
test("only a free group open when the preview closed is unlocked, never a new group at the same column", () => {
  const closedPreview = { viewColumn: 2, free: true };
  const newPreview = { viewColumn: 2, free: true };
  const isFree = (group: { free: boolean }): boolean => group.free;
  assert.deepEqual(groupsToUnlock([closedPreview], 2, [closedPreview], isFree), [closedPreview], "the empty locked group");
  assert.deepEqual(groupsToUnlock([closedPreview], 2, [newPreview], isFree), [], "its group closed; a new one took the column");
  assert.deepEqual(groupsToUnlock([closedPreview], 2, [closedPreview, newPreview], isFree), [closedPreview],
    "only the known one of two empty groups");
  const occupied = { viewColumn: 2, free: false };
  assert.deepEqual(groupsToUnlock([occupied], 2, [occupied], isFree), [], "a live preview occupies it");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-025#S7
test("a stale column falls back to every free group, and a free group at the column wins", () => {
  const shifted = { viewColumn: 1, free: true };
  const other = { viewColumn: 2, free: true };
  const isFree = (group: { free: boolean }): boolean => group.free;
  assert.deepEqual(groupsToUnlock([shifted], 2, [shifted], isFree), [shifted], "the group shifted left of its recorded column");
  assert.deepEqual(groupsToUnlock([shifted, other], 2, [shifted, other], isFree), [other], "the group at the column");
});

test("CR 041: settled() waits for every tracked focus job, also one that starts while waiting", async () => {
  const tracker = createFocusWorkTracker(5, () => 0);
  const order: string[] = [];
  let finishFirst = (): void => undefined;
  tracker.track(new Promise<void>((resolve) => { finishFirst = resolve; }));
  assert.equal(tracker.pending(), 1);
  const waiting = tracker.settled().then(() => order.push("settled"));
  await Promise.resolve();
  let finishSecond = (): void => undefined;
  tracker.track(new Promise<void>((resolve) => { finishSecond = resolve; }));
  finishFirst();
  order.push("first done");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(order, ["first done"], "the second job still runs");
  finishSecond();
  await waiting;
  assert.deepEqual(order, ["first done", "settled"]);
  assert.equal(tracker.pending(), 0);
});

test("CR 041: a failed focus job settles too; settled() with nothing pending resolves at once", async () => {
  const tracker = createFocusWorkTracker(5, () => 0);
  tracker.track(Promise.reject(new Error("command failed")));
  await tracker.settled();
  assert.equal(tracker.pending(), 0);
  await tracker.settled();
});

test("CR 041: the focus log keeps the last moves with their time, filtered by a start time", () => {
  let clock = 100;
  const tracker = createFocusWorkTracker(2, () => clock);
  tracker.record("workbench.action.focusFirstEditorGroup");
  clock = 200;
  tracker.record("workbench.action.focusSecondEditorGroup");
  clock = 300;
  tracker.record("workbench.action.focusFirstEditorGroup (restore)");
  assert.deepEqual(tracker.moves(), [
    { at: 200, command: "workbench.action.focusSecondEditorGroup" },
    { at: 300, command: "workbench.action.focusFirstEditorGroup (restore)" },
  ]);
  assert.deepEqual(tracker.moves(250).map((move) => move.at), [300]);
});
