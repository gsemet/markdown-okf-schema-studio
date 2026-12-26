---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-080
uuid: 36018a17-42b8-41fd-a040-b73be8d03c90
title: The comment CLI lists threads with their target
description: When the agent lists the threads of a Markdown file, Markdown OKF
  Studio SHALL show through the comment command of the review skill each thread
  with its state and, for a thread that holds one, its code target, its picture
  target or its diagram target.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-008
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-053
scenarios:
- id: S1
  title: The threads are listed
- id: S2
  title: A thread with a code target
- id: S3
  title: A thread with a picture target
- id: S4
  title: A thread with a diagram target
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- skills/review/scripts/comment.py
tested_in_files:
- test/build/test_review_skill.py
- test/core/comments/reviewSkillReply.test.ts
default_owner_email: gaetan@xeberon.net
---

## The comment CLI lists threads with their target

### Normative behavior

When the agent lists the threads of a Markdown file, Markdown OKF Studio SHALL show through the
comment command of the review skill each thread with its state and, for a thread that holds one, its
code target, its picture target or its diagram target.

### Scenario S1 (nominal): The threads are listed

- GIVEN a Markdown file with an open and a resolved thread, and a thread block shown in a fenced code block
- WHEN `comment.py list FILE` runs, with or without `--json`
- THEN each real thread is listed in file order with its id, `open` or `resolved`, its passage between the markers (first 200 characters) and its messages (id, name, date, unescaped body); the fenced example is not listed

### Scenario S2 (nominal): A thread with a code target

- GIVEN a thread whose block holds a target element
- WHEN `comment.py list FILE` runs, with or without `--json`
- THEN after the passage it shows the block rank, the start and end positions and the unescaped text of the target (first 200 characters), which is not listed as a message; a thread without a target shows none
- AND a reply leaves the target element byte for byte, and Studio reads the thread with its passage found
- AND `skills/review/SKILL.md` says what the element names and that the agent never writes or edits it

### Scenario S3 (nominal): A thread with a picture target

- GIVEN a thread whose block holds a picture target (SwRS-MDOKFSTUDIO-REVIEW-065)
- WHEN `comment.py list FILE` runs, with or without `--json`
- THEN after the passage it shows the rank of the picture, its address or that it is an inline SVG picture, and each frame as `x`, `y`, `width` and `height`; the frames are not listed as messages
- AND a reply leaves the target element byte for byte, and Studio reads the thread with its picture found
- AND `skills/review/SKILL.md` says what the element names and that the agent never writes or edits it

### Scenario S4 (nominal): A thread with a diagram target

- GIVEN threads whose blocks hold a diagram target (SwRS-MDOKFSTUDIO-REVIEW-087) on a box, an arrow and a subgraph
- WHEN `comment.py list FILE` runs, with or without `--json`
- THEN after the passage it shows the rank of the diagram, the kind of the element with its names, the start and end positions and the unescaped text of the target; the target is not listed as a message
- AND a reply leaves the target element byte for byte
- AND `skills/review/SKILL.md` says what the element names and that the agent never writes or edits it

### Verification notes

- Method: test. `test/build/test_review_skill.py` runs the shipped script; `test/core/comments/reviewSkillReply.test.ts` reads the result with `readThreadSource`, the reader Studio uses.
- Criteria: every scenario above passes against `skills/review/scripts/comment.py`.
- Detail: The reply of the same command is SwRS-MDOKFSTUDIO-REVIEW-053.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-008](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-008.md): A writer reviews a Markdown document with an agent via its comments
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-053](SwRS-MDOKFSTUDIO-REVIEW-053.md): The comment CLI replies in the format Studio reads
<!-- okf:links:end -->
