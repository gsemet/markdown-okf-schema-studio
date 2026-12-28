import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { PALETTE_MODES } from "../../../src/core/configuration/settingsRegistry";
import { createEditActions } from "../../../src/page/modules/editActions";
import type { EditActionMode } from "../../../src/page/modules/editActions";
import { createEditPalette } from "../../../src/page/modules/editPalette";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";
import { FakeDocument } from "./fakeDom";

/**
 * Syntax coverage of the `/` menu: every syntax the extension renders (the writing skill's "What
 * renders" table, which a test renders in full) has a slash entry in the palette mode that offers
 * it, or a documented exception. The slash menu and the palette are built from one registry, so
 * the entry also stands for the toolbar button.
 */

/** The text box the palette acts on, with one paragraph: Thread is offered only around a block. */
class Box {
  public selectionStart = 0;
  public selectionEnd = 0;
  public readonly value = "A paragraph.";
  public focus(): void {}
  public setAttribute(): void {}
  public removeAttribute(): void {}
  public getBoundingClientRect() { return { left: 0, top: 0, bottom: 0 }; }
}

function slashKeys(mode: EditActionMode): Set<string> {
  const palette = createEditPalette(new FakeDocument() as unknown as Document, {
    actions: createEditActions(["python"], createMarkdownTableTools()),
    getControl: () => new Box(),
    applyTextEdit: () => undefined,
    openPanel: () => undefined,
    pickHost: () => undefined,
    mode,
    scope: "block",
  });
  return new Set(palette.menuEntries().map((entry) => entry.key));
}

const keysByMode = Object.fromEntries(PALETTE_MODES.map((mode) => [mode, slashKeys(mode)])) as Record<EditActionMode, Set<string>>;

interface Covered {
  /** The syntax, as the skill or the renderer names it. */
  syntax: string;
  /** The `/` menu entry key (`action` or `action:argument`) and the first palette mode listing it. */
  slash: string;
  mode: EditActionMode;
}

interface Exempt {
  syntax: string;
  /** Why the syntax has no slash entry of its own. */
  exception: string;
}

type Row = Covered | Exempt;

/** Every rendered syntax and its way in. Add the syntax here when the renderer or the skill gains one. */
const SYNTAXES: Row[] = [
  // GFM
  { syntax: "headings", slash: "heading:2", mode: "strict" },
  { syntax: "tables", slash: "table", mode: "strict" },
  { syntax: "column alignment :-- --:", slash: "columnAlign", mode: "gfm" },
  { syntax: "task lists - [ ]", slash: "checkbox", mode: "gfm" },
  { syntax: "footnotes [^1]", slash: "footnote", mode: "gfm" },
  { syntax: "alerts > [!NOTE]", slash: "alert:NOTE", mode: "gfm" },
  { syntax: "~~strike~~", slash: "strikethrough", mode: "strict" },
  { syntax: "bold, italic, links, images, quotes, rules, lists", slash: "bold", mode: "strict" },
  { syntax: "autolinks", exception: "A bare URL becomes a link by itself when typed; the Link action covers an explicit one." },
  // Code
  { syntax: "fenced code with a language", slash: "codeFence", mode: "strict" },
  { syntax: "{code-block}", slash: "codeBlock", mode: "myst" },
  // Math
  { syntax: "$x$, $$ $$, {math}", slash: "math", mode: "myst" },
  // Admonitions
  { syntax: ":::{note}", slash: "admonition:note", mode: "myst" },
  { syntax: ":::{tip}", slash: "admonition:tip", mode: "myst" },
  { syntax: ":::{warning}", slash: "admonition:warning", mode: "myst" },
  { syntax: ":::{important}", slash: "admonition:important", mode: "myst" },
  { syntax: ":::{danger}", slash: "admonition:danger", mode: "myst" },
  { syntax: ":::{versionadded}", slash: "admonition:versionadded", mode: "myst" },
  { syntax: ":::{versionchanged}", slash: "admonition:versionchanged", mode: "myst" },
  { syntax: ":::{deprecated}", slash: "admonition:deprecated", mode: "myst" },
  { syntax: ":class: dropdown", slash: "dropdown", mode: "myst" },
  // Layout
  { syntax: "{card}", slash: "card", mode: "myst" },
  { syntax: "{grid} and {grid-item-card}", slash: "grid", mode: "myst" },
  { syntax: "{tab-set} and {tab-item}", slash: "tabs", mode: "myst" },
  { syntax: "{figure}", slash: "figure", mode: "myst" },
  { syntax: "{list-table}", exception: "Made from a pipe or HTML table with the List table action, which the slash menu lists only with the caret in a table." },
  { syntax: "{toctree}", exception: "Project navigation written by hand; not in the writing skill (it needs the project's document names)." },
  // Inline
  { syntax: "{kbd}", slash: "roleKbd", mode: "myst" },
  { syntax: "{ref} and (name)= labels", slash: "ref", mode: "myst" },
  { syntax: "definition lists", slash: "deflist", mode: "myst" },
  // Diagrams
  { syntax: "mermaid fence", slash: "mermaid", mode: "gfm" },
  { syntax: "plantuml fence", slash: "plantuml", mode: "full" },
  { syntax: "{mermaid} file.mmd", exception: "Names a Mermaid file the writer keeps; the image picker lists images only, so a file entry needs its own picker." },
  { syntax: "{uml} file.puml", exception: "Includes a .puml file the writer names; the image picker lists images only, so a file entry needs its own picker." },
  { syntax: "excalidraw fence", exception: "The scene is the JSON the Excalidraw editor saves, pasted or kept in a file; an empty template would draw nothing." },
  { syntax: "{excalidraw} file.excalidraw", exception: "Names an Excalidraw file the writer keeps; the image picker lists images only, so a file entry needs its own picker." },
  { syntax: "drawio fence", exception: "The diagram is the XML draw.io saves, pasted or kept in a file; an empty template would draw nothing." },
  { syntax: "{drawio} file.drawio", exception: "Names a draw.io file the writer keeps; the image picker lists images only, so a file entry needs its own picker." },
  // Charts
  { syntax: "vega-lite fence", slash: "vegaLite", mode: "full" },
  { syntax: "vega fence", slash: "vega", mode: "full" },
  { syntax: "{vega-lite} file.vl.json and {vega} file.vg.json", exception: "Name a chart file the writer keeps; the image picker lists images only, so a file entry needs its own picker." },
  // Images, navigation, HTML, choices, metadata, review
  { syntax: "![alt](path)", slash: "image", mode: "strict" },
  { syntax: "[TOC]", slash: "toc", mode: "strict" },
  { syntax: "{contents}", exception: "Same table of contents as [TOC], which the Table of contents action writes; a second form is not worth an entry." },
  { syntax: "<details>", slash: "details", mode: "gfm" },
  { syntax: "<kbd>", slash: "kbd", mode: "gfm" },
  { syntax: "<sub> and <sup>", slash: "sub", mode: "myst" },
  { syntax: "<div align>, <p align>, <img width>, <picture>", exception: "Presentation HTML for README files, written by hand; no insert form is defined for it." },
  { syntax: "radio group ( ) (x)", slash: "option", mode: "gfm" },
  { syntax: "YAML front matter", exception: "Edited in the properties table (schema aware), not inserted from the text box." },
  { syntax: "<!-- TODO: text -->", slash: "todo", mode: "strict" },
  { syntax: "<!-- THREAD ... -->", slash: "thread", mode: "strict" },
];

