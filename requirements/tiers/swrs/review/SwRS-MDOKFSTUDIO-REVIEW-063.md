---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-063
uuid: e5969560-c71f-4012-a97f-04e006d9b5e7
title: A retarget message is validated and handled whatever revision it names
description: When the host receives a retarget message, Markdown OKF Studio
  SHALL drop it unless it holds a thread id and a valid code target, image
  target, diagram target or text target, and handle a valid one whatever render
  revision it names.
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
  title: Valid retarget message
- id: S2
  title: Malformed retarget messages
- id: S3
  title: A message of an older render
- id: S4
  title: Image retarget messages
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/imageTarget.ts
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
- test/session/diagramComments.test.ts
- test/session/imageRetarget.test.ts
- test/session/retargetComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A retarget message is validated and handled whatever revision it names

### Normative behavior

When the host receives a retarget message, Markdown OKF Studio SHALL drop it unless it holds a
thread id and a valid code target, image target, diagram target or text target, and handle a valid
one whatever render revision it names.

### Scenario S1 (nominal): Valid retarget message

- GIVEN a previewCommentRetarget message with a thread ID and a target of kind code, a block rank of at least 1, a start and an end of line and column with the end not before the start, and a text of 1 to 10 000 characters
- WHEN the message is validated
- THEN it is accepted, a text of 10 000 characters included
- AND a message with a target of kind text and a range selection (a start and an end, each with a line, an end line, a text of the edge and an offset, the end not before the start) is accepted as well
- AND a message with a diagram target that a thread block can hold (SwRS-MDOKFSTUDIO-REVIEW-087) is accepted

### Scenario S2 (refusal): Malformed retarget messages

| Input | Outcome |
| --- | --- |
| no thread ID, an empty one, or one over 10 000 characters | dropped without an answer |
| no target, or a target that is none of kind code, image, diagram or text | dropped without an answer |
| a diagram target that a thread block cannot hold | dropped without an answer |
| a target of kind text without a selection, with a selection of whole lines or with an end before the start | dropped without an answer |
| a block rank, line or column below 1 or not an integer | dropped without an answer |
| an end before the start | dropped without an answer |
| an empty text, a text of 10 001 characters or a text that is not a string | dropped without an answer |

### Scenario S3 (boundary): A message of an older render

- GIVEN a message that names an older render of the document
- WHEN the host handles it
- THEN it is handled as a current one: the host checks the passage, or the picture, against the text of the document, not the revision

### Scenario S4 (boundary): Image retarget messages

| Input | Outcome |
| --- | --- |
| a rank of at least 1, a `src` of an image file or `picture="svg"`, a native width and height above 0 and 1 to 20 frames | accepted |
| a frame outside the sent native size | accepted: the host checks the changed ones |
| a rank below 1, an empty `src`, a native size of 0, no frame or more than 20, a value with more than two decimals, a negative `x` or `y`, a `width` or `height` of 0 | dropped without an answer |

### Verification notes

- Method: test. `test/core/protocol/pageToHost.test.ts` (S1, S2, S4) and `test/session/retargetComments.test.ts` (S3).
- Criteria: The validator accepts the stated values and refuses each row; a message of revision 0 is written.
- Detail: The message is previewCommentRetarget.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-057: the rules of a code target.
- SwRS-MDOKFSTUDIO-REVIEW-064: what the host writes and refuses for a code target.
- SwRS-MDOKFSTUDIO-REVIEW-075: the same for an image target.
- SwRS-MDOKFSTUDIO-REVIEW-083: what the host writes for a text target.
- SwRS-MDOKFSTUDIO-REVIEW-092: what the host writes for a diagram target.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
