---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-047
uuid: e456b15e-6de8-4876-83df-eae12bcc4475
title: A document thread is posted anchored or orphaned with its reason
description: When a shown document holds thread blocks, Markdown OKF Studio
  SHALL post each thread as anchored, to be highlighted between its two markers,
  or as orphaned with one reason, to be listed in the Orphaned comments box, and
  keep it in the document in both cases.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-001
- StRS-MDOKFSTUDIO-REVIEW-003
scenarios:
- id: S1
  title: An anchored thread is highlighted between its markers
- id: S2
  title: Orphan reasons
- id: S3
  title: A range with no text to highlight
- id: S4
  title: An orphan entry shows its reason
- id: S5
  title: Document threads and comments file threads together
- id: S6
  title: A thread on a picture
- id: S7
  title: A thread on a whole code block
- id: S8
  title: A thread on an element of a diagram
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileThreads.ts
- src/page/modules/commentPlacements.ts
- src/page/modules/commentPlan.ts
- src/session/features/documentComments.ts
tested_in_files:
- test/core/comments/inFileThreads.test.ts
- test/core/export/htmlExport.test.ts
- test/core/render/commentMarkers.test.ts
- test/integration/realInput/tableCommentUndo.ts
- test/page/commentHighlightBlocksInChromium.test.ts
- test/page/modules/commentDocumentThreads.test.ts
- test/page/widthVerdictsInChromium.test.ts
- test/session/commentWorkerHosts.test.ts
- test/session/diagramComments.test.ts
- test/session/diagramFileComments.test.ts
- test/session/documentComments.requirements.test.ts
- test/session/imageComments.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
---

## A document thread is posted anchored or orphaned with its reason

### Normative behavior

When a shown document holds thread blocks, Markdown OKF Studio SHALL post each thread as anchored,
to be highlighted between its two markers, or as orphaned with one reason, to be listed in the
Orphaned comments box, and keep it in the document in both cases.

### Scenario S1 (nominal): An anchored thread is highlighted between its markers

- GIVEN the same sentence written twice and one thread whose markers surround the second one
- WHEN the page shows the threads
- THEN only the second sentence is highlighted
- AND no quote search is used for a thread of the document

The block that holds the words does not matter. In each block below, the page highlights exactly the words between the two markers, shows no badge and no Orphaned comments entry for the thread, and pressing the highlight opens the thread popover:

| Block holding the markers | Example | Highlighted | Pressing it |
| --- | --- | --- | --- |
| Paragraph | `Intro <start>some words<end> end.` | `some words` | Opens the thread |
| Heading | `### Daemon <start>per user<end> design` | `per user` | Opens the thread |
| Heading that starts with a number | `### D01. <start>One daemon per user<end>` | `One daemon per user` | Opens the thread |
| Paragraph that opens with bold text | `**Rejected.** A <start>self-contained CLI<end> per call` | `self-contained CLI` | Opens the thread |
| List item, with or without a bold lead | `- Second <start>item words<end> here` | `item words` | Opens the thread |
| Table cell, with or without a bold lead | `\| Back <start>end<end> done \| 120 ms \|` | `end` | Opens the thread |
| Quote, with or without a bold lead | `> Quoted <start>some words<end> here` | `some words` | Opens the thread |
| Definition term, note line, link text, heading link | A link whose text holds `<start>docs page<end>` | `docs page` | Opens the thread |

The highlight is drawn in the colour of the preview theme (Dark, White or Cream), which differs from the page background; with the Comments button off, no highlight is drawn (SwRS-MDOKFSTUDIO-REVIEW-027). The rendered block, and a heading's ID, are the same with and without the markers (SwRS-MDOKFSTUDIO-REVIEW-046 S4).

### Scenario S2 (boundary): Orphan reasons

| Document | Reason posted |
| --- | --- |
| No start marker | "the start marker is missing" |
| No end marker | "the end marker is missing" |
| Neither marker | "both markers are missing" |
| A start or end marker written twice | "a marker appears more than once" |
| The end marker before the start marker | "the end marker comes before the start marker" |
| Two thread blocks with one ID | "another thread block uses this ID", for each of them |
| A block that cannot be read | "the thread block is not valid", with the messages that can be read |

Markers whose thread block is missing are ignored and stay hidden. An orphaned thread is never attached elsewhere and never removed by the Studio on its own.

### Scenario S3 (boundary): A range with no text to highlight

- GIVEN a thread whose markers surround only a diagram or a math block
- WHEN the page shows the threads
- THEN that block shows the comment badge, and the thread is not orphaned

A code block is not in this scenario: a thread on a whole code block highlights the block (S7). A `literalinclude` alone between the markers is not a code block here either: on the builtin render it is text, so its text is highlighted as for any other text (S1); the Sphinx engine, which renders it as a code block, is not covered.

