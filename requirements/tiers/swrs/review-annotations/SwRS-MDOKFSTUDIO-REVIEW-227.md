---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-227
uuid: e456b15e-6de8-4876-83df-eae12bcc4475
title: A thread of the document is posted anchored or orphaned with its reason
description: When a shown document holds thread blocks, the extension SHALL post
  each thread as anchored, to be highlighted between its two markers, or as
  orphaned with one reason, to be listed in the Orphaned comments box, and SHALL
  keep it in the document in both cases.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-001
- StRS-MDOKFSTUDIO-REVIEW-008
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
- test/integration/realInput/tableCommentUndo.ts
- test/page/modules/commentDocumentThreads.test.ts
- test/session/documentComments.requirements.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
---

## A thread of the document is posted anchored or orphaned with its reason

### Normative behavior

When a shown document holds thread blocks, the extension SHALL post each thread as anchored, to be highlighted between its two markers, or as orphaned with one reason, to be listed in the Orphaned comments box, and SHALL keep it in the document in both cases.

### Scenario S1 (nominal): An anchored thread is highlighted between its markers

- GIVEN the same sentence written twice and one thread whose markers surround the second one
- WHEN the page shows the threads
- THEN only the second sentence is highlighted
- AND no quote search is used for a thread of the document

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

- GIVEN a thread whose markers surround only a code block, a diagram or a math block
- WHEN the page shows the threads
- THEN that block shows the comment badge, and the thread is not orphaned

### Scenario S4 (nominal): An orphan entry shows its reason

- GIVEN an orphaned thread of the document
- WHEN the Orphaned comments box is shown
- THEN its entry shows the reason in place of the quote and opens the same popover with the same actions

### Scenario S5 (nominal): Document threads and comments file threads together

| Document and comments file | Posted threads |
| --- | --- |
| A thread block in the document and a thread of another ID in the file | Both, each with its source |
| The same ID in both | Only the thread of the document |

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-012: when the threads are posted.
- SwRS-MDOKFSTUDIO-REVIEW-028: the entry of the Orphaned comments box.

### Verification notes

- Method: test/core/comments/inFileThreads.test.ts, test/session/documentComments.requirements.test.ts, test/page/modules/commentDocumentThreads.test.ts and test/integration/realInput/tableCommentUndo.ts (a deleted row takes the markers, the thread is orphaned with its reason, undo brings it back).
- Criteria: Each document gives the state and reason of its row, and the highlight covers the marked passage only.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-001](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-001.md): A reviewer reads review threads on the text, and unplaceable ones are kept
  - [StRS-MDOKFSTUDIO-REVIEW-008](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-008.md): Review threads follow edits and renames of the document
<!-- okf:links:end -->
