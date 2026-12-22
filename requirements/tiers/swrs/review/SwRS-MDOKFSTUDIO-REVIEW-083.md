---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-083
uuid: 28c82341-ce5d-4324-9800-df638a804516
title: The host moves the two markers of a text thread to the dragged passage
description: When the page sends a new passage for a thread written on text, the
  host SHALL move the two markers of that thread to the passage as one undo
  step, leaving the thread block as it is, and refusing the move, changing
  nothing, when the passage cannot be placed in the same block of text.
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
  title: The move writes the two markers in one undo step
- id: S2
  title: A passage that cannot be placed is refused
- id: S3
  title: The move updates the page in place with no document render
- id: S4
  title: A read-only session refuses the move
- id: S5
  title: An edge reaches the first and the last character of its block
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileSource.ts
- src/core/comments/inFileStart.ts
- src/core/comments/inFileTextMove.ts
- src/core/comments/textRetarget.ts
- src/core/comments/threadMoveChange.ts
- src/core/protocol/pageToHost.ts
- src/page/features/threadChange.ts
- src/page/modules/commentThreads.ts
- src/session/features/textComments.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
- test/integration/realInput/codeRetarget.ts
- test/page/textGripDragInChromium.test.ts
- test/page/threadChangeInChromium.test.ts
- test/session/modeGate.test.ts
- test/session/textRetargetComments.test.ts
- test/session/threadChangeSession.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host moves the two markers of a text thread to the dragged passage

### Normative behavior

When the page sends a new passage for a thread written on text, the host SHALL move the two markers of that thread to the passage as one undo step, leaving the thread block as it is, and refusing the move, changing nothing, when the passage cannot be placed in the same block of text.

### Scenario S1 (nominal): The move writes the two markers in one undo step

- GIVEN a thread on text whose markers hold a word of a paragraph
- WHEN the page sends another passage of the same paragraph
- THEN the two markers sit around the new passage, the thread block is unchanged, and one undo restores the file

### Scenario S2 (boundary): A passage that cannot be placed is refused

- GIVEN a thread on text and a passage in another block, or the same passage as now
- WHEN the page sends it
- THEN the other block changes nothing and is refused; the same passage answers ok without a store call

### Scenario S3 (nominal): The move updates the page in place with no document render

- GIVEN a thread on text in a paragraph, a heading, a table cell or a list item, under a conf.py with or without extensions
- WHEN its edges are moved
- THEN the document is not rendered again, the page changes only the highlight and the markers, and equals a full load

### Scenario S4 (error): A read-only session refuses the move

- GIVEN a session in read-only mode
- WHEN the page sends a new passage
- THEN the move is refused and the document is as it was; a limited session moves it

### Scenario S5 (boundary): An edge reaches the first and the last character of its block

- GIVEN a thread on text in a paragraph, a list item, a task item, a footnote, an untitled admonition, an alert, a tab, a table cell, the second paragraph of a quote or a word of a container's title
- WHEN the start edge is moved to the first character of the block and the end edge to its last character
- THEN the move is accepted, the passage starts on that character, the thread keeps both grips, the thread block and the other threads are unchanged, and one undo restores the file
- AND in a container's title, the passage stays in the title and keeps its grips

### Verification notes

- Method: test. The core test plans the move and classifies it without a full render; the session test drives the retarget message.
- Method: test/core/comments/inFileTextMoveStart.test.ts (S5: each block of the list, both edges, LF and CRLF, undo; a word of a container's title) and test/page/textGripDragInChromium.test.ts (the grips of a thread on the first word of a nested block).
- Criteria: the scenarios above pass.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
