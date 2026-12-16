/**
 * Step 1 of CR 614: one reference construct no longer sends the whole document to the full render.
 * A chunk takes what it needs from the rest of the document (the link definitions it uses, the counts
 * of figures, tables and equations before it) and its cache key holds them, and only its.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  clearIncrementalRenderCache,
  renderChunkedDocument,
  splitIntoRenderChunks,
} from "../../../src/core/render/incrementalRender";
import { loadEngine } from "../../../src/core/render/mystEngine";
import { renderMyst, renderSinglePass } from "../../../src/core/render/mystRenderer";
import { sections } from "./incrementalCorpus";

const figure = (name: string, caption: string): string => `:::{figure} missing.png\n${name === "" ? "" : `:name: ${name}\n`}\n${caption}\n:::\n`;
const at = (parts: readonly string[], changes: Record<number, string>): string[] =>
  parts.map((part, index) => changes[index] === undefined ? part : `${part}\n${changes[index]}\n`);

async function whole(source: string): Promise<string> {
  return (await renderSinglePass(source, undefined, await loadEngine())).html;
}

async function chunked(source: string): Promise<boolean> {
  const rendered = await renderMyst(source);
  assert.equal(rendered.html, await whole(source));
  return rendered.htmlChunks !== undefined;
}

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S14
test("a reference construct whose label is in the chunk of its reference is rendered per chunk", async () => {
  const constructs: Record<string, string> = {
    "{ref} to a labelled heading": "(held-target)=\n### Held target\n\nSee {ref}`held-target`.\n",
    "{numref} to a named figure": `${figure("held-figure", "A figure.")}\nSee {numref}\`held-figure\`.\n`,
    "{eq} to a labelled equation": "$$\nx = 1\n$$\n:label: held-equation\n\nSee {eq}`held-equation`.\n",
    "a link definition used in its chunk": "See [held definition][held-definition].\n\n[held-definition]: https://example.org/held \"Title\"\n",
    "a label before a blank line": "(held-label)=\n\n### Held label\n\nSee {ref}`held-label`.\n",
  };
  for (const [name, block] of Object.entries(constructs)) {
    for (const index of [2, 60, 119]) {
      clearIncrementalRenderCache();
      assert.equal(await chunked(at(sections(120), { [index]: block }).join("\n")), true, `${name}: chunks at ${index}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S14
test("a link definition is given to the chunks of other sections that use it", async () => {
  clearIncrementalRenderCache();
  const source = at(sections(120), {
    2: "Use [far definition] and [the same][far definition].",
    100: "[far definition]: https://example.org/far",
  }).join("\n");
  assert.equal(await chunked(source), true);
  const chunks = splitIntoRenderChunks(source, 1)!;
  const using = chunks.filter((chunk) => chunk.definitions !== undefined);
  assert.equal(using.length, 1, "only the chunk that uses the definition takes it");
  assert.match(using[0]!.text, /Use \[far definition\]/u);
  assert.match((await renderMyst(source)).html, /href="https:\/\/example\.org\/far"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S14
test("a figure, table or equation is numbered as in the whole render, and a number moves the chunks after it only", async () => {
  clearIncrementalRenderCache();
  const base = at(sections(120), {
    20: figure("", "Unnamed one."),
    50: `${figure("early-figure", "Early.")}\nSee {numref}\`early-figure\`.\n`,
    90: `${figure("late-figure", "Late.")}\nSee {numref}\`late-figure\`.\n`,
  });
  assert.equal(await chunked(base.join("\n")), true);
  assert.match((await renderMyst(base.join("\n"))).html, /Figure 3/u, "the late figure follows two others");
  // A figure added above: the chunks that show a number are rendered again, with the new numbers.
  const added = at(base, { 5: figure("", "Added above.") });
  assert.equal(await chunked(added.join("\n")), true);
  assert.match((await renderMyst(added.join("\n"))).html, /Figure 4/u);
  assert.equal(await chunked(base.join("\n")), true, "back to the first text");
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S14
test("a reference or link to a label of another chunk, a missing label, a label defined twice and a definition read in part keep the full render", async () => {
  const base = sections(120);
  const full: Record<string, string[]> = {
    "a reference to a label of another chunk": at(base, { 2: "See {ref}`far-label`.", 100: "(far-label)=\n### Far label" }),
    "a link to a label of another chunk": at(base, { 2: "See [far](far-label).", 100: "(far-label)=\n### Far label" }),
    "a reference to no label": at(base, { 2: "See {ref}`nowhere`." }),
    "a label defined twice": at(base, { 2: "(twice)=\n### One", 100: "(twice)=\n### Two" }),
    "a definition defined twice": at(base, { 2: "[twice]: https://a.org", 100: "[twice]: https://b.org" }),
    "a definition after text": at(base, { 2: "Some text\n[after]: https://a.org" }),
    "a definition with a title on the next line": at(base, { 2: "[next]: https://a.org\n\"A title\"" }),
    "a footnote": at(base, { 2: "A note.[^one]\n\n[^one]: The note." }),
    "a table of contents marker": at(base, { 2: "[TOC]" }),
  };
  for (const [name, parts] of Object.entries(full)) {
    clearIncrementalRenderCache();
    assert.equal(await chunked(parts.join("\n")), false, name);
  }
});

/** A long document of `count` blocks (one section each) with a reference construct in each tenth. */
function referencesDocument(count: number, word: string): string {
  const parts = sections(count);
  for (let index = 5; index < count; index += 10) {
    parts[index] += [
      "", `(label-${index})=`, `### Labelled ${index}`, "", `See {ref}\`label-${index}\` and [the definition][def-${index}].`, "",
      `[def-${index}]: https://example.org/${index}`, "", figure(`figure-${index}`, `Figure of ${index}.`), `See {numref}\`figure-${index}\`.`, "",
    ].join("\n");
  }
  parts[count >> 1] = parts[count >> 1]!.replace("Body paragraph", word);
  return parts.join("\n");
}

