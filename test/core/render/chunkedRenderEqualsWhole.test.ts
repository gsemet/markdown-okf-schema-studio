import * as assert from "node:assert/strict";
import { test } from "node:test";

import { clearIncrementalRenderCache } from "../../../src/core/render/incrementalRender";
import { loadEngine } from "../../../src/core/render/mystEngine";
import { renderMyst, renderSinglePass } from "../../../src/core/render/mystRenderer";
import { CHUNK_POSITIONS, EDITS, embed, section, sections, type ChunkPosition } from "./incrementalCorpus";

/** Blocks whose rendering carries a line, a block or a counter number. */
const BLOCKS: ReadonlyArray<{ readonly name: string; readonly markdown: string }> = [
  {
    name: "text that looks like line, tab, radio, math style and block numbers (paragraph)",
    markdown: 'The attribute data-line="5" and the ids myst-tab-20-0, myst-radio-5, studio-math-style-2 and source-block-3 are only words.',
  },
  {
    name: "text that looks like line, tab, radio, math style and block numbers (code block)",
    markdown: '```html\n<p data-line="5" id="myst-tab-20-0">myst-radio-5 studio-math-style-2 source-block-3</p>\n```',
  },
  {
    name: "the same words in a table cell and a heading",
    markdown: '## myst-tab-20-0 data-line="5"\n\n| a | b |\n|---|---|\n| source-block-3 | myst-radio-5 |',
  },
  { name: "a repeated heading", markdown: "## Heading 7\n\nA second section with a heading that already exists." },
  { name: "numbered headings and a table", markdown: "# Part\n\n## Sub\n\n### Subsub\n\n| a | b |\n|---|---|\n| 1 | 2 |" },
  { name: "a figure", markdown: ":::{figure} image.png\nCaption of the figure.\n:::" },
  { name: "a titled table", markdown: ":::{table} A caption\n| a | b |\n|---|---|\n| 1 | 2 |\n:::" },
  { name: "equations", markdown: "$$\na^2 + b^2 = c^2\n$$\n\nand inline $x_1$ and $y_2$." },
  {
    name: "tabs and a radio group",
    markdown: "::::{tab-set}\n:::{tab-item} One\nFirst\n:::\n:::{tab-item} Two\nSecond\n:::\n::::\n\n- ( ) one\n- (x) two",
  },
  { name: "a quote", markdown: "> quoted line one\n> quoted line two" },
  { name: "a nested list", markdown: "1. one\n   - inner\n   - inner two\n2. two\n\n   continued paragraph" },
  { name: "an indented code block", markdown: "    indented code\n    more code" },
  { name: "an admonition and an alert", markdown: ":::{note}\nA note.\n:::\n\n> [!WARNING]\n> Careful." },
  { name: "a block of raw HTML", markdown: "<div>\n\nraw html\n\n</div>" },
  { name: "a checklist", markdown: "- [ ] first\n- [x] second\n- [ ] third" },
  {
    name: "a comment thread",
    markdown: '<!-- COMMENT:t_1:start -->\nCommented text.\n<!-- COMMENT:t_1:end -->\n\n```thread\nid: t_1\n```',
  },
];

async function wholeRender(source: string): Promise<string> {
  const engine = await loadEngine();
  return (await renderSinglePass(source, undefined, engine)).html;
}

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S11
for (const block of BLOCKS) {
  test(`chunked render equals whole render: ${block.name}`, async () => {
    for (const position of CHUNK_POSITIONS satisfies readonly ChunkPosition[]) {
      clearIncrementalRenderCache();
      const source = embed(block.markdown, position, "case");
      const cold = await renderMyst(source);
      assert.ok(cold.htmlChunks && cold.htmlChunks.length >= 2, `${position}: the document is rendered in chunks`);
      assert.equal(cold.html, await wholeRender(source), `${position}: cold render`);

      // Edits of the same text with a warm cache: chunks that moved are shifted, not rendered again.
      const parts = sections(120);
      parts.splice(position === "first" ? 2 : position === "middle" ? 60 : 120, 0, `MARK case\n\n${block.markdown}\n`);
      for (const edit of EDITS) {
        const edited = edit.apply(parts).join("\n");
        const warm = await renderMyst(edited);
        assert.ok(warm.htmlChunks && warm.htmlChunks.length >= 2, `${position}, ${edit.name}: chunks`);
        assert.equal(warm.html, await wholeRender(edited), `${position}, ${edit.name}: warm render`);
        // Back to the first text: the moved chunks return to their lines.
        const back = await renderMyst(parts.join("\n"));
        assert.equal(back.html, await wholeRender(parts.join("\n")), `${position}, back after ${edit.name}`);
      }
    }
  });
}

test("a heading present in two chunks is numbered as in the whole render", async () => {
  clearIncrementalRenderCache();
  const parts = [...sections(60), section(5), ...sections(60, 61)];
  const source = parts.join("\n");
  const chunked = await renderMyst(source);
  assert.ok(chunked.htmlChunks && chunked.htmlChunks.length >= 2);
  assert.equal(chunked.html, await wholeRender(source));
});
