/**
 * When the real `StudioActivation` reads the Git user name again, over the fake `vscode` module
 * (`lifeReqHarness.ts`) and a fake built-in Git extension that counts the reads.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { captured, fake, newPanel, start, writeFile } from "./lifeReqHarness";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-016#S7
test("the Git user name is read once for renders, then again after a settings change and after a preview opens", async (t) => {
  let reads = 0;
  const repository = {
    rootUri: { fsPath: "/repository" },
    show: async () => "",
    getConfig: async () => {
      reads += 1;
      return "Ada";
    },
    state: { HEAD: { commit: "c" }, onDidChange: () => ({ dispose() {} }) },
  };
  const git = { isActive: true, activate: async () => {}, exports: { getAPI: () => ({ getRepository: () => repository }) } };
  const extensions = fake.vscode.extensions as unknown as { getExtension: (id: string) => unknown };
  const { getExtension } = extensions;
  extensions.getExtension = (id) => (id === "vscode.git" ? git : undefined);
  t.after(() => { extensions.getExtension = getExtension; });

  const studio = start(t);
  const { document } = await studio.openSide(writeFile("# Side\n\nText.\n"));
  await studio.settle();
  /** What a render does: it asks for the name a comment of the document would carry. */
  const need = async (): Promise<number> => {
    studio.manager.choices.refreshThreadAuthor(document.uri.toString());
    await studio.settle();
    return reads;
  };
  const afterOpen = await need();
  assert.ok(afterOpen > 0, "the name was read");
  assert.equal(await need(), afterOpen, "it is kept");

  // A setting of another extension: nothing renders again.
  fake.controls.events.changeConfiguration.fire({ affectsConfiguration: () => false });
  await studio.settle();
  assert.equal(await need(), afterOpen + 1, "read again after a settings change");
  assert.equal(await need(), afterOpen + 1);

  const panel = newPanel("markdown-okf-schema-studio.editor");
  const other = await fake.controls.showDocument(writeFile("# Editor\n\nText.\n"));
  await captured.provider!.resolveCustomTextEditor(other, panel);
  await studio.renderDone(panel);
  await studio.settle();
  assert.equal(await need(), afterOpen + 2, "read again after a preview opens");
});
