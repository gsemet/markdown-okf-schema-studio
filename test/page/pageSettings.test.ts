import * as assert from "node:assert/strict";
import { test } from "node:test";

import { applyCodeBlockSettings, pageSettings, stickyHeadingDepthOf } from "../../src/page/pageSettings";
import type { PreviewRuntimeContext } from "../../src/core/protocol/bootContext";

const BASE: PreviewRuntimeContext = { documentId: "file:///a.md", revision: 1, requestId: 1, activeSourceFile: "/a.md" };

// @tests_req SwRS-MDOKFSTUDIO-WORK-018#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-018#S10
// @tests_req SwRS-MDOKFSTUDIO-WORK-061#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-062#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-062#S3
test("page settings default to following both ways and without selection marks", () => {
  // @tests_req SwRS-MDOKFSTUDIO-WORK-019#S10
  assert.deepEqual(pageSettings(BASE), {
    scrollPreviewWithEditor: true,
    scrollEditorWithPreview: true,
    markEditorSelection: false,
  });
  assert.deepEqual(pageSettings({
    ...BASE,
    scrollPreviewWithEditor: false,
    scrollEditorWithPreview: false,
    markEditorSelection: true,
  }), {
    scrollPreviewWithEditor: false,
    scrollEditorWithPreview: false,
    markEditorSelection: true,
  });
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-044#S8
test("the sticky heading depth is rounded and clamped to 1..6, else 3", () => {
  assert.equal(stickyHeadingDepthOf(BASE), 3);
  assert.equal(stickyHeadingDepthOf({ ...BASE, stickyHeadingDepth: 0 }), 1);
  assert.equal(stickyHeadingDepthOf({ ...BASE, stickyHeadingDepth: 4.6 }), 5);
  assert.equal(stickyHeadingDepthOf({ ...BASE, stickyHeadingDepth: 12 }), 6);
  assert.equal(stickyHeadingDepthOf({ ...BASE, stickyHeadingDepth: Number.NaN }), 3);
  assert.equal(stickyHeadingDepthOf({ ...BASE, stickyHeadingDepth: "5" as unknown as number }), 3);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-015#S1
// @tests_req SwRS-MDOKFSTUDIO-MYST-002#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-077#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-077#S4
test("the code block settings reach the stylesheet as attributes of the root element, on by default", () => {
  const read = (context: PreviewRuntimeContext): Record<string, string> => {
    const attributes: Record<string, string> = {};
    applyCodeBlockSettings({ setAttribute: (name: string, value: string) => { attributes[name] = value; } } as unknown as Element, context);
    return attributes;
  };
  assert.deepEqual(read(BASE), { "data-okf-code-dark-background": "true", "data-okf-code-line-numbers": "true" });
  assert.deepEqual(
    read({ ...BASE, "codeBlocks.darkBackground": false, "codeBlocks.lineNumbers": false }),
    { "data-okf-code-dark-background": "false", "data-okf-code-line-numbers": "false" },
  );
  assert.deepEqual(
    read({ ...BASE, "codeBlocks.lineNumbers": false }),
    { "data-okf-code-dark-background": "true", "data-okf-code-line-numbers": "false" },
  );
});
