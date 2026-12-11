---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-255
uuid: 6b0daa59-eb44-41d7-86af-9fddcf804bdb
title: Write the new image target of a thread
description: When the page sends a new image target for a thread, the extension
  SHALL either write it into the target element of that thread alone as one undo
  step, keeping every untouched frame as stored, or refuse it and write nothing.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
scenarios:
- id: S1
  title: The frames of a found target
- id: S2
  title: A thread on a whole picture takes a target
- id: S3
  title: A target not found is replaced
- id: S4
  title: Refused changes
- id: S5
  title: In a VS Code window
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/comments.ts
- src/session/features/imageComments.ts
tested_in_files:
- test/core/comments/imageRetargetPlan.test.ts
- test/integration/realInput/imageFrames.ts
- test/session/imageRetarget.test.ts
default_owner_email: gaetan@xeberon.net
---

## Write the new image target of a thread

### Normative behavior

When the page sends a new image target for a thread, the extension SHALL either write it into the target element of that thread alone as one undo step, keeping every untouched frame as stored, or refuse it and write nothing.

### Scenario S1 (nominal): The frames of a found target

- GIVEN a thread with a found image target and a valid image retarget of it, whatever render revision it names
- WHEN the host handles it
- THEN only the target element changes, in one undo step, with the line endings of the block; a frame whose values the block already holds keeps its text, one outside the picture included, and the opening line stays

### Scenario S2 (nominal): A thread on a whole picture takes a target

- GIVEN a thread without a target whose markers wrap one picture and nothing else
- WHEN the host handles a retarget on that picture with rank 1
- THEN the target element is added with the address as the source writes it, or `picture="svg"`, and the picture's line is unchanged

### Scenario S3 (nominal): A target not found is replaced

- GIVEN a thread whose target is not found
- WHEN the host handles a retarget on a picture between its markers
- THEN the target element names that picture and its frame, and the threads posted next report it found

### Scenario S4 (refusal): Refused changes

Each refusal answers the page ok false with the reason and changes nothing.

| Condition | Reason |
| --- | --- |
| no thread of the document has that ID, the thread is orphaned or has a code target | "The document changed meanwhile. Try again." |
| a rank that names no picture between the markers, an address that is not that picture's, or `picture="svg"` on an image file | "The document changed meanwhile. Try again." |
| a found target sent on another picture | "The document changed meanwhile. Try again." |
| a thread without a target whose markers wrap more than one picture alone | "The document changed meanwhile. Try again." |
| a new or changed frame outside the sent native size | "The document changed meanwhile. Try again." |
| a Markdown edit is open in the preview | "Save or cancel the open Markdown edit before changing a thread." |
| the file is read-only in VS Code | "This file is read-only in VS Code." |
| preview.showComments is off | "Review comments are turned off (preview.showComments)." |

### Scenario S5 (nominal): In a VS Code window

- GIVEN a real preview of a saved document with a thread of two frames
- WHEN the reader drags one frame and removes the other
- THEN the open document holds the one frame left, the image line is unchanged and each change is one undo step

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-228: a change of the document is one undo step and writes no file.
- SwRS-MDOKFSTUDIO-REVIEW-243: the message.
- SwRS-MDOKFSTUDIO-REVIEW-245: the target element.
- SwRS-MDOKFSTUDIO-REVIEW-244: the code target of a thread.

### Verification notes

- Method: test. `test/core/comments/imageRetargetPlan.test.ts` (S1 to S3), `test/session/imageRetarget.test.ts` (S1 to S4) and `test/integration/realInput/imageFrames.ts` (S5).
- Criteria: the document differs from the one before only in the target element of the thread block; each refusal leaves it byte for byte.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
