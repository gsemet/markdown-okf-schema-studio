---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-094
uuid: 06806869-6440-4413-9022-57104170bb28
title: "The Collapsible button wraps lines in a details element"
description: "When the writer presses Collapsible, Markdown OKF Studio SHALL wrap
  the touched lines, or a sample content, in a details element with a summary, select
  the summary text and leave a blank line after it."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-018
depends_on: []
scenarios:
- id: S1
  title: Sample
- id: S2
  title: Selection
- id: S3
  title: Caret inside a container
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/blockEditActions.ts
- src/page/modules/editActionHelpers.ts
- src/page/modules/sampleBlocks.ts
tested_in_files:
- test/page/modules/editActions.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/modules/slashMenu.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Collapsible button wraps lines in a details element

### Normative behavior

When the writer presses Collapsible, Markdown OKF Studio SHALL wrap the touched lines, or a sample content, in a details element with a summary, select the summary text and leave a blank line after it.

### Scenario S1 (nominal): Sample

- GIVEN the caret in a paragraph, in the middle or at the end
- WHEN Collapsible is pressed
- THEN a details block with the summary Summary and the content Content is inserted after the paragraph, which stays whole, set apart by blank lines, with Summary selected

### Scenario S2 (boundary): Selection

- GIVEN two selected lines
- WHEN Collapsible is pressed
- THEN the lines become the content of the details element and Summary is selected

### Scenario S3 (boundary): Caret inside a container

- GIVEN the caret in a list item, a quote, a code block or a table, nested or not
- WHEN Collapsible is pressed
- THEN the details block is inserted after the whole outermost block, which stays as it was, set apart by blank lines

### Verification notes

- Method: test/page/modules/editActions.test.ts (T26: details inserts a collapsible sample after the selection, summary selected; details wraps the touched lines and keeps them as content; scenarios sample, selection)
- Method: test/page/modules/sampleInsertion.test.ts (the sample after the block that holds the caret, nested blocks, the places before and after a block, directives and `<details>`); test/page/modules/slashMenu.test.ts (a sample chosen with a query typed in the middle of a paragraph or of a list item).
- Criteria: The blank line after the summary makes the content render as Markdown.
- Details: with nothing selected, a sample goes after the last line of the block that holds the caret, never inside it: a paragraph, a heading, a list, a quote or an alert (its unquoted continuation lines included), a fenced or indented code block or a code directive, a math block, an HTML block or comment, a definition list with all its terms, a table, a footnote definition, a comment line, a horizontal rule or the front matter; with nested blocks, after the outermost one. A block ends where the renderer ends it: `- a` then `* b` are two lists, a block tag line or a math environment such as `\begin{align}` ends a paragraph, a `$$` line written directly after its text does not.
- Details: a `(label)=` target line is one with the block that follows it: from that line, a blank line under it or that block, the sample goes after the block, so the label stays with it. Reference and footnote definitions between them are passed over. A target that ends a list item, a quote or a directive labels nothing outside it. A target line written directly under a list, a quote or an alert, a table or a footnote definition is no line of that block, so the sample goes between the two; indented into a list item or a footnote definition, or 4 columns as a line of text, it stays with the block.
- Details: only a line the renderer reads as a target is a label line: `(x y)=`, `(x, y)=`, `(été)=`, `()=`, a name over 100 characters or text after the `=` is ordinary text, a line of the block it follows.
- Details: a reference definition under a target is passed over whole, with its address or title on its following lines.
- Details: with footnote definitions written directly under a list, the sample goes after the last of them, not between the list and them, and before a list or a target line that follows them, so a label names what it named. One exception: with the footnote and a `(label)=` line both indented into a list item, the sample goes between them; the label names nothing before the insertion and the text after the sample once it is there.
- Details: a sample written with a fence as long as the fence of a directive around it (same character: colons, backticks or tildes) lengthens that fence, and those around it, one more than what they hold, in the same edit, so the sample stays inside the directive; this holds for every action that inserts a sample.
- Details: before the first character of the whole block the sample goes above it; on a blank line between two lines of one block it goes after the block, on any other blank line at the caret.
- Details: a directive whose body is Markdown is written in, so the sample goes after the outermost block within that body; from its opening, option or closing lines, or when its body is data such as `{list-table}`, after the whole directive. A directive inside a list or a quote is part of it. From the summary or a tag line of `<details>` the sample goes after `</details>`, from its content it stays inside.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-018](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-018.md): A writer inserts GitHub Flavored Markdown constructs
<!-- okf:links:end -->
