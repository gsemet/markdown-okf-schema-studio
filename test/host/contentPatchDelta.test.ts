/**
 * A surgical delta of a long document, through the host's public seams: the patch carries the delta
 * and no content, and when the page refuses it the host loads the whole new content.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fullPlanCount } from "../../src/core/preview/contentPatch";
import { nextIdentityOf } from "../shared/previewIdentity";
import { documentOf, sections } from "../core/render/incrementalCorpus";
import { closeHost, type HostSession, openPreview } from "./hostHarness";

const LONG = documentOf(sections(120));
const EDITED = documentOf(sections(120).map((part, at) => at === 40 ? `${part}\nA sentence only the edit has.\n` : part));

async function readyLongPreview(t: TestContext): Promise<HostSession> {
  const host = await openPreview(t.mock.timers, LONG);
  t.after(() => closeHost(t.mock.timers));
  await host.ready();
  await host.settle();
  return host;
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S12
// @tests_req SwRS-MDOKFSTUDIO-WORK-016#S6
test("a delta the page refuses is followed by the whole new content", async (t) => {
  const host = await readyLongPreview(t);
  const assignments = host.assignments.length;
  const from = host.posted.length;
  host.type(EDITED);
  host.tick(40);
  await host.until(() => host.postedSince(from, "previewContentPatch").length > 0, "the content patch");
  const patch = host.postedSince(from, "previewContentPatch")[0]!;
  assert.ok(patch.delta, "a long document is patched by a delta");
  assert.equal(patch.contentHtml, "", "the delta carries the update: no content is sent with it");
  assert.equal(host.assignments.length, assignments, "no document is loaded yet");

  // The page cannot apply it: it reports the failure.
  await host.fromPage({ type: "previewContentPatchReceived", ...nextIdentityOf(patch) });
  await host.fromPage({ type: "previewContentPatchFailed", ...nextIdentityOf(patch) });
  await host.until(() => host.assignments.length > assignments, "the host loads the document again");
  await host.settle();
  assert.equal(host.assignments.length, assignments + 1, "the host loads the document again");
  const loaded = host.assignments.at(-1)!;
  assert.match(loaded, /A sentence only the edit has\./u, "the new text is in it");
  for (const index of [1, 40, 80, 120]) {
    assert.match(loaded, new RegExp(`Body paragraph ${index} with`, "u"), `section ${index} is in it`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
test("CR632: the delta is planned first, and the full plan runs only when there is no delta", async (t) => {
  const host = await readyLongPreview(t);
  const plans = fullPlanCount();
  const from = host.posted.length;
  host.type(EDITED);
  host.tick(40);
  await host.until(() => host.postedSince(from, "previewContentPatch").length > 0, "the content patch");
  assert.ok(host.postedSince(from, "previewContentPatch")[0]!.delta, "the edit is a delta");
  assert.equal(fullPlanCount() - plans, 0, "a delta is sent without a full plan");
  await host.fromPage({ type: "previewContentPatchReceived", ...nextIdentityOf(host.postedSince(from, "previewContentPatch")[0]!) });
  await host.fromPage({ type: "previewReady", ...nextIdentityOf(host.postedSince(from, "previewContentPatch")[0]!) });

  // A first formula changes the shell of the page: there is no delta, and the full plan runs once.
  const nextPlans = fullPlanCount();
  const nextFrom = host.posted.length;
  const assignments = host.assignments.length;
  host.type(`${EDITED}\nA formula $x^2$ at the end.\n`);
  host.tick(40);
  await host.until(() => host.assignments.length > assignments, "the load of the page");
  assert.equal(host.postedSince(nextFrom, "previewContentPatch").length, 0, "no patch is sent");
  assert.equal(fullPlanCount() - nextPlans, 1, "the full plan runs once, because there is no delta");
});
