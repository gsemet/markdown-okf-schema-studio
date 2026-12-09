---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-235
uuid: bf743220-c326-46ea-9cb0-aed35a1fd05d
title: 'A start marker written before a heading is moved after its # marks when the
  document is saved'
description: When a Markdown document is saved with preview.showComments on, the
  extension SHALL move each review thread start marker that ends a text line
  just before an ATX heading, with only blank lines and container opening lines
  between, whose end marker is inside that heading, to the first character of
  the heading text, changing nothing else in the document.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-015
scenarios:
- id: S1
  title: A misplaced start marker moves after the heading marks
- id: S2
  title: Only a misplaced marker moves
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
- test/core/comments/inFileRepair.test.ts
- test/integration/commentWrite.test.ts
- test/session/commentRepairOnSave.test.ts
default_owner_email: gaetan@xeberon.net
---

## A start marker written before a heading is moved after its # marks when the document is saved

### Normative behavior

When a Markdown document is saved with preview.showComments on, the extension SHALL move each review thread start marker that ends a text line just before an ATX heading, with only blank lines and container opening lines between, whose end marker is inside that heading, to the first character of the heading text, changing nothing else in the document.

### Scenario S1 (nominal): A misplaced start marker moves after the heading marks

A start marker is misplaced when all of these hold (the old planner wrote it so for a comment on a heading):

| Condition | Detail |
| --- | --- |
| It ends a text line | After it on its line there are only spaces, tabs, at most one backslash and the markers of other threads (a start or an end marker) |
| An ATX heading follows with nothing shown in between | Only blank lines (a quote's `>` alone included) and the opening lines of the containers that hold the heading (a fence or directive line, its option lines, an alert title line) |
| The heading is where the passage begins | The same thread's end marker is after the first character of that heading's text |

- GIVEN a source with such a start marker, for example `...scanner output.<!-- COMMENT:t_x:start -->`, a blank line, then `## Title<!-- COMMENT:t_x:end -->`
- WHEN the document is saved, with Ctrl+S, Save All, auto-save or the Studio save command, with or without an open preview
- THEN the saved file holds the same marker text, unchanged, right after the `#` marks and the space of the heading (`## <!-- COMMENT:t_x:start -->Title<!-- COMMENT:t_x:end -->`), and the line that held it is what it was before the thread
- AND the thread keeps its id, its block and its comments, so it stays attached, its highlight covering the heading text alone
- AND the edit is applied before the file is written, so the editor is not left dirty, and it is one entry of the undo history

### Scenario S2 (boundary): Only a misplaced marker moves

- GIVEN a document whose start markers are correctly placed, or are before a paragraph, a list item or a setext heading, or are followed by shown text before the heading, or a document with no `COMMENT:` text
- WHEN the document is saved
- THEN no edit is made and the file is written as typed
- AND where a marker moves, the spaces, tabs or backslash after it stay, no other marker, thread block, blank line or line ending (CRLF included) changes, and no other thread is touched
- AND the repair reads the source only (no render) and returns at once when the source holds no start marker
- AND it is not run when a document is opened

### Scenario S3 (refusal): The repair follows the settings and the trust of comment writes

- GIVEN a document with a misplaced start marker and `preview.showComments` off
- WHEN the document is saved
- THEN nothing is written by the repair, the save goes on unchanged, the marker stays and no message is shown
- AND with the workspace untrusted (Restricted Mode) and `preview.showComments` on, the repair runs, as thread writes do (SwRS-MDOKFSTUDIO-TRUST-090)

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-225: the written form of the markers and the thread block.
- SwRS-MDOKFSTUDIO-REVIEW-226: where a new thread's markers go (the placement that no longer writes this form).

### Verification notes

- Method: test/core/comments/inFileRepair.test.ts (sources written as the old planner wrote them, repaired and compared with the fixed planner's output, the cases that get no edit), test/session/commentRepairOnSave.test.ts (a save through the memory host, the setting off, the workspace untrusted) and test/integration/commentWrite.test.ts (a save in a real VS Code window: the file on disk, the editor not dirty, one undo).
- Criteria: A misplaced start marker is moved to the first character of its heading's text and nothing else in the file changes; a document with none gets no edit.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-015](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-015.md): A writer keeps a discussion in the Markdown source and answers it from the preview
<!-- okf:links:end -->
