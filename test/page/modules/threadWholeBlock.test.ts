import * as assert from "node:assert/strict";
import { test } from "node:test";

import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { holdsWholeBlock, insertThread, type RenderedElement } from "../../../src/page/modules/inlineEditActions";
import { attribute, findElements, parseHtml, type HtmlElement } from "../../core/render/dom";

/** The page names of the line attributes the renderer writes. */
const PAGE_NAMES: Record<string, string> = {
  "data-sphinx-source-line": "data-line",
  "data-sphinx-source-end-line": "data-end-line",
};

/** A rendered element as `holdsWholeBlock` reads it. */
function seen(node: HtmlElement): RenderedElement {
  const parent = node.parentNode as HtmlElement | null;
  const elements = (parent?.childNodes ?? []).filter((child): child is HtmlElement => "tagName" in child);
  const before = elements[elements.indexOf(node) - 1];
  return {
    id: attribute(node, "id") ?? "",
    tagName: node.tagName.toUpperCase(),
    get parentElement() { return parent && "tagName" in parent ? seen(parent) : null; },
    get previousElementSibling() { return before ? seen(before) : null; },
    getAttribute: (name) => attribute(node, PAGE_NAMES[name] ?? name) ?? null,
    querySelectorAll: (selector) => findElements(node, (found) => found !== node
      && attribute(found, selector.slice(1, -1)) !== undefined).map(seen),
  };
}

const comparable = async (source: string): Promise<string> => (await renderMyst(source)).html
  .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
  .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
  .replace(/\bmyst-(tab|tabpanel|radio-group|radio)-\d+/gu, "myst-$1")
  .replace(/>\s+</gu, "><")
  .replace(/\n{2,}/gu, "\n")
  .trim();

/** The editor of each top-level rendered block: where Thread writes, and what the page then shows. */
async function editors(source: string): Promise<string[]> {
  const { html } = await renderMyst(source);
  const document = parseHtml(`<main id="sphinx-myst-preview-content">${html}</main>`);
  const mapped = new Set<unknown>(findElements(document, (node) => attribute(node, "data-line") !== undefined));
  const top = ([...mapped] as HtmlElement[]).filter((node) => {
    for (let parent = node.parentNode; parent; parent = (parent as HtmlElement).parentNode) {
      if (mapped.has(parent)) return false;
    }
    return true;
  });
  const lines = source.split("\n");
  const out: string[] = [];
  for (const node of top) {
    const line = Number(attribute(node, "data-line"));
    const endLine = Number(attribute(node, "data-end-line") ?? line);
    const where = `${node.tagName} ${line}-${endLine}`;
    if (!holdsWholeBlock(seen(node))) {
      out.push(`${where}: box`);
      continue;
    }
    const value = lines.slice(line - 1, endLine).join("\n");
    const made = insertThread({ value, selectionStart: 0, selectionEnd: 0, scope: "block" });
    if (!made) continue;
    const after = [...lines.slice(0, line - 1), made.edit.text, ...lines.slice(endLine)].join("\n");
    assert.equal(await comparable(after), await comparable(source), `${where} of ${JSON.stringify(after)}`);
    const { threads } = await readThreadSource(after);
    assert.deepEqual(threads.map((thread) => [thread.id, thread.reason]), [[made.threadId, undefined]],
      JSON.stringify(after));
    out.push(`${where}: text`);
  }
  return out;
}

// @tests_req SwRS-MDOKFSTUDIO-PALETTE-114#S7
test("thread writes into the text only where the editor holds a whole block of the document", async () => {
  const rows: Array<[string, string[]]> = [
    ["Intro.\n\n(lab)=\n# Title\n\nText.\n", ["p 1-1: text", "h1 4-4: box", "p 6-6: text"]],
    ["(lab)=\nA labelled paragraph.\n", ["p 2-2: box"]],
    ["(lab)=\n\n# Title\n", ["h1 3-3: box"]],
    ["(a)=\n(b)=\n## Two labels\n", ["h2 3-3: box"]],
    ["(lab)=\n- one\n- two\n", ["ul 2-3: box"]],
    ["(lab)=\n:::{note}\nBody.\n:::\n", ["aside 2-4: box"]],
    ["- one\n\n  (in)=\n  Labelled inside the list.\n", ["ul 1-4: text"]],
    [":::{table} Cap\n| a |\n| - |\n| 1 |\n:::\n", ["p 1-1: box", "table 2-4: box"]],
    ["```{topic} T\nx\n```\n", ["p 2-2: box"]],
    ["Text[^a].\n\n[^a]: The note.\n", ["p 1-1: text", "p 3-3: box"]],
    ["{.red}\nA paragraph.\n", ["p 1-2: text"]],
    ["---\ntitle: x\n---\n# Title\n", ["h1 4-4: text"]],
    [":::{note}\n:class: tip\nBody.\n:::\n", ["aside 1-4: text"]],
    ["::::{tab-set}\n:::{tab-item} One\nBody.\n:::\n::::\n", ["div 1-5: text"]],
    ["- ( ) a\n- (x) b\n", ["ul 1-2: text"]],
    ["Para:\n```\nx\n```\n", ["p 1-1: text", "code 2-4: text"]],
    ["> quoted\n> more\n\n| a |\n| - |\n| 1 |\n", ["blockquote 1-2: text", "table 4-6: text"]],
  ];
  for (const [source, expected] of rows) assert.deepEqual(await editors(source), expected, JSON.stringify(source));
});
