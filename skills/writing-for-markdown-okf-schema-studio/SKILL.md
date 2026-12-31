---
name: writing-for-markdown-okf-schema-studio
description: Write or generate a Markdown document (implementation plan, report, design note,
  README, spec, runbook) that renders well in Markdown OKF Schema Studio, the VS Code Markdown
  preview. Use when asked to write, draft or generate a .md file for Markdown OKF Schema Studio, to
  make a document look good in it, or to choose diagrams, charts, cards, tabs or admonitions for it.
---

# Writing Markdown for Markdown OKF Schema Studio

Markdown OKF Schema Studio is a VS Code extension that renders Markdown as a styled page (themes
Cream, White, Dark) and lets the reader click a block to edit it. You already know CommonMark, GFM,
MyST, Mermaid, PlantUML, SVG and Vega-Lite. This skill says only what the extension renders, what
it does not, and how to choose. Every example here is rendered by its own pipeline in a test.

- **OKF**, the Open Knowledge Format: a folder with sub-folders of Markdown files that carry YAML
  front matter.
- **OKF-Schema**: a separate tool that provides JSON Schemas for OKF bundles
  (https://github.com/gsemet/okf-schema) and validates the front matter of the Markdown files. Full
  validation needs it installed: `uv tool install okf-schema` (commands `okf-schema`, `okfkb`,
  `okfreq`). The extension only helps to visualise the schema (field descriptions, enum values) and
  does not replace the validator.
- OKF-Schema and Markdown OKF Schema Studio have the same author.

## Install the extension or open the Copilot canvas

The skill only writes the documents; to view and annotate them, install the extension in VS Code
(`code --install-extension GaetanSemet.markdown-okf-schema-studio`,
[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio))
or VSCodium/Cursor ([Open VSX](https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio)),
or in GitHub Copilot App open the file in the `markdown-studio` canvas and guide the user: [references/copilot-canvas.md](references/copilot-canvas.md).

## What renders

| Family | Syntax rendered |
| --- | --- |
| GFM | headings, tables with `:--` `--:` alignment, task lists `- [ ]`, footnotes `[^1]`, alerts `> [!NOTE]` (also TIP, IMPORTANT, WARNING, CAUTION), autolinks (a web address, `www.example.com`, an e-mail address, `mailto:` and `xmpp:` addresses become links; `lodash@4.17.21`, `react@19.0.0-rc` and `pkg@1.x` do not: a link needs a last letter and no digit right after the `@`), `~~strike~~` or `~strike~` (three or more tildes never strike, and a single tilde between letters or digits, as in `5~10`, does not strike) |
| Code | fenced code with a language (highlighted; a line over 3,000 characters is plain text; over 1,000 in Markdown, Haml and a block of any language but JSON that holds the start of a Ruby `HAML` heredoc such as `<<~HAML`; over 20,000 in JSON), `{code-block}` with `:caption:`, `:linenos:`, `:emphasize-lines:`, `:name:` |
| Math | `$x^2$`, `$$ ... $$`, `{math}` |
| Admonitions | `:::{note}` `tip` `warning` `important` `danger` ... with an optional title; fold with `:class: dropdown` or a dropdown directive; `{versionadded}` `{versionchanged}` `{deprecated}` |
| Layout | `{card}` (`:header:` `:footer:`), `{grid}` + `{grid-item-card}` (header `^^^` body `+++` footer), `{tab-set}` + `{tab-item}`, `{figure}`, `{list-table}` |
| Inline | `{kbd}`, `{ref}` to a `(name)=` label above a heading, definition lists (`Term` then `: text`), `` `= this.field` `` shows a field of the document's own front matter ([examples](references/examples.md)) |
| Diagrams | `mermaid` fence (takes the theme's colours; no `themeVariables`, no `classDef` colour unless you mean it; see `references/examples.md`), `plantuml` fence (built in, no Java), `excalidraw` fence, `drawio` fence; a file by directive (`{mermaid} f.mmd`, `{uml} f.puml`, `{excalidraw} f.excalidraw`, `{drawio} f.drawio` with the option `:page:`: a page name or number) or by image link alone in its paragraph (`![alt](f.mmd)`, `.puml`, `.excalidraw`, `.drawio`); a body works too (`{mermaid}`); options `:alt:` `:width:` `:align:` `:caption:` `:label:` |
| Charts | `vega-lite` and `vega` fences or directives (`{vega-lite} c.vl.json`, `{vega} c.vg.json`), or `![alt](c.vl.json)` alone in its paragraph (a plain `.json` link is not drawn); JSON or YAML, inline `values` or a CSV, TSV, JSON file next to the chart, same options as diagrams; leave colours out, the editor theme sets them, except the `fill` of a `vega` text on a coloured mark (see `references/examples.md`), an own `config` sets sizes; hover detail on Vega-Lite marks, `"tooltip": null` to turn it off; Vega shows its own tooltips |
| Images | `![alt](path)` and `{figure}` for local PNG, JPEG, SVG files (inline SVG: see below); `.excalidraw.svg`, `.excalidraw.png`, `.drawio.svg` and `.drawio.png` are plain images |
| Navigation | `[TOC]` or `[[_TOC_]]` alone on a line, or `{contents}` (`:depth: 2`, `:local:`) |
| README HTML | `<div align>`, `<p align>`, `<img width>`, `<picture>`, `<details>`, `<kbd>`, `<sub>`, `<sup>` |
| Choices | two or more items of a Markdown list (each line starts with `- `) whose items start with `( )` or `(x)`: a radio group; the reader's click moves the `x` in the file (see "Radio groups" below) |
| Metadata | YAML front matter shows as a properties table (OKF, validated by OKF-Schema) |
| Review | `<!-- TODO: text -->` shows as a chip; a review thread is `<!-- COMMENT:<id>:start -->` and `<!-- COMMENT:<id>:end -->` around a passage plus a hidden `<!-- COMMENT:<id>:thread` block, shown as a highlight, with a `<target>` element for a passage of a code block, frames on a picture or an element of a Mermaid or PlantUML diagram written in the document, or of a `.mmd` or `.puml` file (see "Review threads" below); never write `<!-- THREAD ... -->` any more (older ones still show as chips) |

The palette mode (Strict, GFM, MyST, Full) only chooses the buttons of the reader's editing
palette. Every syntax above renders in every mode: write MyST freely, never downgrade to GFM.

Before writing a document, open [references/examples.md](references/examples.md) for any syntax of
the table that has no code example in SKILL.md (radio groups, definitions, `{ref}`, review threads).

## Taste: choose, do not stack

- One visual per idea, only where it beats a sentence. A plan of six sections wants two to four
  visuals, not twelve. Open with a short summary, then structure, then detail.
- Concepts, architecture, layers, before and after: a **hand-drawn SVG**. It is the most
  effective way to show an idea; write it in an `svg` fence (below).
- Flows, states, dependencies, timelines: **Mermaid**. Interactions between actors, class or
  component diagrams: **PlantUML**.
- Numbers (estimates, benchmarks, counts): **Vega-Lite**. A **table** when the reader compares
  exact values over three columns or more.
- Alternatives to decide between: **tabs** or a comparison table; when the reader must pick one, a
  **radio group** with your recommendation preselected `(x)` (see "Radio groups"). Parallel items
  (phases, options, risks): **cards** in a grid. One highlighted fact: a single **card**.
- **Admonitions** and alerts sparingly: one per section at most, for what the reader must not
  miss (warning, decision, assumption). Never wrap ordinary paragraphs.
- `[TOC]` after the title only when the document has more than about six headings.
- One H1, descriptive headings, short paragraphs, lists nested at most two levels, lines wrapped at 100 columns.
- Front matter: when the project has an OKF schema, copy the fields of its sibling documents; otherwise `title`, `description`, `status`, `date`.

## SVG pictures

A drawing that is not a flow, a sequence or a chart: write the `<svg>` in an `svg` fence, or as a
raw `<svg>` alone in its block (after a blank line, ending its last line). It is drawn inline in
the theme: write colours as `var(--surface)`, `var(--text)`, `var(--accent)`, never hex. An `<svg>`
inside a sentence is dropped. Variables, what is removed and when a file is better:
[references/svg.md](references/svg.md).

````markdown
```svg
<svg viewBox="0 0 160 60" width="320">
  <rect x="4" y="4" width="152" height="52" rx="8" fill="var(--surface)" stroke="var(--border)"/>
  <text x="80" y="36" text-anchor="middle" fill="var(--text)" font-size="14">Core</text>
</svg>
```
````

## Cards and tabs

````markdown
::::{grid} 1 1 3 3
:::{grid-item-card} Phase 1
Week 1
^^^
Parser and schema.
+++
Owner: core team
:::
:::{grid-item-card} Phase 2
Week 2
^^^
Renderer and tests.
:::
::::

:::{card} Decision
:header: Accepted 2026-10-28
:footer: Revisit after the pilot
We ship behind a flag.
:::

::::{tab-set}
:::{tab-item} Option A
Cheap, slow.
:::
:::{tab-item} Option B
Costly, fast.
:::
::::
````

## Radio groups

````markdown
Rollout:

- ( ) Pilot first
- (x) Everyone at once
````

Common mistakes:
- no `- ` before `( )` or `(x)`: the lines merge into one paragraph, no radio is rendered and
  no error appears;
- all choices on one line;
- `[ ]` or `[x]`: a task list, not a radio group;
- several `(x)` in the same group: forbidden, the preview shows every one of them checked;
  preselect one choice only.

## Review threads

The markers and the thread block share the thread ID (`t_` and 8 hex); each message is a `comment` element (`id` `c_` and 8 hex, `name`, UTC `date`); a reply is one more `comment` before `-->`. Markers go around words in a paragraph, a table cell, a list item or an admonition; a start marker never begins a line of text followed by text: put it right before a word that does not open its line, right after the sign of a heading, table row, task box or container title, alone on the line above a word that opens a line of text (under `:::{note}` and `> [!NOTE]` too, with the prefix of that line), alone after the mark of a list item or footnote with the text moved to the next line, or at the end of the line before when the word continues the paragraph above; after a thread block, never on the line of a `-->` that closes a thread, but on a line of its own before the block it opens (see the examples). A marker never goes inside a code span, a role, inline math, an image, a URL or an `<img>` tag: put it just outside the whole construct. For a passage of a code block, never mark the code: put the markers around the whole block and name the passage in a `<target>` element of the thread block. For a comment on parts of a picture, put the markers around the picture and name it and its frames in a `<target kind="image">` element. For one box, arrow or group of a Mermaid flowchart, sequence, class, state or ER diagram, or of a PlantUML sequence, class, state, component, use case or deployment diagram written in the document, put the markers around the whole diagram (for a `.mmd` file, the block that names it) and name the element in a `<target kind="diagram">` element. Rules: [references/examples.md](references/examples.md).

````markdown
The export ships <!-- COMMENT:t_1a2b3c4d:start -->in week 3<!-- COMMENT:t_1a2b3c4d:end --> after review.

<!-- COMMENT:t_1a2b3c4d:thread
<comment id="c_5e6f7a8b" name="Ada" date="2026-12-03T13:00:00.000Z">
Is week 3 realistic?
</comment>
<comment id="c_9c0d1e2f" name="Bob" date="2026-12-03T14:00:00.000Z">
Yes, the parser is done.
</comment>
<comment id="c_0a1b2c3d" name="Ada" date="2026-12-03T15:00:00.000Z">
Agreed, keep week 3.
</comment>
-->
````

More copy-ready examples (a plan with choices, alerts, admonitions, version notes, TOC, math,
list table, Mermaid, PlantUML, Vega-Lite, front matter, review comments, README HTML): [references/examples.md](references/examples.md).

## Limits

- Dropped: `<svg>` inside a sentence, forms, event handlers, and every other HTML element or attribute the preview does not support. Shown as text, never run: the nine tags `<title>`, `<textarea>`, `<style>`, `<xmp>`, `<iframe>`, `<noembed>`, `<noframes>`, `<script>` and `<plaintext>`.
- No remote resources: no `https://` images, chart data, fonts or PlantUML `!include` URLs. Download the file next to the document; `data:` URIs work.
- Diagrams: built-in PlantUML has no URL includes and no standard library (`!include <C4/...>`); Mermaid `sankey-beta` node names are ASCII only (no accents, even quoted); Mermaid labels take `<br>`, `<b>`, `<i>`, `<u>`, `<sub>`, `<sup>`, other HTML (`<span style>`, `<code>`) and `fa:` icons show as written; a colour you set in a chart or diagram stays fixed and does not follow the theme.
- Excalidraw: CJK text uses a system font; an image link to a `.excalidraw` file inside a sentence is not drawn. draw.io: no background (the picture is transparent); no math (the LaTeX stays as text), no remote images, no web fonts; links and tooltips in a drawing are not clickable; a stencil outside the bundled set is a plain rectangle; a file set to `adaptiveColors="none"` shows on a `#ffffff` panel in a dark preview. An image link to a `.drawio` file inside a sentence is not drawn.
- Not rendered: `[[toc]]` (use `[TOC]`), emoji shortcodes such as `:smile:`. An unknown directive shows as a warning box: write only the names above.
- Restricted Mode (untrusted workspace) renders everything above; included files and chart data stay inside the document's folder.

<!-- @implements_req SwRS-MDOKFSTUDIO-DELIV-002 -->
<!-- @implements_req SwRS-MDOKFSTUDIO-DELIV-003 -->
