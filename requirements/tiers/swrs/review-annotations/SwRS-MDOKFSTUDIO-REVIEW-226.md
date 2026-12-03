---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-226
uuid: 0026502d-f1e3-4421-b5cb-fb4075885677
title: A new thread is written around its passage without changing the rendered
  page
description: When the extension writes a new thread, it SHALL place its two
  markers around the passage and its thread block below the top-level block so
  that the rendered page differs only by the hidden marker elements, widening an
  end to its whole top-level block where no inline marker fits, and refuse when
  no placement keeps the page.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
- StRS-MDOKFSTUDIO-REVIEW-015
scenarios:
- id: S1
  title: Inline markers around a passage
- id: S2
  title: An end that takes no inline marker widens to its block
- id: S3
  title: Several blocks and the place of the thread block
- id: S4
  title: The rendered page does not change
- id: S5
  title: No placement
- id: S6
  title: What the page tells about a selection
- id: S7
  title: Markers and thread blocks render hidden
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFilePlacement.ts
- src/core/comments/inFileThreads.ts
- src/core/preview/styles/contentLayoutStyles.ts
- src/core/render/commentMarkers.ts
- src/page/modules/firstBlockMark.ts
tested_in_files:
- test/core/comments/inFilePlacement.test.ts
- test/core/render/commentMarkers.test.ts
- test/page/firstBlockInChromium.test.ts
- test/page/modules/commentCompose.test.ts
- test/page/modules/firstBlockMark.test.ts
default_owner_email: gaetan@xeberon.net
---

## A new thread is written around its passage without changing the rendered page

### Normative behavior

When the extension writes a new thread, it SHALL place its two markers around the passage and its thread block below the top-level block so that the rendered page differs only by the hidden marker elements, widening an end to its whole top-level block where no inline marker fits, and refuse when no placement keeps the page.

### Scenario S1 (nominal): Inline markers around a passage

| Selected passage | Outcome |
| --- | --- |
| Words in the middle of a paragraph | The start marker is before the first selected character, the end marker after the last one |
| The start of a paragraph | The paragraph still renders as a paragraph and both markers are written |
| A passage that starts at the start of a later line of a paragraph | The start marker is at the end of the line before it |
| A passage that crosses an emphasis or strong boundary, or sits in link text, a heading, a list item, a quote or an admonition | The markers surround it and the page is unchanged |

### Scenario S2 (boundary): An end that takes no inline marker widens to its block

| Selected passage | Outcome |
| --- | --- |
| A cell of a table | Block markers surround the whole table |
| Lines of a fenced code block or a math block | Block markers surround the whole block |
| A passage whose source offset is not found, or would fall in a code span, a link destination, a role, an HTML tag or math | That end widens to its whole top-level block |
| Any end | No marker is written in the front matter, nor before the content of a line that starts a block |

### Scenario S3 (nominal): Several blocks and the place of the thread block

- GIVEN a passage that starts in one block and ends in a later list item, with a thread block already after that list
- WHEN the new thread is written
- THEN its thread block follows the whole list and the thread block already there
- AND where the end marker of an earlier thread stands alone after the block, the thread block follows it and that thread's block, outside its passage
- AND one blank line is before and after it, and no list changes its tightness

### Scenario S4 (nominal): The rendered page does not change

- GIVEN any placement the planner returns
- WHEN the document with the markers and the thread block is rendered
- THEN its HTML without the hidden marker elements equals the HTML of the document before, heading IDs included
- AND where a hidden marker is the first element of the page, the block after it keeps the 40 px gap of a first element (SwRS-MDOKFSTUDIO-LAYOUT-007), on load and after a content patch, and a block with another before it takes no such gap
- AND rendered as CommonMark with HTML on, the visible text is the same and no `COMMENT:` text shows
- AND the ids of tab sets and radio groups, which hold their source line, do not count: such a block below the passage refuses no comment

### Scenario S5 (refusal): No placement

| Input | Outcome |
| --- | --- |
| Lines that hold no block | "The comment cannot be placed here." and no edit |
| Every placement would change the rendered page or leave the thread unreadable (an unclosed fence) | "The comment cannot be placed here." and no edit |
| A block selection whose lines run into the blank lines after the block | The blank lines are ignored and the block is surrounded |

### Scenario S6 (nominal): What the page tells about a selection

| Selection | The create message holds |
| --- | --- |
| Text in paragraphs, headings or list items | For each end, the source lines of its element, the element's rendered text and the offset in it |
| Both ends in one table | The source lines of the whole table, as a block selection |
| An end the page cannot read this way | The source lines of the selected blocks, as a block selection |

### Scenario S7 (nominal): Markers and thread blocks render hidden

| Source | Rendered page |
| --- | --- |
| An inline marker | An empty hidden element that names the thread and the side, never a comment chip |
| A block marker | An empty hidden block element, never a chip, whatever preview.showComments says |
| A thread block | Nothing; neither it nor a marker is offered as a block in edit mode |

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-225: the written form of the markers and the thread block.
- SwRS-MDOKFSTUDIO-REVIEW-054: the create message the host handles.
- SwRS-MDOKFSTUDIO-REVIEW-049: the passage the page sends.

### Verification notes

- Method: test/core/comments/inFilePlacement.test.ts, test/core/render/commentMarkers.test.ts and test/page/modules/commentCompose.test.ts.
- Criteria: Each placement matches its row, and the rendered HTML without marker elements is equal before and after.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
  - [StRS-MDOKFSTUDIO-REVIEW-015](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-015.md): A writer keeps a discussion in the Markdown source and answers it from the preview
<!-- okf:links:end -->
