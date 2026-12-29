/**
 * Acceptance of the rendering use cases in a trusted window.
 * The delivery path "an agent writes a document that Studio renders": the plugin's skills are
 * installed as an agent host installs them, every complete example of the installed writing skill is
 * written as a document and opened in the Studio. The preview paths: a reader reads what a writer
 * types, in any script, and keeps a usable page when something cannot be rendered.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import {
  FAILING_PARAGRAPH, failingRender, RENDER_FAILURE_REASON, SCRIPT_PAIRS, textRoom, updatedBlocks, watchUpdatedBlocks,
} from "../../shared/previewPageFacts";
import { completeExamples, installWritingSkill, readPageState, type SkillExample } from "../../shared/writingSkillExamples";
import { setRenderOverrideForTests } from "../extensionApi";
import { closeAllEditors, createFixture, MOD, openSidePreview, waitFor, withCurrentFrame } from "../realInput/harness";
import {
  CONTENT, contentOf, inPreview, inShownPreview, runPaths, showsText, statusOf, typeAt, untilPreview,
} from "./previewWalk";
import { prepareWorkbench, waitForShownPreview, waitForState, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "rendering-core";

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

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-001#S1
async function followsTheTextAndGlowsOnUndo(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["preview-follow.md"], async (document) => {
    const disk = fs.readFileSync(document.uri.fsPath, "utf8");
    const last = "The last paragraph is where the writer types.";
    await inPreview(page, (frame) => frame.evaluate(watchUpdatedBlocks));
    await typeAt(page, document, 5);
    await page.keyboard.type("Typed now. ");
    await showsText(page, `Typed now. ${last}`);
    assert.equal(fs.readFileSync(document.uri.fsPath, "utf8"), disk, "the file on the disk is unchanged");
    assert.deepEqual(await inPreview(page, (frame) => frame.evaluate(updatedBlocks)), [], "typing glows nowhere");

    // One key press for each undo stop of what was typed.
    for (let presses = 0; presses < 6 && document.getText().includes("Typed"); presses += 1) {
      const before = document.version;
      await page.keyboard.press(`${MOD}+z`);
      await waitFor("the undo to change the text", () => document.version > before);
    }
    assert.ok(!document.getText().includes("Typed"), "the undo removed what was typed");
    await untilPreview(page, "the undone text to go from the page", contentOf, (text) => !text.includes("Typed"));
    const updated = await untilPreview(page, "the updated block to glow",
      (frame) => frame.evaluate(updatedBlocks), (blocks) => blocks.includes(last));
    assert.ok(updated.every((block) => block.endsWith(last)), `only the changed block glows: ${updated.join(" | ")}`);
    await untilPreview(page, "the glow to go",
      (frame) => frame.locator("[data-sphinx-preview-updated]").count(), (count) => count === 0);
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-001#S2
async function readsTextOfAnyScript(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["preview-scripts.md"], async () => {
    for (const [selector, arabic, english] of SCRIPT_PAIRS) {
      const room = (words: string) => inPreview(page, (frame) =>
        frame.locator(`${CONTENT} ${selector}`, { hasText: words }).first().evaluate(textRoom));
      const right = await room(arabic);
      assert.ok(right.right < 3 && right.left > 20, `Arabic ${selector} is aligned right: ${JSON.stringify(right)}`);
      const left = await room(english);
      assert.ok(left.left < 3 && left.right > 20, `English ${selector} is aligned left: ${JSON.stringify(left)}`);
    }
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-003#S1
async function keepsTheLastGoodPage(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["preview-failure.md"], async (document) => {
    const clipboard = await vscode.env.clipboard.readText();
    try {
      // The writer pastes a paragraph whose render fails. The failure is simulated (see `failingRender`).
      await vscode.env.clipboard.writeText(`\n${FAILING_PARAGRAPH}\n`);
      await typeAt(page, document, 1);
      await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End");
      setRenderOverrideForTests(failingRender);
      await page.keyboard.press(`${MOD}+v`);
      await waitForState("Preview is stale", () => inShownPreview(page, statusOf),
        (status) => status === "Preview is stale", 30_000);
    } finally {
      setRenderOverrideForTests(undefined);
      await vscode.env.clipboard.writeText(clipboard);
    }
    assert.ok(document.getText().includes(FAILING_PARAGRAPH), "the paragraph is pasted");
    assert.equal(await inShownPreview(page, (frame) =>
      frame.locator("[data-sphinx-preview-status-message]").first().innerText()), RENDER_FAILURE_REASON);
    assert.ok(await inShownPreview(page, (frame) => frame.getByText("This paragraph is on the last good page.").isVisible()),
      "the last good page stays");

    await page.keyboard.press(`${MOD}+z`);
    await waitFor("the pasted text to be undone", () => !document.getText().includes(FAILING_PARAGRAPH));
    await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End");
    await page.keyboard.type("\nA good paragraph again.\n");
    await showsText(page, "A good paragraph again.");
    await untilPreview(page, "a good page again", statusOf,
      (status) => status === "Preview recovered" || status === "Preview ready");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-003#S2
async function showsAPlaceholderForAFullBuild(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["preview-unknown.md"], async (document) => {
    const placeholder = await untilPreview(page, "the placeholder",
      (frame) => frame.locator(`${CONTENT} .myst-unresolved`).innerText(), (text) => text !== "");
    assert.match(placeholder, /\{futurewidget\}/u);
    assert.match(placeholder, /The body of the construct stays readable\./u);
    const line = document.getText().split("\n").indexOf("```{futurewidget}") + 1;
    const listed = (await inPreview(page, (frame) => frame
      .locator("[data-sphinx-preview-diagnostics] li[data-sphinx-preview-diagnostic-severity=\"warning\"]")
      .allTextContents())).join("\n");
    assert.ok(listed.includes(`preview-unknown.md:${line}`) && listed.includes("{futurewidget}"),
      `the status region lists the warning with its line ${line}: ${listed}`);
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await runPaths(page, [
      ["delivery-001-s1-installed-skill-examples", writesDocumentsStudioRenders],
      ["preview-001-s1-follow", followsTheTextAndGlowsOnUndo],
      ["preview-001-s2-scripts", readsTextOfAnyScript],
      ["preview-003-s1-stale", keepsTheLastGoodPage],
      ["preview-003-s2-placeholder", showsAPlaceholderForAFullBuild],
    ]);
  } finally {
    await browser.close();
  }
}
