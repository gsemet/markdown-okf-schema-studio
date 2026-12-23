/**
 * CR 653: the start marker goes in one of five places (R0 to R4 and the continuation-line exception).
 * Each row writes a new comment on one word of a source, LF and CRLF, and checks the exact text the
 * planner writes, the start the reading function resolves, the page (only the hidden marker elements
 * differ), and that deleting the thread gives the document back byte for byte (R1 pipes excepted).
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { markerLines } from "../../../src/core/comments/inFileCatalogue";
import { planNewThread, type NewThread } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { resolveStart } from "../../../src/core/comments/inFileStart";
import { planDelete } from "../../../src/core/comments/inFileThreads";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import { scanSource } from "../../../src/core/mapping/rawCopyScan";
import { renderMyst } from "../../../src/core/render/mystRenderer";

const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};
const S = "<!-- COMMENT:t_1:start -->";
const E = "<!-- COMMENT:t_1:end -->";
const EOLS: Array<[string, (text: string) => string]> = [["LF", (text) => text], ["CRLF", (text) => text.replace(/\n/gu, "\r\n")]];

interface Row {
  name: string;
  source: string;
  /** The first selected word, and the last one when the passage has several. */
  from: string;
  to?: string;
  /** What the planner writes, without the thread block. */
  written: string;
  /** What the passage starts with; absent for a whole-block thread. */
  starts?: string;
  /** What deleting the thread gives: the source, unless said. */
  deleted?: string;
}