/** The characters given to the chunk renderer by `source`, with the chunk cache warm for `before`. */
async function charactersFor(before: string, source: string): Promise<number> {
  clearIncrementalRenderCache();
  const engine = await loadEngine();
  let characters = 0;
  const render = async (text: string, counted: boolean): Promise<void> => {
    const chunks = splitIntoRenderChunks(text, 1);
    assert.ok(chunks !== undefined, "the document with references is cut into chunks");
    await renderChunkedDocument(chunks, "", 1, undefined, {
      renderSingleChunk: async (chunkSource, context, startCounts) => {
        if (counted) characters += chunkSource.length;
        const rendered = await renderSinglePass(chunkSource, context, engine, startCounts);
        return { ...rendered, verifications: [] };
      },
      maxIncludeExpansions: 1000,
      maxIncludeChars: 10_000_000,
      maxExtensionWarnings: 10,
    });
  };
  await render(before, false);
  await render(source, true);
  return characters;
}

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S14
test("a one-word edit gives the chunk renderer the same number of characters at 250 and at 1,000 blocks", async () => {
  const small = await charactersFor(referencesDocument(250, "Body paragraph"), referencesDocument(250, "Rewritten"));
  const large = await charactersFor(referencesDocument(1000, "Body paragraph"), referencesDocument(1000, "Rewritten"));
  assert.ok(small > 0 && large > 0, "the edit is rendered");
  assert.ok(Math.abs(large - small) <= small * 0.1, `${small} characters at 250 blocks, ${large} at 1,000`);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S14
test("a reference whose label spans two lines takes the definition of another chunk", async () => {
  clearIncrementalRenderCache();
  const source = at(sections(120), {
    2: "Use [multi\nline] here.",
    100: "[multi line]: https://example.org/multi",
  }).join("\n");
  assert.equal(await chunked(source), true);
  assert.match((await renderMyst(source)).html, /href="https:\/\/example\.org\/multi"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-069#S14
test("a link definition inside a quote keeps the full render", async () => {
  clearIncrementalRenderCache();
  const source = at(sections(120), {
    2: "Use [quoted label] here.",
    100: "> [quoted label]: https://example.org/quoted",
  }).join("\n");
  assert.equal(splitIntoRenderChunks(source, 1), undefined);
  assert.equal(await chunked(source), false);
});
