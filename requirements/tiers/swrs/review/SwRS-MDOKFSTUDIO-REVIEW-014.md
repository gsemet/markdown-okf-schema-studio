---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-014
uuid: ebd65f08-7c4e-42d2-8060-bb62d2be711d
title: A new comment carries the selected passage as the page reads it
description: When a reader saves a comment on a selection, the page SHALL send,
  for each end of the selection, the source lines of the rendered element that
  holds it, that element's rendered text and the offset of the end in it, and
  the lines of the blocks where it cannot read an end this way.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
depends_on: []
scenarios:
- id: S1
  title: Selection across blocks
- id: S2
  title: Selection inside one block
- id: S3
  title: Triple click
- id: S4
  title: Long selection, table and unreadable ends
- id: S5
  title: The document changes while the box is open
- id: S6
  title: A passage inside one code block
- id: S7
  title: Frames on a picture
- id: S8
  title: A page that holds a MyST comment line
- id: S9
  title: An element of a flowchart
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/codeSelection.ts
- src/page/modules/commentCompose.ts
- src/page/modules/selectionBetween.ts
tested_in_files:
- test/core/mapping/rawCopyTreeCost.test.ts
- test/core/mapping/rawCopyTreeEquality.test.ts
- test/page/commentInContainerInChromium.test.ts
- test/page/diagramPickInChromium.test.ts
- test/page/imageFramesInChromium.test.ts
- test/page/modules/commentCompose.test.ts
- test/page/percentCommentLineInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## A new comment carries the selected passage as the page reads it

### Normative behavior

When a reader saves a comment on a selection, the page SHALL send, for each end of the selection,
the source lines of the rendered element that holds it, that element's rendered text and the offset
of the end in it, and the lines of the blocks where it cannot read an end this way.

### Scenario S1 (nominal): Selection across blocks

- GIVEN a selection from a paragraph on lines 3 to 4 to a paragraph on lines 8 to 10
- WHEN the comment is saved
- THEN the page sends a range whose start names lines 3 to 4, the rendered text of that paragraph and the offset in it, and whose end names lines 8 to 10, its text and its offset

### Scenario S2 (nominal): Selection inside one block

- GIVEN a selection of a word in the middle of a paragraph on line 3
- WHEN the comment is saved
- THEN both ends name line 3 and the same rendered text, with the offsets of the two ends of the word

### Scenario S3 (boundary): Triple click

- GIVEN a triple click whose selection ends at offset 0 of the next block
- WHEN the comment is saved
- THEN the end is in the block that was clicked, at the end of its text

### Scenario S4 (boundary): Long selection, table and unreadable ends

| Input | Outcome |
| --- | --- |
| A selection of more than 500 characters | The box shows the quote with its whitespace collapsed and cut at 500 characters; the ends are sent as for any selection |
| An end in an element whose rendered text is longer than 200 000 characters | That end is sent with an empty text and the offset 0 |
| A selection inside one table | The ends are sent as for any selection: the lines of the table, its rendered text and each offset in it |
| An end whose rendered text cannot be read | The lines of the first and the last selected block are sent as a selection of whole blocks |

### Scenario S5 (boundary): The document changes while the box is open

- GIVEN a comment box opened on a selection, and the page then showing a newer render of the document
- WHEN the comment is saved
- THEN the create message carries the revision of the render the selection was read from, not of the render shown at Save
- AND the host answers it as a selection of an older render (SwRS-MDOKFSTUDIO-REVIEW-015)

### Scenario S6 (nominal): A passage inside one code block

- GIVEN a selection with both ends in the content of one code block, across token spans and lines
- WHEN the comment is saved
- THEN the page sends the lines of the block and a target: the rank of the code block among those of its block of the page, the line and column of the first and last selected characters, in code points, and the selected text without the line breaks at its ends
- AND a triple click on the last line stays in the block

### Scenario S7 (nominal): Frames on a picture

- GIVEN frames drawn on a picture
- WHEN the comment is saved
- THEN the page sends the lines of the element that holds the picture and a target: the rank of the picture among those of that element, the address the page shows or that it is an inline SVG picture, its native width and height and the frames in native pixels

### Scenario S8 (boundary): A page that holds a MyST comment line

- GIVEN a page that holds a `% text` line: between two blocks, as its last line, or at the end of a list item or a definition
- WHEN a comment is saved on a selection
- THEN the two ends are sent as on the same page without that line, but for the source line numbers

### Scenario S9 (nominal): An element of a flowchart

- GIVEN a picked element of a flowchart
- WHEN its comment is saved
- THEN the page sends the lines of the block that holds the diagram and a target of kind diagram: the rank of the diagram among those of that block of the page, the element (box, arrow or subgraph), its id or its two ends, its positions and its source text

### Verification notes

- Method: test/page/modules/commentCompose.test.ts, unit tests `T43: a selection across blocks names the block and the offset of each end` (Selection across blocks), `T43: a selection inside one block shows the Comment button near the range and posts its two ends` (Selection inside one block), `T43: a triple-click selection that ends at offset 0 of the next block stays in its own block` and `a selection that ends at offset 0 of a block finds the block before it among nested blocks, without a search of the document` (Triple click), `T43: the box shows the quote whitespace-collapsed and capped at 500` (the long quote row) and `a selection inside one table posts its two ends like any block, and a block without source lines its line range` (table and unreadable rows), and `the create names the render the box opened on, whatever the page shows at Save` (The document changes while the box is open).
- Method: test/page/modules/commentCompose.test.ts (`a selection over lines and token spans of a code block posts its exact passage and rank`, `a code passage is named by the lines of its block and by the rank of the block in its block of the page` and `a triple click on the last line of a code block, and a selection ending on its pre, stay in the block`).
- Method: test/page/imageFramesInChromium.test.ts (Frames on a picture).
- Method: test/page/percentCommentLineInChromium.test.ts (A page that holds a MyST comment line: the box opens on real selections with the line between two paragraphs, as the last line of the page, in a tight list item and in a definition, and Save posts the selected passage) and test/page/modules/commentCompose.test.ts (`a selection in a paragraph is read although a % comment line stands between two other blocks` and `a selection in a paragraph opens the box on a page that ends in a % comment line`).
- Untested: the 200 000 characters row.
- Method: test/page/diagramPickInChromium.test.ts (An element of a flowchart).
- Criteria: The posted selection holds the data-line and data-end-line of each end's element, its rendered text and the offset in that text; the box quote is at most 500 characters.
- Detail: A selection inside one table is read this way too.
- Detail: A selection inside one code block sends the lines of that block and the exact passage.
- Detail: A comment on frames of a picture sends the lines of the picture's element, the picture and the frames.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-013: the comment box that sends the selection.
- SwRS-MDOKFSTUDIO-REVIEW-015: the accepted shape of the create message.
- SwRS-MDOKFSTUDIO-REVIEW-046: where the host writes the markers for this selection.
- SwRS-MDOKFSTUDIO-REVIEW-067: the native pixels of the frames.
- SwRS-MDOKFSTUDIO-REVIEW-091: picking an element of a flowchart.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