const isCovered = (row: Row): row is Covered => "slash" in row;

// @tests_req SwRS-MDOKFSTUDIO-EDIT-128#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-128#S2
test("CR 248: every covered syntax has a slash entry in its mode and in the modes above, not below", () => {
  for (const row of SYNTAXES.filter(isCovered)) {
    const rank = PALETTE_MODES.indexOf(row.mode);
    assert.ok(rank >= 0, row.syntax);
    PALETTE_MODES.forEach((mode, at) => {
      assert.equal(keysByMode[mode].has(row.slash), at >= rank, row.syntax + ": " + row.slash + " in " + mode);
    });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-128#S2
test("CR 248: every exception is justified and each syntax is listed once", () => {
  const exempt = SYNTAXES.filter((row): row is Exempt => !isCovered(row));
  assert.ok(exempt.length > 0);
  for (const row of exempt) {
    assert.ok(row.exception.length >= 40, row.syntax + ": a reason, not a word");
  }
  assert.equal(new Set(SYNTAXES.map((row) => row.syntax)).size, SYNTAXES.length, "each syntax once");
});

const skill = fs.readFileSync(
  path.resolve(__dirname, "../../../../skills/writing-for-markdown-okf-schema-studio/SKILL.md"), "utf8");

/** The directives and fence languages the skill's "What renders" table names. */
function skillSyntaxes(): { directives: string[]; fences: string[] } {
  const table = skill.slice(skill.indexOf("## What renders"), skill.indexOf("## Taste"));
  return {
    directives: [...new Set([...table.matchAll(/`:{0,4}\{([a-z-]+)\}/gu)].map((match) => match[1]!))],
    fences: [...new Set([...table.matchAll(/`([a-z-]+)` (?:and `([a-z-]+)` )?fences?/gu)].flatMap((match) => [match[1]!, match[2]].filter((name): name is string => name !== undefined)))],
  };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-128#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-128#S2
test("CR 248: every directive and fence language of the writing skill is in the syntax list", () => {
  const named = SYNTAXES.map((row) => row.syntax).join("\n");
  const { directives, fences } = skillSyntaxes();
  // The table must still name the families this audit is built on.
  for (const expected of ["card", "grid", "tab-set", "figure", "list-table", "uml", "contents", "versionadded"]) {
    assert.ok(directives.includes(expected), "the skill table names {" + expected + "}");
  }
  assert.deepEqual(fences.sort(), ["drawio", "excalidraw", "mermaid", "plantuml", "vega", "vega-lite"]);
  for (const name of directives) {
    assert.ok(named.includes("{" + name + "}"), "{" + name + "} has a row");
  }
  for (const name of fences) assert.ok(named.includes(name + " fence"), name + " fence has a row");
});

function insertion(id: string, value: string, at: number): { value: string; selected: string } {
  const edit = createEditActions(["python"], createMarkdownTableTools()).byId.get(id)!.apply({
    value, selectionStart: at, selectionEnd: at, scope: "block",
  })!;
  return {
    value: value.slice(0, edit.start) + edit.text + value.slice(edit.end),
    selected: edit.text.slice(edit.selectionStart - edit.start, edit.selectionEnd - edit.start),
  };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S9
// @tests_req SwRS-MDOKFSTUDIO-EDIT-131#S2
test("CR 248: tabs inserts a tab set of two tabs set apart, first title selected, in MyST and Full", () => {
  const out = insertion("tabs", "Intro\n\nOutro", 5);
  assert.equal(out.value,
    "Intro\n\n::::{tab-set}\n:::{tab-item} Tab 1\nContent\n:::\n:::{tab-item} Tab 2\nContent\n:::\n::::\n\nOutro");
  assert.equal(out.selected, "Tab 1");
  for (const mode of ["strict", "gfm"] as const) assert.equal(keysByMode[mode].has("tabs"), false, mode);
  for (const mode of ["myst", "full"] as const) assert.equal(keysByMode[mode].has("tabs"), true, mode);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S9
// @tests_req SwRS-MDOKFSTUDIO-EDIT-131#S3
test("CR 248: plantuml inserts a sequence diagram fence set apart, first message selected, in Full only", () => {
  const out = insertion("plantuml", "Intro\n\nOutro", 5);
  assert.equal(out.value, "Intro\n\n```plantuml\n@startuml\nAlice -> Bob: Hello\n@enduml\n```\n\nOutro");
  assert.equal(out.selected, "Hello");
  for (const mode of ["strict", "gfm", "myst"] as const) assert.equal(keysByMode[mode].has("plantuml"), false, mode);
  assert.equal(keysByMode.full.has("plantuml"), true);
});

/** What each covered entry writes: the argument its list or form gives, and the syntax it must hold. */
const WRITES: Record<string, { writes: string; arg?: string; text?: string }> = {
  "heading:2": { writes: "## " }, table: { writes: "| --- |", arg: "2x2" },
  columnAlign: { writes: ":---:", arg: "center", text: "| a |\n| --- |\n| 1 |" },
  checkbox: { writes: "- [ ] " }, footnote: { writes: "[^1]: " }, "alert:NOTE": { writes: "> [!NOTE]" },
  strikethrough: { writes: "~~" }, bold: { writes: "**" }, codeFence: { writes: "```\n" },
  math: { writes: "$paragraph$", arg: "inline" }, "admonition:note": { writes: ":::{note}" },
  "admonition:tip": { writes: ":::{tip}" }, "admonition:warning": { writes: ":::{warning}" },
  "admonition:important": { writes: ":::{important}" }, "admonition:danger": { writes: ":::{danger}" },
  "admonition:versionadded": { writes: ":::{versionadded}" },
  "admonition:versionchanged": { writes: ":::{versionchanged}" },
  "admonition:deprecated": { writes: ":::{deprecated}" }, dropdown: { writes: ":class: dropdown" },
  card: { writes: ":::{card}" }, grid: { writes: "{grid-item-card}" }, tabs: { writes: "{tab-item}" },
  figure: { writes: ":::{figure} a.png", arg: "a.png" }, roleKbd: { writes: "{kbd}`" },
  ref: { writes: "{ref}`", arg: "target" }, deflist: { writes: "\n: " }, mermaid: { writes: "```mermaid" },
  plantuml: { writes: "```plantuml" }, vegaLite: { writes: "```vega-lite" }, vega: { writes: "```vega\n" },
  image: { writes: "![", arg: "a.png" }, toc: { writes: "[TOC]" }, details: { writes: "<details>" },
  kbd: { writes: "<kbd>" }, sub: { writes: "{sub}`" }, option: { writes: "- ( ) " },
  todo: { writes: "<!-- TODO: " }, thread: { writes: ":thread" },
};

// @tests_req SwRS-MDOKFSTUDIO-EDIT-128#S1
test("each covered entry writes its syntax, by itself or through the form it opens", () => {
  const actions = createEditActions(["python"], createMarkdownTableTools());
  for (const row of SYNTAXES.filter(isCovered)) {
    const [id, variant] = row.slash.split(":");
    const action = actions.byId.get(id as never)!;
    // The code-block entry only opens its form, which writes the directive (SwRS-MDOKFSTUDIO-EDIT-127).
    if (action.panel === "codeBlock") continue;
    const { writes, arg = variant, text = "A paragraph." } = WRITES[row.slash];
    const written = action.apply({
      value: text, selectionStart: 2, selectionEnd: Math.min(11, text.length), scope: "block",
      ...(arg === undefined ? {} : { arg }),
    });
    assert.ok(written?.text.includes(writes), row.syntax + ": " + row.slash + " writes " + writes);
  }
});
