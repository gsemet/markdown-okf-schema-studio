---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-192
uuid: 471a5f82-0279-4bb3-8b6e-9dcd93f7d8b6
title: "Deleting an inline thread removes whole lines, and a malformed delete message
  changes nothing"
description: "When the host applies a delete of an inline thread, the extension SHALL
  remove the lines of the thread and one surrounding blank line when both neighbours
  are blank or missing, remove the line break before a thread that ends the file,
  and change nothing else; a previewThreadDelete message is dropped unless it has
  an edit id and integer lines with 1 <= line <= endLine."
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-015
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-052
- SwRS-MDOKFSTUDIO-TRUST-005
- SwRS-MDOKFSTUDIO-TRUST-065
- SwRS-MDOKFSTUDIO-TRUST-090
- SwRS-MDOKFSTUDIO-BLOCK-041
- SwRS-MDOKFSTUDIO-BLOCK-058
scenarios:
- id: S1
  title: Blank neighbours
- id: S2
  title: Position of the thread in the file
- id: S3
  title: Lines that are not exactly one thread
- id: S4
  title: Valid delete message
- id: S5
  title: Invalid delete message
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inlineThread.ts
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/comments/inlineThread.test.ts
- test/core/edits/sourceEdits.test.ts
- test/core/protocol/pageToHost.test.ts
- test/integration/inlineThread.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-REVIEW-178
---

## Deleting an inline thread removes whole lines, and a malformed delete message changes nothing

### Normative behavior

When the host applies a delete of an inline thread, the extension SHALL remove the lines of the thread and one surrounding blank line when both neighbours are blank or missing, remove the line break before a thread that ends the file, and change nothing else; a previewThreadDelete message is dropped unless it has an edit id and integer lines with 1 <= line <= endLine.

### Scenario S1 (nominal): Blank neighbours

- GIVEN a thread between two blank lines
- WHEN it is deleted
- THEN the thread and one blank line go and no double gap is left

### Scenario S2 (boundary): Position of the thread in the file

| Input | Outcome |
| --- | --- |
| A thread directly after a text line | only the thread lines go |
| A thread on the last lines of the file | the line break before it goes: the file ends with the text before it and no trailing blank line is left (the edit range ends at the end of the file and starts at the end of the previous line) |
| A thread on the first lines of the file | the thread and the blank line after it go |

### Scenario S3 (refusal): Lines that are not exactly one thread

- GIVEN lines that hold ordinary text, a part of the thread, or the thread and more
- WHEN a delete is asked
- THEN the answer is "The thread is no longer in the source. Refresh the preview." and the document is unchanged, as for a reply (see SwRS-MDOKFSTUDIO-REVIEW-186)
- AND with preview.showComments off every delete is answered "Review comments are turned off (preview.showComments)." and the document is unchanged (SwRS-MDOKFSTUDIO-REVIEW-230)

### Scenario S4 (nominal): Valid delete message

- GIVEN a previewThreadDelete message with an edit id and lines 5 and 8
- WHEN the message is validated
- THEN it is accepted

### Scenario S5 (refusal): Invalid delete message

| Input | Outcome |
| --- | --- |
| A missing edit id | dropped |
| Line 0 | dropped |
| An end line before the line | dropped |

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-186: the reply to an inline thread and the refusal of lines that are not one thread.

### Verification notes

- Method: test/core/comments/inlineThread.test.ts (unit test `deleting takes one surrounding blank line when both neighbours are blank` and the threadDeleteRange unit test for the first-in-file case: scenarios blank neighbours, position of the thread in the file).
- Method: test/core/edits/sourceEdits.test.ts (unit tests `deleting a thread removes whole lines and one of two surrounding blank lines`, `deleting a thread at the end of the file removes the line break before it`, `thread lines are read only when they are exactly one thread comment`: scenarios blank neighbours, position of the thread in the file, lines that are not exactly one thread).
- Method: test/integration/inlineThread.test.ts (delete between paragraphs; lines that are not exactly the thread change nothing: scenarios blank neighbours, lines that are not exactly one thread).
- Criteria: The result text equals the document without the thread and one blank line; the document text is identical after a refused request.
- Method: test/core/protocol/pageToHost.test.ts (unit test `previewThreadReply and previewThreadDelete validate the lines, the edit id and the text`: scenarios valid, invalid).
- Criteria: The validators accept the boundary values and refuse one more.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-015](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-015.md): A writer keeps a discussion in the Markdown source and answers it from the preview
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-052](../trust-security/SwRS-MDOKFSTUDIO-TRUST-052.md): Every page message has a registered type and a valid envelope before any handler runs
  - [SwRS-MDOKFSTUDIO-TRUST-005](../trust-security/SwRS-MDOKFSTUDIO-TRUST-005.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-065](../trust-security/SwRS-MDOKFSTUDIO-TRUST-065.md): A page message is matched to the shown render or document by the gate of its type
  - [SwRS-MDOKFSTUDIO-TRUST-090](../trust-security/SwRS-MDOKFSTUDIO-TRUST-090.md): Every page request is answered once by its id and result type, or ends with a readable error
  - [SwRS-MDOKFSTUDIO-BLOCK-041](../block-editing/SwRS-MDOKFSTUDIO-BLOCK-041.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-BLOCK-058](../block-editing/SwRS-MDOKFSTUDIO-BLOCK-058.md): Every host source edit is one undo step, renders once and reports a failed apply
- Supersedes:
  - [SwRS-MDOKFSTUDIO-REVIEW-178](SwRS-MDOKFSTUDIO-REVIEW-178.md): An inline thread change message carries valid lines and a non-blank text
<!-- okf:links:end -->
