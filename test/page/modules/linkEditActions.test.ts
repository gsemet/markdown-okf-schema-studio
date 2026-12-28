import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createEditActions } from "../../../src/page/modules/editActions";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";

/** The link actions of the edition palette (modules/linkEditActions.ts). */

const registry = createEditActions([], createMarkdownTableTools());

/** `[` `]` mark a selection, `|` a caret. */
function ctxOf(input: string): { value: string; selectionStart: number; selectionEnd: number; scope: "block" } {
  const caret = input.indexOf("|");
  if (caret !== -1) {
    return { value: input.replace("|", ""), selectionStart: caret, selectionEnd: caret, scope: "block" };
  }
  return {
    value: input.replace("[", "").replace("]", ""),
    selectionStart: input.indexOf("["),
    selectionEnd: input.indexOf("]") - 1,
    scope: "block",
  };
}

function link(input: string, text: string, url: string): string {
  const ctx = ctxOf(input);
  const edit = registry.linkEdit(ctx, text, url);
  const result = ctx.value.slice(0, edit.start) + edit.text + ctx.value.slice(edit.end);
  assert.equal(edit.selectionStart, edit.selectionEnd);
  return result.slice(0, edit.selectionStart) + "|" + result.slice(edit.selectionStart);
}

test("link is a strict action for blocks and cells that opens the link panel", () => {
  const action = registry.byId.get("link");
  assert.ok(action);
  assert.deepEqual(action.modes, ["strict"]);
  assert.deepEqual(action.scopes, ["block", "cell"]);
  assert.equal(action.panel, "link");
  assert.equal(registry.shortcutLabel(action, false), "Ctrl+K");
  assert.equal(registry.shortcutLabel(action, true), "Cmd+K");
});