const ROWS: Row[] = [
  // The reproduction table of the specification (on main, each row started elsewhere than on its word).
  {
    name: "a paragraph after a paragraph (R2, was a glued marker at the end of the paragraph before)",
    source: "Intro.\n\nInner text.\n",
    from: "Inner",
    written: `Intro.\n\n${S}\nInner${E} text.\n`,
    starts: "Inner",
  },
  {
    name: "a later list item (R3)",
    source: "- one\n- Inner text\n",
    from: "Inner",
    written: `- one\n- ${S}\n  Inner${E} text\n`,
    starts: "Inner",
  },
  {
    name: "an untitled admonition after a paragraph (R2 under its opening line)",
    source: "Intro.\n\n:::{note}\nInner text.\n:::\n",
    from: "Inner",
    written: `Intro.\n\n:::{note}\n${S}\nInner${E} text.\n:::\n`,
    starts: "Inner",
  },
  {
    name: "an untitled admonition whose first child is 3 levels deep",
    source: "Intro.\n\n::::{note}\n:::{tip}\nInner text.\n:::\n::::\n",
    from: "Inner",
    written: `Intro.\n\n::::{note}\n:::{tip}\n${S}\nInner${E} text.\n:::\n::::\n`,
    starts: "Inner",
  },
  {
    name: "a titled admonition body",
    source: "Intro.\n\n:::{admonition} Title two\nInner text.\n:::\n",
    from: "Inner",
    written: `Intro.\n\n:::{admonition} Title two\n${S}\nInner${E} text.\n:::\n`,
    starts: "Inner",
  },
  {
    name: "a titled card body",
    source: "::::{grid} 2\n:::{grid-item-card} Card\nInner text.\n:::\n::::\n",
    from: "Inner",
    written: `::::{grid} 2\n:::{grid-item-card} Card\n${S}\nInner${E} text.\n:::\n::::\n`,
    starts: "Inner",
  },
  {
    name: "the first tab",
    source: "::::{tab-set}\n:::{tab-item} One\nInner text.\n:::\n::::\n",
    from: "Inner",
    written: `::::{tab-set}\n:::{tab-item} One\n${S}\nInner${E} text.\n:::\n::::\n`,
    starts: "Inner",
  },
  {
    name: "an admonition after a closed sibling",
    source: ":::{note}\nOne.\n:::\n\n:::{note}\nInner text.\n:::\n",
    from: "Inner",
    written: `:::{note}\nOne.\n:::\n\n:::{note}\n${S}\nInner${E} text.\n:::\n`,
    starts: "Inner",
  },
  {
    name: "the second untitled card, option line included",
    source: "::::{grid} 2\n:::{grid-item-card}\nOne.\n:::\n:::{grid-item-card}\n:class: tip\nInner text.\n:::\n::::\n",
    from: "Inner",
    written: `::::{grid} 2\n:::{grid-item-card}\nOne.\n:::\n:::{grid-item-card}\n:class: tip\n${S}\nInner${E} text.\n:::\n::::\n`,
    starts: "Inner",
  },
  {
    name: "a footnote (R3, indented four spaces)",
    source: "Text[^1].\n\n[^1]: The note here.\n",
    from: "The",
    written: `Text[^1].\n\n[^1]: ${S}\n    The${E} note here.\n`,
    starts: "The",
  },
  {
    name: "a word of an admonition title (R1)",
    source: "Intro.\n\n:::{admonition} Title two\nInner text.\n:::\n",
    from: "Title",
    written: `Intro.\n\n:::{admonition} ${S}Title${E} two\nInner text.\n:::\n`,
    starts: "Title",
  },
  {
    name: "a word of a card title (R1)",
    source: "::::{grid} 2\n:::{grid-item-card} Card one\nInner text.\n:::\n::::\n",
    from: "Card",
    written: `::::{grid} 2\n:::{grid-item-card} ${S}Card${E} one\nInner text.\n:::\n::::\n`,
    starts: "Card",
  },
  {
    name: "a word of a tab title (R1)",
    source: "::::{tab-set}\n:::{tab-item} One two\nInner text.\n:::\n::::\n",
    from: "two",
    written: `::::{tab-set}\n:::{tab-item} One ${S}two${E}\nInner text.\n:::\n::::\n`,
    starts: "two",
  },
  {
    name: "a paragraph right after a closing fence with no blank line (the refusal is gone)",
    source: ":::{note}\nA.\n:::\nParagraph words.\n",
    from: "Paragraph",
    written: `:::{note}\nA.\n:::\n${S}\nParagraph${E} words.\n`,
    starts: "Paragraph",
  },
  {
    name: "an admonition right after a closing fence with no blank line",
    source: ":::{note}\nA.\n:::\n:::{tip}\nInner text.\n:::\n",
    from: "Inner",
    written: `:::{note}\nA.\n:::\n:::{tip}\n${S}\nInner${E} text.\n:::\n`,
    starts: "Inner",
  },
  // R0 to R4 and the exception.
  {
    name: "R0: a word inside a line",
    source: "Il faut installer le **serveur**.\n",
    from: "installer",
    written: `Il faut ${S}installer${E} le **serveur**.\n`,
    starts: "installer",
  },
  {
    name: "R1: an ATX heading",
    source: "## Installation du serveur\n",
    from: "Installation",
    written: `## ${S}Installation${E} du serveur\n`,
    starts: "Installation",
  },
  {
    name: "R1: a task item, after its box",
    source: "- [x] Installer le **serveur**\n",
    from: "Installer",
    // Two spaces after the box: with one, a line that opens with a comment is an HTML block to markdown-it-py.
    written: `- [x]  ${S}Installer${E} le **serveur**\n`,
    starts: "Installer",
  },
  {
    name: "R1: a task item written with two spaces after its box keeps them when the thread is deleted",
    source: "- [x]  Installer le **serveur**\n",
    from: "Installer",
    written: `- [x]   ${S}Installer${E} le **serveur**\n`,
    starts: "Installer",
  },
  {
    name: "R1: a task item written with three spaces after its box keeps them when the thread is deleted",
    source: "- [ ]   Installer le **serveur**\n",
    from: "Installer",
    written: `- [ ]    ${S}Installer${E} le **serveur**\n`,
    starts: "Installer",
  },
  {
    name: "R1: a table cell with pipes",
    source: "| Nom | Rôle |\n| --- | --- |\n| web | front |\n",
    from: "Nom",
    written: `| ${S}Nom${E} | Rôle |\n| --- | --- |\n| web | front |\n`,
    starts: "Nom",
  },
  {
    name: "R1: a table without outer pipes gets them on every row, and keeps them when the thread goes",
    source: "Nom | Rôle\n--- | ---\nweb | front\n",
    from: "Nom",
    written: `| ${S}Nom${E} | Rôle |\n| --- | --- |\n| web | front |\n`,
    starts: "Nom",
    deleted: "| Nom | Rôle |\n| --- | --- |\n| web | front |\n",
  },
  {
    name: "R1: a table without outer pipes whose row holds a long run of spaces",
    source: `Nom | Rôle\n--- | ---\nweb | a${" ".repeat(500)}b  \n`,
    from: "Nom",
    written: `| ${S}Nom${E} | Rôle |\n| --- | --- |\n| web | a${" ".repeat(500)}b |  \n`,
    starts: "Nom",
    deleted: `| Nom | Rôle |\n| --- | --- |\n| web | a${" ".repeat(500)}b |  \n`,
  },
  {
    name: "R2: a quote paragraph keeps its prefix",
    source: "> One.\n>\n> Inner text.\n",
    from: "Inner",
    written: `> One.\n>\n> ${S}\n> Inner${E} text.\n`,
    starts: "Inner",
  },
  {
    name: "R2: a GitHub alert body",
    source: "> [!NOTE]\n> Installer le **serveur**.\n",
    from: "Installer",
    written: `> [!NOTE]\n> ${S}\n> Installer${E} le **serveur**.\n`,
    starts: "Installer",
  },
  {
    name: "R2: a later paragraph of a list item keeps the indentation",
    source: "- Préparer la machine.\n\n  Ensuite installer le serveur.\n",
    from: "Ensuite",
    written: `- Préparer la machine.\n\n  ${S}\n  Ensuite${E} installer le serveur.\n`,
    starts: "Ensuite",
  },
  {
    name: "R3: a numbered item",
    source: "1. Préparer\n2. Installer le `serveur`\n3. Tester\n",
    from: "Installer",
    written: `1. Préparer\n2. ${S}\n   Installer${E} le \`serveur\`\n3. Tester\n`,
    starts: "Installer",
  },
  {
    name: "R3: a first bullet item that starts with emphasis keeps R3",
    source: "- **Installer** le serveur\n",
    from: "**Installer",
    to: "Installer",
    written: `- ${S}\n  **Installer${E}** le serveur\n`,
    starts: "**Installer",
  },
  {
    name: "R4: a code block is a whole block",
    source: "Intro.\n\n```py\ncode\n```\n",
    from: "code",
    written: `Intro.\n\n${S}\n\`\`\`py\ncode\n\`\`\`\n${E}\n`,
  },
  {
    name: "R4 (Q11): a selection from a title into the body takes the whole container",
    source: "Intro.\n\n:::{admonition} Title two\nInner text.\n:::\n",
    from: "two",
    to: "Inner",
    written: `Intro.\n\n${S}\n:::{admonition} Title two\nInner text.\n:::\n${E}\n`,
  },
  {
    name: "the exception: a word that opens a continuation line goes at the end of the line before",
    source: "Line one\nline two here.\n",
    from: "line",
    written: `Line one${S}\nline${E} two here.\n`,
    starts: "line",
  },
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S3
test("the lines of comments that hold one another are lines of markers", () => {
  const source = `Text.\n<!-- COMMENT:t_8:thread\n<!-- COMMENT:t_9:thread\n-->\nWords ${S}here.\n`;
  assert.deepEqual([...markerLines(source, scanSource(source))].sort(), [1, 2, 3]);
});

/** The part of a document that holds the text: the thread block, written after it, is cut. */
const withoutBlock = (text: string): string => text.replace(/\r?\n<!-- COMMENT:t_1:thread[\s\S]*$/u, "");

/** The page of `source` without the marker elements, the source line numbers and the space between tags. */
async function page(source: string): Promise<string> {
  const { html } = await renderMyst(source);
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/\bmyst-(tab|tabpanel|radio-group|radio)-\d+/gu, "myst-$1")
    .replace(/(<input\b[^>]*>)[ \t]{2,}/gu, "$1 ")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

for (const [eol, convert] of EOLS) {
  for (const row of ROWS) {
    /** @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1 */
    test(`${row.name} (${eol})`, async () => {
      const source = convert(row.source);
      const start = source.indexOf(row.from);
      const to = row.to ?? row.from;
      const placed = await planNewThread(source, { kind: "offsets", start, end: source.indexOf(to, start) + to.length }, THREAD);
      assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
      const after = applyTextEdits(source, placed.edits);
      assert.equal(withoutBlock(after), convert(row.written));
      const thread = (await readThreadSource(after)).threads.find((one) => one.id === "t_1");
      assert.ok(thread && !thread.reason, `the thread reads back: ${thread?.reason}`);
      if (row.starts !== undefined) {
        const at = resolveStart(after, thread);
        assert.ok(at !== undefined);
        assert.equal(after.slice(at, at + row.starts.length), row.starts);
      }
      // Nothing is added to the page but the hidden marker elements.
      assert.equal(await page(after), await page(source));
      // Deleting the thread gives the document back.
      assert.equal(applyTextEdits(after, planDelete(after, thread)), convert(row.deleted ?? row.source));
    });
  }
}
