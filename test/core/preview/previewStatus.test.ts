import assert from "node:assert/strict";
import { test } from "node:test";

import { setPreviewStatus, statusMarkup } from "../../../src/core/preview/previewStatus";
import { escapeHtml } from "../../../src/core/syntax/markdownSyntax";

const page = (body: string): string =>
  `<!DOCTYPE html><html><head></head><body class="a">${body}<script nonce="n1">const first = 1;</script><script nonce="n1" src="preview.js"></script></body></html>`;

// @tests_req SwRS-MDOKFSTUDIO-LIFE-059#S7
test("a dollar sign in a diagnostic stays text: the page keeps one copy of its scripts and grows by the status markup only", () => {
  const input = page("<main>content</main>");
  const diagnostics = [
    { message: "Notebook output #tbl:$' is missing", severity: "warning" },
    { message: "Notebook output #tbl:$` is missing", severity: "warning" },
    { message: "Notebook output #tbl:$& is missing", severity: "warning" },
    { message: "Notebook output #tbl:$1 and $$ and $0 are missing", severity: "warning" },
  ];
  const result = setPreviewStatus(input, "success", "Status with $' and $`", diagnostics);
  const markup = statusMarkup("success", "Status with $' and $`", diagnostics);
  assert.equal(result.length, input.length + markup.length, "the page grows by the status markup only");
  assert.equal(result, input.replace('<body class="a">', () => `<body class="a">${markup}`), "the markup is the first child of the body");
  for (const diagnostic of diagnostics) {
    // The text is escaped as HTML (the ampersand), and nothing else of it changes.
    assert.ok(result.includes(`>${escapeHtml(diagnostic.message)}</li>`), `${diagnostic.message} is shown as written`);
  }
  assert.ok(result.includes("Status with $' and $`"));
  assert.equal(result.match(/<script\b/gu)?.length, 2, "one script element per original script");
  assert.equal(result.match(/const first = 1;/gu)?.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-059#S7
test("a second status replaces the first one and a page with no body gets the markup at its end", () => {
  const once = setPreviewStatus(page("<main>x</main>"), "pending", undefined, [{ message: "a $& b" }]);
  const twice = setPreviewStatus(once, "error", "failed $'", []);
  assert.equal(twice.match(/data-sphinx-preview-status=/gu)?.length, 1);
  assert.ok(twice.includes("failed $'"));
  assert.ok(!twice.includes("a $&amp; b"), "the old status is gone");
  const bare = setPreviewStatus("<p>fragment</p>", "success", "$'", []);
  assert.equal(bare, `<p>fragment</p>${statusMarkup("success", "$'", [])}`);
});
