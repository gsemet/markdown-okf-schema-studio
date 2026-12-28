---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-064
uuid: f0c366ee-3dbb-47aa-a072-32e37068cd8b
title: The host writes a new code target into the thread block alone
description: When the host handles a valid retarget naming a code target of a
  thread whose block between its markers holds the passage at the sent
  positions, Markdown OKF Studio SHALL write the target element of that thread
  block alone, as one edit list and one undo step, and otherwise refuse and
  write nothing.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
scenarios:
- id: S1
  title: The target element is replaced
- id: S2
  title: A thread block without a target takes one
- id: S3
  title: One write and one undo step
- id: S4
  title: A target that is not found is replaced
- id: S5
  title: The code block of the rank between the markers
- id: S6
  title: Refused retargets
- id: S7
  title: A thread block that is not valid
- id: S8
  title: The write in a real window
- id: S9
  title: Many unclosed details elements beside a comment thread
- id: S10
  title: A retarget that names a diagram target
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentJobs.ts
- src/core/comments/inFileFormat.ts
- src/core/comments/inFileSource.ts
- src/core/comments/targetPlans.ts
- src/session/features/comments.ts
tested_in_files:
- test/core/comments/retargetPlan.test.ts
- test/core/render/linearScans.test.ts
- test/integration/realInput/codeRetarget.ts
- test/session/diagramComments.test.ts
- test/session/diagramCreate.test.ts
- test/session/imageComments.test.ts
- test/session/retargetComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host writes a new code target into the thread block alone

### Normative behavior

When the host handles a valid retarget that names a code target of a thread whose block between its
markers holds the passage at the sent positions, Markdown OKF Studio SHALL write the target element of that thread block
alone, as one edit list and one undo step, and otherwise refuse and write nothing.

### Scenario S1 (nominal): The target element is replaced

- GIVEN a thread block with a target element, with LF, CRLF or CR line endings, resolved or not
- WHEN a new target is written
- THEN the target element holds the new one with the line endings of the block, and every other byte of the document is unchanged

### Scenario S2 (nominal): A thread block without a target takes one

- GIVEN a thread block without a target element
- WHEN a new target is written
- THEN the element stands after the header line of the block, before its first comment

### Scenario S3 (nominal): One write and one undo step

- GIVEN markers around a code block, with a thread that has a found target or none
- WHEN the host handles a retarget whose passage is at its positions
- THEN it answers ok true after one write in its own undo step, and the threads posted next hold the new passage

### Scenario S4 (nominal): A target that is not found is replaced

- GIVEN a thread whose target is not found
- WHEN the host handles a retarget of it
- THEN the new target is written and the threads posted next report no missing target

### Scenario S5 (boundary): The code block of the rank between the markers

- GIVEN a thread with a target whose markers wrap an admonition with two code blocks
- WHEN the retarget names block 2
- THEN the passage is checked in the second code block and written

### Scenario S6 (refusal): Refused retargets

Each refusal answers the page ok false with the reason and changes nothing.

| Condition | Reason |
| --- | --- |
| no thread of the document has that ID, a thread of the comments file included | "The document changed meanwhile. Try again." |
| the passage is not at its positions in the named code block, or no such block stands between the markers | "The document changed meanwhile. Try again." |
| a retarget that names a code target, and the markers stand inside a line, or the thread is orphaned | "The document changed meanwhile. Try again." |
| a thread without a target whose markers do not wrap a code block itself | "The document changed meanwhile. Try again." |
| a thread with a picture target (SwRS-MDOKFSTUDIO-REVIEW-065) | "The document changed meanwhile. Try again." |
| a retarget that names a code target, and the thread has a diagram target (SwRS-MDOKFSTUDIO-REVIEW-087), found or not | "The document changed meanwhile. Try again." |
| a Markdown edit is open in the preview | "Save or cancel the open Markdown edit before changing a thread." |
| the file is read-only in VS Code | "This file is read-only in VS Code." |
| preview.showComments is off | "Review comments are turned off (preview.showComments)." |

### Scenario S7 (refusal): A thread block that is not valid

- GIVEN a thread block that cannot be read for certain
- WHEN the host handles a retarget of its ID
- THEN it refuses and the block is not rewritten

### Scenario S8 (nominal): The write in a real window

- GIVEN a real preview of a saved document
- WHEN the reader changes the target of a thread
- THEN the open document holds the new target element and its code is unchanged

### Scenario S9 (boundary): Many unclosed details elements beside a comment thread

- GIVEN a document with a comment thread and many `<details>` lines never closed, too few to reach the stack limit of the known issue
- WHEN the preview renders the document
- THEN the thread is read in time proportional to the text

### Scenario S10 (boundary): A retarget that names a diagram target

- GIVEN a retarget that names a diagram target
- WHEN the host handles it
- THEN it writes the target element of that thread block alone, or refuses with the reasons of S6 and writes nothing, as SwRS-MDOKFSTUDIO-REVIEW-092 states

### Verification notes

- Method: test. `test/core/comments/retargetPlan.test.ts` (S1, S2), `test/session/retargetComments.test.ts` (S3 to S7), `test/session/imageComments.test.ts` (the picture target row), `test/session/diagramComments.test.ts` (the diagram target row) and `test/integration/realInput/codeRetarget.ts` (S8).
- Method: test/core/render/linearScans.test.ts (scenario S9)
- Method: test/session/diagramCreate.test.ts (S10).
- Criteria: The document differs from the one before only in the target element of the thread block; each refusal leaves it byte for byte.

### Known issues

- Known issue: about 2,300 `<details>` lines never closed can make the render of the document fail
  with "Maximum call stack size exceeded", with a comment thread or without one
  (SwRS-MDOKFSTUDIO-PREVIEW-012).

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-048: a change of the document is one undo step and writes no file.
- SwRS-MDOKFSTUDIO-REVIEW-061 and SwRS-MDOKFSTUDIO-REVIEW-062: what sends a retarget.
- SwRS-MDOKFSTUDIO-REVIEW-063: the message.
- SwRS-MDOKFSTUDIO-REVIEW-083: a retarget that names a text target moves the two markers instead, and its thread has markers inside a line.
- SwRS-MDOKFSTUDIO-REVIEW-092: Set target on an element of a flowchart.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
