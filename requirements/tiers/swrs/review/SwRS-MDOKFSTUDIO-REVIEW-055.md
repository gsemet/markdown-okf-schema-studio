---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-055
uuid: bf743220-c326-46ea-9cb0-aed35a1fd05d
title: A start marker written in an old form moves to its place on save
description: When a Markdown document is saved while review comments are on,
  Markdown OKF Studio SHALL move each thread start marker written in an old form
  to the place a new comment on the same word would write it, and make a title
  passage that ends in the body a whole-container passage, changing nothing else.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-005
scenarios:
- id: S1
  title: A start marker in an old form moves to its place
- id: S2
  title: Only a marker out of its place moves
- id: S3
  title: The repair follows the settings and the trust of comment writes
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileRepair.ts
- src/host-vscode/activation.ts
- src/session/hostEvents.ts
tested_in_files:
- test/core/comments/inFileReadCost.test.ts
- test/core/comments/inFileRepair.test.ts
- test/integration/commentWrite.test.ts
- test/session/commentRepairOnSave.test.ts
default_owner_email: gaetan@xeberon.net
---

## A start marker written in an old form moves to its place on save

### Normative behavior

When a Markdown document is saved while review comments are on, Markdown OKF Studio SHALL move each
thread start marker written in an old form to the place a new comment on the same word would write it
(SwRS-MDOKFSTUDIO-REVIEW-046, S1), and make a title passage that ends in the body a whole-container passage,
changing nothing else. A document opened is read right at once (SwRS-MDOKFSTUDIO-REVIEW-045, S8) and is not written by opening.

### Scenario S1 (nominal): A start marker in an old form moves to its place

The old planner wrote a start marker at the end of the text line before the word, glued before the word of a line that opens with a
sign, or alone before a titled container whose title the passage starts in. The repair handles each form:

| Old form | Where it moves |
| --- | --- |
| The marker ends a text line and the word the passage starts on opens a later block: a paragraph, a list item, a footnote, a body line of a container, a quote or an alert paragraph, a table row | To the place a new comment on that word writes: alone on the line above the word with the prefix of that line (R2), or alone after the mark of an item or a footnote with the text moved to the next line (R3) |
| The marker ends a text line and an ATX heading follows with nothing shown in between | Right after the `#` marks and the space (R1) |
| The marker is glued before the first word of a task item or of the first cell of a row without its outer pipe | After the box, behind two spaces; after the pipe, the rows of the table taking their outer pipes (R1) |
| The marker is before a titled container and the thread's end marker is in its body (the passage starts in the title) | The thread becomes a whole-container passage: the start alone on a line before the container, the end alone on a line after it (R4, Q11) |

- GIVEN a source with such a start marker, for example `...scanner output.<!-- COMMENT:t_x:start -->`, a blank line, then `## Title<!-- COMMENT:t_x:end -->`
- WHEN the document is saved, with Ctrl+S, Save All, auto-save or the Studio save command, with or without an open preview
- THEN the saved file holds the same marker text, unchanged, in the place of its row (here right after the `#` marks and the space of the heading: `## <!-- COMMENT:t_x:start -->Title<!-- COMMENT:t_x:end -->`), and the line that held it is what it was before the thread
- AND the thread keeps its id, its block and its comments, so it stays attached, its highlight covering the selected word alone (the whole container for a title passage)
- AND the passage, the highlight and the grips were right before the save, and the page the Studio shows is the same after it
- AND the edit is applied before the file is written, so the editor is not left dirty, and it is one entry of the undo history

### Scenario S2 (boundary): Only a marker out of its place moves

- GIVEN a document whose start markers are where a new comment on the same word writes them, or are on a whole-block passage, or are followed by shown text on their line, or a document with no `COMMENT:` text
- WHEN the document is saved
- THEN no edit is made and the file is written as typed
- AND where a marker moves, the spaces, tabs or backslash after it stay, the end marker, the other markers, the thread blocks, the blank lines and the line endings (CRLF included) do not change, and no other thread is touched
- AND the repair reads the source only (no render) and returns at once when the source holds no start marker
- AND it is not run when a document is opened

### Scenario S3 (refusal): The repair follows the settings and the trust of comment writes

- GIVEN a document with a misplaced start marker and `preview.showComments` off
- WHEN the document is saved
- THEN nothing is written by the repair, the save goes on unchanged, the marker stays and no message is shown
- AND with the workspace untrusted (Restricted Mode) and `preview.showComments` on, the repair runs, as thread writes do (SwRS-MDOKFSTUDIO-TRUST-016)

### Verification notes

- Method: test/core/comments/inFileRepair.test.ts (sources written as the old planner wrote them, repaired and compared with the fixed planner's output, the cases that get no edit), test/session/commentRepairOnSave.test.ts (a save through the memory host, the setting off, the workspace untrusted) and test/integration/commentWrite.test.ts (a save in a real VS Code window: the file on disk, the editor not dirty, one undo).
- Method: test/core/comments/inFileReadCost.test.ts (S2, for three places of markers already in place: a start marker before its word in the middle of a line, a start marker alone on the line above a paragraph line, and the markers of a whole-block passage; with these the repair scans the document and lists its comments as many times for 40 threads as for 2. It does not hold for every marker in place: at the start of a heading, after a footnote mark or after a task box, the repair still makes a full check for each thread).
- Criteria: A start marker in an old form is moved to the place of its row and nothing else in the file changes; a document with none gets no edit.
- Detail: Only blank lines, the opening lines and option lines of containers, and the marks of a line may lie between the marker and the word.
- Detail: Review comments are on while the setting preview.showComments is on.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-045: the written form of the markers and the thread block; S8, where a passage starts (read right before any rewrite).
- SwRS-MDOKFSTUDIO-REVIEW-046: where a new thread's markers go (the places the repair writes).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
<!-- okf:links:end -->
