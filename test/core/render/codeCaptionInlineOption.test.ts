import * as assert from "node:assert/strict";
import { test } from "node:test";

import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { attribute, findElement, findElements, parseHtml, textContent } from "./dom";
import { inlineDocument, isTag, workspaceRoot } from "./mystFeaturesSupport";

// @tests_req SwRS-MDOKFSTUDIO-CODE-014#S7
test("a code-block caption given as an inline option shows its link and bold text once, as the option-line form does", async () => {
  const document = inlineDocument(
    "```{code-block} text\n:caption: [A](a.md) **b**\nx = 1\n```\n\n"
    + "```{code-block caption=\"[A](a.md) **b**\"}\nx = 1\n```\n",
  );
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document,
    workspaceRoot,
    requestId: 1,
    documentIdentity: document.uri.fsPath,
    isWorkspaceTrusted: () => true,
  });

  const captions = findElements(parseHtml(result.html), isTag("figcaption"));
  assert.equal(captions.length, 2, "each captioned code block is a figure with one caption");
  const [optionLine, inlineOption] = captions;
  for (const [form, caption] of [["option line", optionLine], ["inline option", inlineOption]] as const) {
    const links = findElements(caption, isTag("a"));
    const bolds = findElements(caption, isTag("strong"));
    assert.deepEqual(links.map(textContent), ["A"], `the ${form} caption holds the link A once`);
    assert.deepEqual(bolds.map(textContent), ["b"], `the ${form} caption holds the bold b once`);
    assert.ok(findElement(caption, (element) => element.tagName === "a" && attribute(element, "href") !== undefined),
      `the ${form} caption link has a target`);
  }
  assert.equal(textContent(inlineOption).trim(), textContent(optionLine).trim(),
    "both forms show the same caption text");
});
