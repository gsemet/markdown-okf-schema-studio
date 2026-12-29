/**
 * What a keystroke in a chunked document reads again while the page is built (CR-726): the resource
 * scan and the document-level tag check are given the changed chunk, not the document.
 */

import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { renderPreviewSource } from "../../src/core/render/renderPipeline";
import { clearIncrementalSanitizeCache } from "../../src/core/security/incrementalSanitize";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { documentOf, sections } from "../core/render/incrementalCorpus";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { createPlatformMemoryFileSystem } from "../shared/memoryHostPaths";

const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (file) => `webview://${file}` });

/** The characters `run` gives to the two regular expressions that read the page: the scan and the tag check. */
async function charactersRead(run: () => Promise<unknown>): Promise<{ resourceScan: number; tagCheck: number }> {
  const count = { resourceScan: 0, tagCheck: 0 };
  const matchAll = RegExp.prototype[Symbol.matchAll];
  const matches = RegExp.prototype.test;
  RegExp.prototype[Symbol.matchAll] = function (this: RegExp, text: string) {
    if (this.source.includes("(src|srcset|poster|data)")) count.resourceScan += text.length;
    return matchAll.call(this, text);
  };
  RegExp.prototype.test = function (this: RegExp, text: string): boolean {
    if (this.source.includes("!doctype|html|head")) count.tagCheck += text.length;
    return matches.call(this, text);
  };
  try {
    await run();
  } finally {
    RegExp.prototype[Symbol.matchAll] = matchAll;
    RegExp.prototype.test = matches;
  }
  return count;
}

/** Renders `count` sections, shows them, edits one word of section 60 and counts what building the page reads. */
async function oneWordEdit(count: number) {
  // Each size starts with nothing kept: the two documents share their first chunks. The requests kept are
  // by base directory, and each size has its own.
  clearIncrementalSanitizeCache();
  const folder = path.resolve(`/workspace/keystroke-${count}`);
  const files = createPlatformMemoryFileSystem();
  const render = (text: string) =>
    renderPreviewSource({ text, documentPath: path.join(folder, "doc.md"), workspaceRoot: folder, restrictedReads: false }, files);
  const build = async (output: Awaited<ReturnType<typeof render>>) => {
    const chunks = output.htmlChunks!;
    const blankRunsHtml = output.blankRunsHtml ?? "";
    // The whole HTML is given too, as a caller that had it would: the page is built from the chunks.
    const whole = chunks.map((chunk) => chunk.html).join("\n") + blankRunsHtml;
    await buildPreviewWebviewHtml(files, whole, folder, assets, undefined, folder, undefined, undefined, [], "host", false,
      { chunks, blankRunsHtml });
  };

  const text = documentOf(sections(count));
  const first = await render(text);
  await build(first);
  const edited = await render(text.replace("Body paragraph 60 ", "Body sentence 60 "));
  const known = new Set(first.htmlChunks!.map((chunk) => chunk.key));
  const changed = edited.htmlChunks!.filter((chunk) => !known.has(chunk.key));
  assert.equal(changed.length, 1, "one word changes one chunk");
  return {
    chunks: edited.htmlChunks!.length,
    changed: changed[0]!.html.length,
    tail: (edited.blankRunsHtml ?? "").length,
    read: await charactersRead(() => build(edited)),
  };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C2: after a one-word edit the resource scan and the tag check read the changed chunk only", async () => {
  const small = await oneWordEdit(120);
  const large = await oneWordEdit(1200);
  assert.ok(large.chunks >= small.chunks * 9, `ten times more chunks: ${small.chunks} and ${large.chunks}`);

  for (const edit of [small, large]) {
    // The blank-runs marker ends every page and is checked each time: it grows with the blank runs, not the text.
    assert.deepEqual(edit.read, { resourceScan: edit.changed, tagCheck: edit.changed + edit.tail });
  }
  assert.deepEqual(large.read, small.read);
});