### Scenario S4 (nominal): An orphan entry shows its reason

- GIVEN an orphaned thread of the document
- WHEN the Orphaned comments box is shown
- THEN its entry shows the reason in place of the quote and opens the same popover with the same actions

### Scenario S5 (nominal): Document threads and comments file threads together

| Document and comments file | Posted threads |
| --- | --- |
| A thread block in the document and a thread of another ID in the file | Both, each with its source |
| The same ID in both | Only the thread of the document |

### Scenario S6 (nominal): A thread on a picture

- GIVEN a thread of the document with a picture target
- WHEN the threads are posted
- THEN it is anchored and posted with its target, and with `targetNotFound` when the picture is not found between its markers (SwRS-MDOKFSTUDIO-REVIEW-068)
- AND a picture that is not found never makes the thread orphaned

### Scenario S7 (nominal): A thread on a whole code block

- GIVEN a thread with no target whose markers surround a code block (fenced, indented, or a code directive), alone, in a note, under a caption or with other content
- WHEN the page shows the threads
- THEN the code block itself is highlighted, as a picture is: an outline, dotted when the thread is resolved, and pressing the block opens the thread popover
- AND the thread is not orphaned, the code reads as before, and the block has the same position and size as without the thread
- AND when the markers surround nothing else to highlight, the badge of the thread stands below the block
- AND of two threads around one block, the one whose start marker comes first highlights it, and the other shows its badge beside it
- AND with the Comments button off the block shows no outline and stays a tab stop of its own (SwRS-MDOKFSTUDIO-REVIEW-027), and the exported page holds the code without the frame (SwRS-MDOKFSTUDIO-PREVIEW-068)

### Scenario S8 (nominal): A thread on an element of a diagram

- GIVEN a thread of the document with a diagram target
- WHEN the threads are posted
- THEN it is anchored and posted with the rank of the diagram, the kind of the element and the name it is drawn with, or with `targetNotFound` when the element is not found (SwRS-MDOKFSTUDIO-REVIEW-088)
- AND an element that is not found never makes the thread orphaned
- AND for a diagram kept in a file the element is that of the text of the file (SwRS-MDOKFSTUDIO-REVIEW-088 S8): a file that cannot be read gives `targetNotFound`, and the threads are posted again when the file changes

### Verification notes

- Method: test/session/imageComments.test.ts (A thread on a picture).
- Method: test/session/diagramComments.test.ts and test/session/diagramFileComments.test.ts (S8).
- Method: test/core/comments/inFileThreads.test.ts, test/session/documentComments.requirements.test.ts, test/page/modules/commentDocumentThreads.test.ts and test/integration/realInput/tableCommentUndo.ts (a deleted row takes the markers, the thread is orphaned with its reason, undo brings it back).
- Method (S1, block types): test/page/commentHighlightBlocksInChromium.test.ts renders each block of the table with its thread block in Chromium, reads the highlighted words, the badges and orphan entries, presses each highlight and reads the popover, and reads the screen colour of the highlight on each theme; its test of the two sources an owner reported (a heading `### D01. <start>…<end>` and `**Rejected.** A <start>…<end> per call`) also reads them with CRLF line ends. test/core/render/commentMarkers.test.ts checks that those two sources render, without the hidden marker elements, as the same text without markers, heading ID included.
- Method (S7): test/page/commentHighlightBlocksInChromium.test.ts renders a whole code block alone, resolved, in a note, under a caption, and with a second thread, and reads the outline, the badge, the orphan entries, the popover and the box of the block with and without the thread; test/page/modules/commentDocumentThreads.test.ts covers the same on the DOM the renderer writes (the `data-line` is on the `code` inside the `pre`), the removal, the owner of a block, and the click that ends a selection; test/core/export/htmlExport.test.ts, test/page/widthVerdictsInChromium.test.ts and the CFM example 20 (test/site/cfmSpec.browser.test.ts) cover the export, the width verdicts and the stated result.
- Criteria: Each document gives the state and reason of its row, and the highlight covers the marked passage only.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-008: when the threads are posted.
- SwRS-MDOKFSTUDIO-REVIEW-011: the entry of the Orphaned comments box.
- SwRS-MDOKFSTUDIO-REVIEW-059: the highlight of a passage of a code block (a whole code block is S7 here).
- SwRS-MDOKFSTUDIO-REVIEW-060: a passage that is not found.
- SwRS-MDOKFSTUDIO-REVIEW-071: a picture that is not found.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-001](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-001.md): A reviewer reads review threads on their text and keeps orphaned ones
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-003.md): Review threads follow edits and renames of the document
<!-- okf:links:end -->
