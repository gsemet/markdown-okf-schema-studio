---
type: SwRS
id: SwRS-MDOKFSTUDIO-PALETTE-114
uuid: a8359f9d-b1df-46d8-87e8-693b1f0fdd53
title: "Thread surrounds the block with thread markers and writes a thread block below
  it"
description: "While preview.showComments is on, when the writer presses Thread in
  a block editor, the extension SHALL surround the text of the editor with the start
  marker and the end marker of a new thread ID and write below it the thread block
  of that ID with one message by the author at the present time, with the caret on
  the empty text of that message, after any thread block that already follows the
  text; in an editor that does not hold a whole block of the document (a nested block,
  a part of a directive, a labelled block) it SHALL instead open the comment box for
  the whole top-level block."
project: markdown-okf-schema-studio
scope: palette-slash
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-015
depends_on: []
scenarios:
- id: S1
  title: Surrounding a block
- id: S3
  title: Author name with control characters
- id: S4
  title: Thread blocks that already follow the block
- id: S5
  title: Tables, HTML blocks and indented code
- id: S6
  title: Editor of a nested block
- id: S7
  title: Editor that does not hold a whole block of the document
- id: S8
  title: Nothing to surround
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockSourceEditor.ts
- src/page/modules/commentCompose.ts
- src/page/modules/editPalette.ts
- src/page/modules/inlineEditActions.ts
tested_in_files:
- test/page/commentThreadActionInChromium.test.ts
- test/page/modules/editActions.test.ts
- test/page/modules/threadWholeBlock.test.ts
default_owner_email: gaetan@xeberon.net
---

## Thread surrounds the block with thread markers and writes a thread block below it

### Normative behavior

While preview.showComments is on, when the writer presses Thread in a block editor, the extension SHALL surround the text of the editor with the start marker and the end marker of a new thread ID and write below it the thread block of that ID with one message by the author at the present time, with the caret on the empty text of that message, after any thread block that already follows the text; in an editor that does not hold a whole block of the document (a nested block, a part of a directive, a labelled block) it SHALL instead open the comment box for the whole top-level block.

### Scenario S1 (nominal): Surrounding a block

- GIVEN the author Ada Lovelace and a block editor holding A paragraph.
- WHEN Thread is pressed
- THEN the text becomes a start marker line, the paragraph, an end marker line, a blank line and a thread block with one comment by Ada Lovelace dated now and an empty text, with the caret on that text

### Scenario S3 (boundary): Author name with control characters

| Input | Outcome |
| --- | --- |
| Author name with control characters | The control characters become blanks and runs of blanks collapse |
| Author name that is empty after this cleaning | The author is Anonymous |

### Scenario S4 (boundary): Thread blocks that already follow the block

- GIVEN a block editor holding a paragraph followed by a thread block
- WHEN Thread is pressed
- THEN the new markers surround the text before that block, and the new thread block is written after it

### Scenario S5 (boundary): Tables, HTML blocks and indented code

- GIVEN a text that starts with a table, an HTML block or indented code, or ends with a table or an HTML block
- WHEN Thread is pressed
- THEN a blank line stands between each marker and the text, so that the block renders as before

### Scenario S6 (boundary): Editor of a nested block

| Input | Outcome |
| --- | --- |
| Thread in the unchanged editor of a list item | The editor closes and the comment box takes the first message for the whole list |
| Thread in the changed editor of a list item | The editor stays and reads "Save this edit first, then use Thread again." |

### Scenario S7 (boundary): Editor that does not hold a whole block of the document

| Editor | Outcome |
| --- | --- |
| A block under a label line, which the editor does not hold | As S6, and the markers then surround the label line too |
| A block that a directive renders outside its own element (a directive table, a topic body) or a footnote definition | As S6 |
| Any other top-level block | The thread is written in the text of the editor, and the rendered page does not change |

### Scenario S8 (refusal): Nothing to surround

| Input | Outcome |
| --- | --- |
| An empty or blank text | Thread is not offered and writes nothing |
| A text that leaves a fence, a math block, an HTML comment or a `pre`, `script`, `style` or `textarea` block open | Thread is not offered and writes nothing |
| preview.showComments off | Thread is not offered and writes nothing (SwRS-MDOKFSTUDIO-REVIEW-230) |

### Verification notes

- Method: test/page/modules/editActions.test.ts, unit tests `thread surrounds the block with markers and writes an empty thread block below it` (Surrounding a block, Author name), `thread is not offered when the text box holds no block to surround` (Nothing to surround), `thread keeps the thread blocks that already follow the block before the new one`, `thread leaves blank lines between its markers and a table, an HTML block or indented code`.
- Method: test/page/commentThreadActionInChromium.test.ts (Editor of a nested block, the labelled heading), in the `visual` CI job.
- Method: test/page/modules/threadWholeBlock.test.ts, unit test `thread writes into the text only where the editor holds a whole block of the document`.
- Criteria: Both markers and the thread block carry the same new ID; the text between the markers is the editor text unchanged; control characters of the author become blanks and blanks collapse, an empty result is Anonymous.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-015](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-015.md): A writer keeps a discussion in the Markdown source and answers it from the preview
<!-- okf:links:end -->
