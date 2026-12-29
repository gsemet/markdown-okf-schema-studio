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
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/blockEditActions.ts
- src/page/modules/editActionHelpers.ts
tested_in_files:
- test/page/modules/editActions.test.ts
- test/page/modules/sampleInsertion.test.ts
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

### Verification notes

- Method: test/page/modules/editActions.test.ts (T26: details inserts a collapsible sample after the selection, summary selected; details wraps the touched lines and keeps them as content; scenarios sample, selection)
- Method: test/page/modules/sampleInsertion.test.ts (the sample after the paragraph or the heading, and the places where it stays at the caret); test/page/modules/slashMenu.test.ts (a sample chosen with a query typed in the middle of a paragraph).
- Criteria: The blank line after the summary makes the content render as Markdown.
- Details: with nothing selected, a sample goes after the last line of the paragraph or heading that holds the caret; before its first character, on a blank line, and in a list item, a quote, a definition list, code, a math block, an HTML block or a table written as Markdown text, it goes at the caret (a table action goes after a table, SwRS-MDOKFSTUDIO-TABLE-015 S4). The paragraph is the one the renderer reads: a block tag line or a math environment such as `\begin{align}` ends it, a `$$` line written directly after its text does not.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-018](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-018.md): A writer inserts GitHub Flavored Markdown constructs
<!-- okf:links:end -->
