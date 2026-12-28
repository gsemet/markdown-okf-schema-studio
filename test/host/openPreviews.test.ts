/**
 * What two previews of one workspace share (a change of the VS Code color theme, a stored toolbar
 * choice): a side preview and an Open With editor over the fake `vscode` module (`lifeReqHarness.ts`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { RUNTIME_CONTEXT_ATTRIBUTE } from "../../src/core/protocol/bootContext";
import { captured, fake, identityOfDocument, lastRendered, newPanel, start, writeFile } from "./lifeReqHarness";

const themedWindow = fake.vscode.window as unknown as { activeColorTheme: { kind: number } };

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-027#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-027#S6
test("a theme change tells every open preview with the identity of its render, then draws each Markdown document again once", async (t) => {
  const studio = start(t);
  const side = await studio.openSide(writeFile("# Side\n\nText.\n"));
  const editorPanel = newPanel("markdown-okf-schema-studio.editor");
  const editorDocument = await fake.controls.showDocument(writeFile("# Editor\n\nText.\n"));
  await captured.provider!.resolveCustomTextEditor(editorDocument, editorPanel);
  await studio.renderDone(editorPanel);
  await studio.ready(side.panel);
  await studio.ready(editorPanel);
  await studio.advance(300);
  const sessions = [...studio.manager.sessions()];
  assert.equal(sessions.length, 2);
  const before = sessions.map((session) => ({ requestId: session.stage!.requestId, documentId: session.stage!.activeDocumentIdentity }));
  const panels = [side.panel, editorPanel];
  const posted = panels.map((panel) => panel.posted.length);

  const kind = themedWindow.activeColorTheme.kind;
  t.after(() => { themedWindow.activeColorTheme = { kind }; });
  themedWindow.activeColorTheme = { kind: 1 };
  fake.controls.events.changeColorTheme.fire({ kind: 1 });

  const messages = panels.map((panel, index) => panel.posted.slice(posted[index]).filter((message) => message.type === "themeChanged"));
  for (const [index, session] of sessions.entries()) {
    const own = messages.find((list) => list[0]?.documentId === before[index]!.documentId)!;
    assert.equal(own.length, 1, `preview ${index + 1} is told once`);
    assert.equal(own[0]!.themeKind, 1);
    assert.equal(own[0]!.requestId, before[index]!.requestId);
    assert.equal(typeof own[0]!.revision, "number");
    assert.ok(session, "the session is open");
  }

  await studio.advance(300);
  await studio.until(() => sessions.every((session, index) => session.stage!.requestId > before[index]!.requestId), "the renders with the new theme");
  const drawn = sessions.map((session) => session.stage!.requestId);
  await studio.advance(600);
  assert.deepEqual(sessions.map((session) => session.stage!.requestId), drawn, "no second render follows");
});

/** The view preferences the page of `html` starts with. */
function initialPreferences(html: string): { toolbarCollapsed?: boolean } {
  const match = new RegExp(`<script[^>]*${RUNTIME_CONTEXT_ATTRIBUTE}[^>]*>([^<]*)</script>`, "u").exec(html)!;
  return (JSON.parse(match[1]!) as { initialViewPreferences: { toolbarCollapsed?: boolean } }).initialViewPreferences;
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-039#S5
test("a toolbar collapsed in one preview starts collapsed in the next page of the workspace", async (t) => {
  const studio = start(t);
  const side = await studio.openSide(writeFile("# Side\n\nText.\n"));
  await studio.ready(side.panel);
  const identity = identityOfDocument(lastRendered(side.panel))!;
  const send = async (value: boolean): Promise<void> => {
    side.panel.fromPage.fire({ type: "previewViewPreferenceChanged", preference: "toolbarCollapsed", value, ...identity });
    await studio.settle();
  };
  const openOther = async (): Promise<{ toolbarCollapsed?: boolean }> => {
    const panel = newPanel("markdown-okf-schema-studio.editor");
    const document = await fake.controls.showDocument(writeFile("# Next\n"));
    await captured.provider!.resolveCustomTextEditor(document, panel);
    await studio.renderDone(panel);
    return initialPreferences(lastRendered(panel));
  };
  await send(false);
  assert.equal((await openOther()).toolbarCollapsed, false, "expanded as chosen");
  await send(true);
  assert.equal((await openOther()).toolbarCollapsed, true, "collapsed as chosen");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-062#S5
test("a cursor move without a scroll posts nothing to the preview, a scroll of the editor posts the cursor line", async (t) => {
  const key = "markdownOkfSchemaStudio.preview.markEditorSelection";
  fake.controls.configuration.values.set(key, { globalValue: true });
  t.after(() => { fake.controls.configuration.values.delete(key); });
  const studio = start(t);
  const side = await studio.openSide(writeFile("# Side\n\nOne.\n\nTwo.\n\nThree.\n"));
  await studio.ready(side.panel);
  await studio.advance(600);
  const editor = fake.vscode.window.visibleTextEditors[0] as unknown as { selection: unknown; selections: unknown[] };
  const marked = (from: number) => side.panel.posted.slice(from).filter((message) => message.type === "sourceScroll");
  const before = side.panel.posted.length;

  const cursor = new fake.vscode.Selection(new fake.vscode.Position(4, 0), new fake.vscode.Position(4, 0));
  editor.selection = cursor;
  editor.selections = [cursor];
  for (const kind of [1, 2]) fake.controls.events.changeSelection.fire({ textEditor: editor, selections: [cursor], kind });
  await studio.advance(600);
  assert.deepEqual(side.panel.posted.slice(before), []);

  fake.controls.events.changeVisibleRanges.fire({ textEditor: editor, visibleRanges: (editor as unknown as { visibleRanges: unknown }).visibleRanges });
  await studio.advance(600);
  assert.equal(marked(before).at(-1)?.selectionLine, 5, "the mark follows with the scroll");
});
