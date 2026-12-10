---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-243
uuid: e5969560-c71f-4012-a97f-04e006d9b5e7
title: A retarget message is validated and handled whatever revision it names
description: When the host receives a previewCommentRetarget message, it SHALL
  drop it unless it holds a thread id and a valid code target, and SHALL handle
  a valid one whatever render revision it names.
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
  title: Valid retarget message
- id: S2
  title: Malformed retarget messages
- id: S3
  title: A message of an older render
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
- test/session/retargetComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A retarget message is validated and handled whatever revision it names

### Normative behavior

When the host receives a previewCommentRetarget message, it SHALL drop it unless it holds a thread id and a valid code target, and SHALL handle a valid one whatever render revision it names.

### Scenario S1 (nominal): Valid retarget message

- GIVEN a previewCommentRetarget message with a thread ID and a target of kind code, a block rank of at least 1, a start and an end of line and column with the end not before the start, and a text of 1 to 10 000 characters
- WHEN the message is validated
- THEN it is accepted, a text of 10 000 characters included

### Scenario S2 (refusal): Malformed retarget messages

| Input | Outcome |
| --- | --- |
| no thread ID, an empty one, or one over 10 000 characters | dropped without an answer |
| no target, or a target of another kind | dropped without an answer |
| a block rank, line or column below 1 or not an integer | dropped without an answer |
| an end before the start | dropped without an answer |
| an empty text, a text of 10 001 characters or a text that is not a string | dropped without an answer |

### Scenario S3 (boundary): A message of an older render

- GIVEN a message that names an older render of the document
- WHEN the host handles it
- THEN it is handled as a current one: the host checks the passage against the text of the document, not the revision

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-237: the rules of a code target.
- SwRS-MDOKFSTUDIO-REVIEW-244: what the host writes and refuses.

### Verification notes

- Method: test. `test/core/protocol/pageToHost.test.ts` (S1, S2) and `test/session/retargetComments.test.ts` (S3).
- Criteria: The validator accepts the stated values and refuses each row; a message of revision 0 is written.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
