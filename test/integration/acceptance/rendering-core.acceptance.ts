/**
 * Acceptance of the delivery use case "an agent writes a document that Studio renders" in a trusted
 * window: the plugin's skills are installed as an agent host installs them, every complete example of
 * the installed writing skill is written as a document and opened in the Studio.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { completeExamples, installWritingSkill, readPageState, type SkillExample } from "../../shared/writingSkillExamples";
import { closeAllEditors, createFixture, openSidePreview, withCurrentFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench, waitForShownPreview, waitForState } from "./support";

export const windowKind: WindowKind = "trusted";

/** The repository root, from `out/test/integration/acceptance/`. */
const REPOSITORY_ROOT = path.resolve(__dirname, "../../../..");

/** The page shows the whole example: no failure on it or in the problems list, each drawing made. */
async function showsTheExample(page: Page, example: SkillExample, file: string): Promise<void> {
  const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
  await openSidePreview(document);
  await waitForShownPreview(document);
  const state = await waitForState(
    `${example.name}: every diagram, chart and picture`,
    () => withCurrentFrame(page, (frame) => frame.evaluate(readPageState)),
    (seen) => seen.errors.length > 0 || (seen.pending.length === 0 && seen.drawn >= example.drawings),
    30_000,
  );
  assert.deepEqual(state.errors, [], `${example.name}: the page shows a failure`);
  assert.ok(state.text + state.drawn > 0, `${example.name}: the page shows nothing`);
  const problems = vscode.languages.getDiagnostics(document.uri)
    .filter((problem) => problem.source === "Markdown OKF-Schema Studio")
    .map((problem) => problem.message);
  assert.deepEqual(problems, [], `${example.name}: the Problems panel lists a problem`);
  await closeAllEditors();
}

/**
 * Path "an agent writes a document that Studio renders": the agent installs the plugin, reads the
 * writing skill and writes Markdown the way the skill says, which Studio shows.
 */
// @accepts_req StRS-MDOKFSTUDIO-DELIV-001#S1
async function writesDocumentsStudioRenders(page: Page): Promise<void> {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "studio-acceptance-plugin-"));
  const fixture = createFixture("acceptance-rendering-core", {});
  try {
    const examples = completeExamples(installWritingSkill(REPOSITORY_ROOT, home));
    assert.ok(examples.length > 0, "the installed skill holds no complete example");
    console.log(`${examples.length} complete examples read from the installed writing skill`);
    const started = Date.now();
    for (const [index, example] of examples.entries()) {
      for (const [name, content] of Object.entries({ ...example.files, "plan.md": example.text })) {
        const target = fixture.path(path.join(String(index + 1), name));
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
      }
      await showsTheExample(page, example, fixture.path(path.join(String(index + 1), "plan.md")));
    }
    console.log(`${examples.length} documents shown in ${Math.round((Date.now() - started) / 1000)} s`);
  } finally {
    await closeAllEditors().finally(() => {
      fixture.dispose();
      fs.rmSync(home, { recursive: true, force: true });
    });
  }
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("delivery-001-s1-installed-skill-examples", () => writesDocumentsStudioRenders(page));
  } finally {
    await browser.close();
  }
}
