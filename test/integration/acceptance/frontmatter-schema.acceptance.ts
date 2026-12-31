/**
 * Acceptance of the frontmatter use cases in a trusted window that no older test of the real window
 * names: one test per use-case path, each from its starting state to its final result, driven through
 * the product itself. The fixtures are those of the walks on the bench
 * (`test/walks/frontmatter.test.ts`). The other paths are accepted in `previewEditing.test.ts` and in
 * the real-input scenarios.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import type { Frame, Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { RELEASE_FRONTMATTER, slowDocument } from "../../shared/frontmatterDocuments";
import { holdRendersForTests } from "../extensionApi";
import { withCurrentFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import {
  prepareWorkbench, previewState, showsCurrentRender, waitForState, withFixturePreview, withPreviewOf,
} from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "frontmatter-schema";
const TABLE = "section[data-okf-properties]";

/** Reads the page the preview shows now, once the load hint of the toolbar no longer moves it. */
const read = <T>(page: Page, action: (frame: Frame) => Promise<T>): Promise<T> => withCurrentFrame(page, async (frame) => {
  // The hint starts two frames after the page does.
  await frame.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  await frame.waitForFunction(() =>
    !document.querySelector("[data-sphinx-preview-toolbar-hint], [data-sphinx-preview-toolbar-animating]"));
  return action(frame);
});

const row = (name: string): string => `tr[data-okf-field="${name}"]`;

/** The text of the element of `selector` in this frame, trimmed. */
const textIn = async (frame: Frame, selector: string): Promise<string> =>
  (await frame.locator(selector).allTextContents()).join("\n").trim();

/** The text of the element of `selector` in the page, trimmed. */
const textOf = (page: Page, selector: string): Promise<string> => read(page, (frame) => textIn(frame, selector));

/** The request id of the render this frame shows. */
const requestIdIn = (frame: Frame): Promise<string | null> =>
  frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-request-id"));

const waitForText = (page: Page, selector: string, expected: string): Promise<string> =>
  waitForState(`${selector} to read ${JSON.stringify(expected)}`,
    () => textOf(page, selector), (text) => text === expected);

const value = (name: string): string => `${row(name)} [data-okf-value-display]`;
const description = (name: string): string => `${row(name)} td.okf-doc`;

/** The keys of the table, in the order of its rows. */
const rowNames = (page: Page): Promise<string[]> => read(page, (frame) => frame.locator("tr[data-okf-field]")
  .evaluateAll((rows) => rows.map((element) => element.getAttribute("data-okf-field") ?? "")));

/** Changes the document as the writer does in the text editor. */
async function replaceInDocument(document: vscode.TextDocument, selected: string, text: string): Promise<void> {
  const at = document.getText().indexOf(selected);
  assert.ok(at >= 0, `${selected} is not in the document`);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, new vscode.Range(document.positionAt(at), document.positionAt(at + selected.length)), text);
  assert.ok(await vscode.workspace.applyEdit(edit), "the edit was refused");
}

/** Path "the properties": read above the body, then folded to their title. */
// @accepts_req StRS-MDOKFSTUDIO-FM-001#S1
async function readsAndFoldsTheProperties(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["properties.md"], async () => {
    const above = await read(page, async (frame) => {
      const table = await frame.locator("table.okf-properties").boundingBox();
      const heading = await frame.locator("h1", { hasText: "Checklist" }).boundingBox();
      return table && heading ? table.y + table.height <= heading.y : undefined;
    });
    assert.equal(above, true, "the table is not above the body");
    assert.deepEqual(await rowNames(page), ["title", "owner", "priority", "tags"]);
    assert.equal(await textOf(page, value("title")), "Release checklist");
    assert.equal(await textOf(page, value("owner")), "platform");
    assert.equal(await textOf(page, value("priority")), "2");
    assert.deepEqual(await read(page, (frame) => frame.locator(`${row("tags")} li`).allTextContents()), ["release", "docs"]);

    const toggle = ".okf-properties-title button[data-okf-frontmatter-toggle]";
    const tableShown = (): Promise<boolean> => read(page, (frame) => frame.locator("table.okf-properties").isVisible());
    await read(page, (frame) => frame.locator(toggle).click());
    await waitForState("the table to be folded", tableShown, (shown) => !shown);
    try {
      await read(page, async (frame) => {
        assert.match(await frame.locator(".okf-properties-title").textContent() ?? "", /Frontmatter properties/u);
        assert.ok(await frame.locator(toggle).isVisible(), "the toggle is gone");
        assert.ok(await frame.locator("h1", { hasText: "Checklist" }).isVisible(), "the body is gone");
        assert.ok(await frame.getByText("Text below the properties.").isVisible(), "the body is gone");
      });
    } finally {
      // The fold is a choice the window keeps: the next test finds the table open.
      await read(page, (frame) => frame.locator(toggle).click());
      await waitForState("the table to open again", tableShown, (shown) => shown);
    }
  });
}

/** What the page held in the frame where the new value appeared. */
interface Appearance {
  render: string | null;
  mark: string | undefined;
}

type WalkWindow = Window & { walkMark?: string; walkSeen?: Appearance };

