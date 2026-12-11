---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-237
uuid: bb315a2f-96dd-4268-aa4c-975a11c127f4
title: A thread block targets a passage of a code block with a target element
description: When the extension reads or writes a review thread whose thread
  block holds a target element, it SHALL take as its code target the block rank,
  the start and end positions and the unescaped text of that element, and SHALL
  read as not valid a thread block whose target element it cannot read for
  certain.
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
  title: A written target reads back
- id: S2
  title: A target that cannot be read
- id: S3
  title: The target element is kept
- id: S4
  title: A thread without a target
- id: S5
  title: A new thread on a passage of a code block
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/core/comments/codeTarget.ts
- src/core/comments/inFileFormat.ts
- src/core/comments/inFileThreads.ts
- src/core/comments/shownCode.ts
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/comments/codeTarget.test.ts
- test/core/render/writingSkill.test.ts
- test/session/codeTargetComments.test.ts
---

## A thread block targets a passage of a code block with a target element

### Normative behavior

When the extension reads or writes a review thread whose thread block holds a target element, it SHALL take as its code target the block rank, the start and end positions and the unescaped text of that element, and SHALL read as not valid a thread block whose target element it cannot read for certain.

### Scenario S1 (nominal): A written target reads back

- GIVEN a passage of a code block whose text holds `-->`, `</comment>`, `</target>`, `&amp;`, a tab and an emoji, over several lines
- WHEN the thread block is written, with LF or CRLF line endings, and the document is read again
- THEN the thread holds the same block rank, start and end positions and text, the emoji counting one column
- AND nothing in the text ends the HTML comment or the target element early

### Scenario S2 (refusal): A target that cannot be read

| Input | Outcome |
| --- | --- |
| a `kind` other than `code` or `image` (a picture target: SwRS-MDOKFSTUDIO-REVIEW-245), or none | the thread block is not valid |
| an unknown or repeated attribute | the thread block is not valid |
| a `block` or a line below 1, a position that is not `line:column`, an end before the start | the thread block is not valid |
| an empty text, or one of more than 10 000 characters | the thread block is not valid |
| no `</target>` line, a second target, a target after a message | the thread block is not valid |
| a create message whose target breaks one of these rules | dropped without an answer |

### Scenario S3 (nominal): The target element is kept

- GIVEN a thread with a target
- WHEN it is replied to, resolved, reopened, or its misplaced marker is repaired
- THEN the target element stays byte for byte
- AND a delete removes it with its thread block

### Scenario S4 (boundary): A thread without a target

- GIVEN a thread block with no target element around a code block
- WHEN the document is read
- THEN the thread is a thread on the whole block, as any thread without a target

### Scenario S5 (nominal): A new thread on a passage of a code block

- GIVEN a passage of a code block, at top level, in a list item or in a note
- WHEN the new thread is written
- THEN the two markers stand around the whole top-level block, no line of the code changes, and the thread block holds the target element before its first comment

### Verification notes

- Method: test. `test/core/comments/codeTarget.test.ts` (every scenario), `test/session/codeTargetComments.test.ts` (the malformed create message) and `test/core/render/writingSkill.test.ts` (the shipped examples read back).
- Criteria: Reading what was written gives the same target, and each broken input gives the result of its row.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
  - [StRS-MDOKFSTUDIO-REVIEW-015](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-015.md): A writer keeps a discussion in the Markdown source and answers it from the preview
<!-- okf:links:end -->