test("Cmd+K on macOS and Ctrl+K elsewhere find the link action, matched on key before code", () => {
  assert.equal(registry.shortcutFor({ key: "k", code: "KeyK", metaKey: true }, true)?.id, "link");
  assert.equal(registry.shortcutFor({ key: "k", code: "KeyK", ctrlKey: true }, false)?.id, "link");
  assert.equal(registry.shortcutFor({ key: "k", code: "KeyK", ctrlKey: true }, true), undefined);
  assert.equal(registry.shortcutFor({ key: "k", code: "KeyK", metaKey: true }, false), undefined);
  // Dvorak: the physical K key types "t", which is not a link shortcut.
  assert.equal(registry.shortcutFor({ key: "t", code: "KeyK", ctrlKey: true }, false), undefined);
  // Cyrillic layout: the Latin code is the fallback.
  assert.equal(registry.shortcutFor({ key: "л", code: "KeyK", ctrlKey: true }, false)?.id, "link");
  assert.equal(registry.shortcutFor({ key: "k", code: "KeyK", ctrlKey: true, shiftKey: true }, false), undefined);
  assert.equal(registry.shortcutFor({ key: "k", code: "KeyK", ctrlKey: true, isComposing: true }, false), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S3
test("linkDraft prefills the text from the selection and the URL when the selection is one", () => {
  assert.deepEqual(registry.linkDraft(ctxOf("say [foo] now")), { text: "foo", url: "", start: 4, end: 7 });
  assert.deepEqual(registry.linkDraft(ctxOf("see |here")), { text: "", url: "", start: 4, end: 4 });
  const url = registry.linkDraft(ctxOf("see [https://example.com/a?b=1] now"));
  assert.equal(url.text, "");
  assert.equal(url.url, "https://example.com/a?b=1");
  assert.equal(registry.linkDraft(ctxOf("[mailto:me@example.com]")).url, "mailto:me@example.com");
  assert.equal(registry.linkDraft(ctxOf("[www.example.com]")).url, "www.example.com");
  assert.equal(registry.linkDraft(ctxOf("[http://example.com]")).url, "http://example.com");
  // A phrase that merely contains a URL is text.
  assert.equal(registry.linkDraft(ctxOf("[go to https://example.com]")).text, "go to https://example.com");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S6
test("linkDraft takes the existing link around the selection or the caret", () => {
  const draft = registry.linkDraft(ctxOf("a [lab|el](https://x.org) b"));
  assert.deepEqual(draft, { text: "label", url: "https://x.org", start: 2, end: 24 });
  const selected = registry.linkDraft({
    value: "a [label](https://x.org) b",
    selectionStart: 3,
    selectionEnd: 8,
    scope: "block",
  });
  assert.equal(selected.text, "label");
  assert.equal(selected.url, "https://x.org");
  const withTitle = registry.linkDraft(ctxOf('a [l|](u "t") b'));
  assert.equal(withTitle.url, "u");
  // An image is not a link to rewrite.
  assert.deepEqual(registry.linkDraft(ctxOf("![al|t](p.png)")), { text: "", url: "", start: 4, end: 4 });
  assert.equal(registry.linkDraft(ctxOf("![al|t](p.png)")).url, "");
  // A caret after the link is outside it.
  assert.equal(registry.linkDraft(ctxOf("[a](b)|")).text, "");
});

const linkCases: [string, string, string, string][] = [
  // A text and an address: the caret is after the closing parenthesis.
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S2
  ["say [foo] now", "foo", "https://x.org", "say [foo](https://x.org)| now"],
  ["say [foo] now", "bar", "u", "say [bar](u)| now"],
  ["see |here", "docs", "https://x.org", "see [docs](https://x.org)|here"],
  // A URL selection becomes the link target.
  ["go [https://x.org] now", "site", "https://x.org", "go [site](https://x.org)| now"],
  // Replaces an existing link as a whole.
  ["a [lab|el](old) b", "new", "https://n.org", "a [new](https://n.org)| b"],
  // O13: an empty URL keeps `[text]()` with the caret inside the parentheses.
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S2
  ["say [foo] now", "foo", "", "say [foo](|) now"],
  // Empty text falls back to the URL; both empty leaves an empty link.
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S2
  ["x |y", "", "https://x.org", "x [https://x.org](https://x.org)|y"],
  // A text of blanks only is no text: the address is the label too.
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S2
  ["x |y", "   ", "https://example.org", "x [https://example.org](https://example.org)|y"],
  ["x |y", "", "", "x [](|)y"],
  // A target with spaces needs angle brackets.
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S3
  ["[a]", "a", "my file.md", "[a](<my file.md>)|"],
  // Whitespace around the typed values is dropped.
  ["[a]", " a ", " u ", "[a](u)|"],
];
for (const [input, text, url, expected] of linkCases) {
  test("linkEdit " + JSON.stringify([input, text, url]), () => {
    assert.equal(link(input, text, url), expected);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S3
test("linkEdit escapes brackets in the text and reads escaped text back", () => {
  assert.equal(link("[a]", "a]b [c", "u"), "[a\\]b \\[c](u)|");
  const draft = registry.linkDraft(ctxOf("x [a\\]b|](u) y"));
  assert.equal(draft.text, "a]b");
  assert.equal(draft.url, "u");
  assert.equal(draft.end - draft.start, "[a\\]b](u)".length);
  // Only [ and ] are escaped.
  assert.equal(link("[x]", "a [b] *c* (d)", "u"), "[a \\[b\\] *c* (d)](u)|");
  assert.equal(registry.linkDraft(ctxOf("[a \\[b\\] c|](u)")).text, "a [b] c");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S3
test("linkEdit never breaks the target: < and > are encoded, spaces get angle brackets", () => {
  assert.equal(link("[a]", "a", "http://x/<b>"), "[a](http://x/%3Cb%3E)|");
  assert.equal(link("[a]", "a", "my file>.md"), "[a](<my file%3E.md>)|");
  assert.equal(link("[a]", "a", "a<b"), "[a](a%3Cb)|", "no angle brackets for the encoded sign");
  assert.equal(link("[a]", "a", "a(b"), "[a](<a(b>)|", "unbalanced parentheses are wrapped");
  assert.equal(link("[a]", "a", "  a(b)c  "), "[a](a(b)c)|", "balanced parentheses stay as typed, trimmed");
});

test("replacing an existing link keeps its title", () => {
  assert.equal(link('a [l|](u "t") b', "new", "v"), 'a [new](v "t")| b');
  assert.equal(registry.linkDraft(ctxOf('a [l|](u "t") b')).title, '"t"');
  assert.equal(registry.linkDraft(ctxOf("a [l|](u) b")).title, undefined);
  // The empty-URL caret stays inside the parentheses even with a title.
  assert.equal(link('a [l|](u "t") b', "new", ""), 'a [new](| "t") b');
});

// CR 035: the link panel reads a reference-style link back.
test("CR035: linkDraft reads a reference-style link back from its definition", () => {
  const defs = "\n\n[ref]: https://r.org \"Ref title\"";
  const full = registry.linkDraft(ctxOf("a [la|bel][Ref] b" + defs));
  assert.equal(full.text, "label");
  assert.equal(full.url, "https://r.org");
  assert.equal(full.title, "\"Ref title\"");
  assert.equal(full.start, 2);
  assert.equal(full.end, 14);
  const collapsed = registry.linkDraft(ctxOf("a [re|f][] b" + defs));
  assert.equal(collapsed.url, "https://r.org");
  assert.equal(collapsed.end, 9);
  const shortcut = registry.linkDraft(ctxOf("a [re|f] b" + defs));
  assert.equal(shortcut.url, "https://r.org");
  assert.equal(shortcut.text, "ref");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S6
test("CR035: an unresolvable reference link inserts an inline link instead", () => {
  const draft = registry.linkDraft(ctxOf("a [la|bel][missing] b"));
  assert.equal(draft.url, "");
  assert.equal(draft.start, draft.end);
  assert.equal(draft.text, "");
  assert.equal(link("a [la|bel][missing] b", "new", "u"), "a [la[new](u)|bel][missing] b");
  const value = "a [label][missing] b";
  const selected = registry.linkDraft({ value, selectionStart: 2, selectionEnd: 18, scope: "block" });
  assert.deepEqual(selected, { text: "[label][missing]", url: "", start: 2, end: 18 });
});

test("CR035: saving the panel replaces a reference link by an inline one, definition kept", () => {
  const input = "a [la|bel][ref] b\n\n[ref]: https://r.org";
  assert.equal(link(input, "new", "https://n.org"), "a [new](https://n.org)| b\n\n[ref]: https://r.org");
});

test("CR035: link replacement keeps the title and the caret inside a link with a title", () => {
  assert.equal(link('a [la|bel](u "t") b', "x", "v"), 'a [x](v "t")| b');
});