/** Path "a value changed in the text editor": the table shows it before the document is rendered again. */
// @accepts_req StRS-MDOKFSTUDIO-FM-001#S2
async function showsAChangedValueBeforeTheNextRender(page: Page): Promise<void> {
  await withPreviewOf(GROUP, { "release.md": slowDocument(RELEASE_FRONTMATTER) }, "release.md", async (source) => {
    await waitForText(page, value("owner"), "platform");
    // The next render waits until the table has been read: how long a render takes decides nothing.
    // A second render of the open can still be on its way, so the renders are held in the step that
    // finds the page showing the last one: no render can change `before` once it is read.
    // From the hold to the release the page is read through the frame taken here, never through
    // `read`: it accepts only a page that shows the host's latest version and request, which a held
    // render does not bring. A page loaded again loses the mark and the observer set below.
    let hold: ReturnType<typeof holdRendersForTests> | undefined;
    let taken: Frame | undefined;
    await waitForState("an idle preview, its next renders then held", async () => {
      const loads = previewState()?.htmlAssignments;
      taken = await read(page, async (frame) => frame);
      const state = previewState();
      if (showsCurrentRender(source, state) && !state?.deferredWorkPending && state?.htmlAssignments === loads) {
        hold = holdRendersForTests();
      }
      return state;
    }, () => hold !== undefined);
    const held = hold!;
    const shown = taken!;
    try {
      const before = await requestIdIn(shown);
      assert.ok(before, "the page shows no render");
      // The page records its render and its mark in the change that brings the new value.
      await shown.evaluate(() => {
        const walk = window as WalkWindow;
        walk.walkMark = "set before the edit";
        const observer = new MutationObserver(() => {
          const shown = document.querySelector('tr[data-okf-field="owner"] [data-okf-value-display]')?.textContent;
          if (shown?.trim() !== "documentation") return;
          walk.walkSeen = {
            render: document.documentElement.getAttribute("data-sphinx-preview-request-id"),
            mark: walk.walkMark,
          };
          observer.disconnect();
        });
        observer.observe(document.body, { subtree: true, childList: true, characterData: true });
      });

      await replaceInDocument(source, "owner: platform", "owner: documentation");

      await waitForState('the owner to read "documentation" before the render',
        () => textIn(shown, value("owner")), (text) => text === "documentation");
      const seen = await shown.evaluate(() => (window as WalkWindow).walkSeen);
      assert.ok(seen, "the page was loaded again when the value changed");
      assert.equal(seen.render, before, "the table changed after the document was rendered again");
      assert.equal(seen.mark, "set before the edit");
      await waitForState("a render to be held", () => held.held(), (count) => count > 0);
      held.release();
      const after = await waitForState("the render of the edit", () => read(page, requestIdIn),
        (render) => render !== before);
      console.log(`FM-001 S2 in VS Code: render ${before} before the edit and ${seen.render} when the new value `
        + `appeared, then ${after}`);
    } finally {
      held.release();
    }
    await waitForText(page, value("owner"), "documentation");
    assert.equal(await read(page, (frame) => frame.evaluate(() => (window as WalkWindow).walkMark)),
      "set before the edit", "the page was loaded again for the render");
  });
}

/** Path "a schema is found": the nearest one, whose edit shows at the next edit of the document. */
// @accepts_req StRS-MDOKFSTUDIO-FM-002#S1
async function loadsTheNearestSchema(page: Page): Promise<void> {
  const schema = "typed/work/_schema/Task.schema.yaml";
  const files = ["typed/work/task.md", schema, "typed/work/_schema/shared.schema.yaml", "typed/_schema/Task.schema.yaml"] as const;
  await withFixturePreview(GROUP, files, async (source) => {
    await waitForText(page, description("title"), "What the task delivers.");
    // Taken from another file of the schema folder by `$ref`.
    await waitForText(page, value("priority"), "high");
    await waitForText(page, description("priority"), "How soon it is needed.");
    assert.match(await read(page, (frame) => frame.locator(row("priority")).getAttribute("title")) ?? "", /Allowed: low, high/u);

    const uri = vscode.Uri.file(path.join(path.dirname(source.uri.fsPath), "_schema", "Task.schema.yaml"));
    const text = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("utf8");
    await vscode.workspace.fs.writeFile(uri,
      Buffer.from(text.replace("What the task delivers.", "What the task ships."), "utf8"));
    // Longer than the analysis (300 ms) and the link check (150 ms) together.
    await new Promise<void>((resolve) => setTimeout(resolve, 1_000));
    assert.equal(await textOf(page, description("title")), "What the task delivers.", "the open table changed");

    await replaceInDocument(source, "Text of the task.", "Text of the task, due today.");

    await waitForText(page, description("title"), "What the task ships.");
  });
}

/** Path "no schema is looked up": a document with no type gets two columns. */
// @accepts_req StRS-MDOKFSTUDIO-FM-002#S2
async function showsTwoColumnsWithoutAType(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["untyped/notes.md", "untyped/_schema/Task.schema.yaml"], async () => {
    await waitForText(page, value("title"), "Meeting notes");
    await read(page, async (frame) => {
      const headings = await frame.locator("table.okf-properties thead th").evaluateAll((cells) => cells.map((cell) => {
        const copy = cell.cloneNode(true) as Element;
        for (const button of copy.querySelectorAll("button, .okf-description-restore")) button.remove();
        return (copy.textContent ?? "").trim();
      }));
      assert.deepEqual(headings, ["Names", "Values"]);
      assert.equal(await frame.locator("tr.okf-info-row").count(), 0);
      assert.doesNotMatch(await frame.locator(TABLE).innerText(), /schema/iu);
      assert.equal(await frame.locator(row("attendees")).getAttribute("title") ?? "", "");
    });
    assert.deepEqual(await rowNames(page), ["title", "owner", "attendees"], "the keys are not in the order of the source");
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("fm-001-s1-properties", () => readsAndFoldsTheProperties(page));
    await step("fm-001-s2-changed-value", () => showsAChangedValueBeforeTheNextRender(page));
    await step("fm-002-s1-nearest-schema", () => loadsTheNearestSchema(page));
    await step("fm-002-s2-no-type", () => showsTwoColumnsWithoutAType(page));
  } finally {
    await browser.close();
  }
}
