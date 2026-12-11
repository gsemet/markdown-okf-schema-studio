---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-225
uuid: e6a42904-be7e-4b17-a3b5-0de8e8cf6ec1
title: Review threads in a Markdown source are read from markers and a thread
  block
description: When the extension reads or writes a review thread of a Markdown
  source, it SHALL take as the thread each COMMENT:<id>:thread comment that the
  Markdown parser sees as HTML, with its resolved word, its comment elements and
  the start and end markers of the same ID, and SHALL write message text and
  author names so that they can end neither the comment nor the message.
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
  title: A written thread reads back
- id: S2
  title: The line ending of the document is kept
- id: S3
  title: ID form and limits
- id: S4
  title: Text that is not a thread
- id: S5
  title: A block that cannot be read is not valid
- id: S6
  title: Messages typed in the editor are escaped on save
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileFormat.ts
- src/core/comments/inFileSource.ts
- src/core/comments/inFileThreads.ts
tested_in_files:
- test/core/comments/imageTarget.test.ts
- test/core/comments/inFileThreads.test.ts
- test/page/modules/editActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## Review threads in a Markdown source are read from markers and a thread block

### Normative behavior

When the extension reads or writes a review thread of a Markdown source, it SHALL take as the thread each COMMENT:<id>:thread comment that the Markdown parser sees as HTML, with its resolved word, its comment elements and the start and end markers of the same ID, and SHALL write message text and author names so that they can end neither the comment nor the message.

### Scenario S1 (nominal): A written thread reads back

- GIVEN a thread with a resolved state and comments whose bodies hold `-->`, `</comment>`, `<script>`, `&amp;` and a double quote, and whose author holds a double quote
- WHEN the thread block is written and the document is read again
- THEN the thread has the same ID, resolved state, comment IDs, authors, dates and bodies
- AND no body or author closes the HTML comment or ends its comment element early
- AND `& < >` are written escaped in a body, and `"` too in an attribute

### Scenario S2 (nominal): The line ending of the document is kept

| Input | Outcome |
| --- | --- |
| A thread written into a document with CRLF line endings | Every line the Studio writes ends with CRLF and the thread reads back |
| A thread written into a document with LF line endings | Every line the Studio writes ends with LF |

### Scenario S3 (boundary): ID form and limits

| Input | Outcome |
| --- | --- |
| A thread or comment ID of 1 to 64 letters, digits, `_` or `-` | The ID is read |
| A marker or thread comment with another ID form | It is an ordinary HTML comment, not a thread |
| A body of 10 000 characters, 200 comments in a block | The thread is read |
| A body of 10 001 characters, or a comment element past the 200th | The thread block is not valid; the messages that can be read are kept |
| More than 1000 thread blocks | Only the first 1000 are read as threads |

### Scenario S4 (refusal): Text that is not a thread

| Input | Outcome |
| --- | --- |
| The COMMENT text of a marker or a thread block inside a fenced code block | No thread and no marker |
| The same text inside an inline code span | No thread and no marker |
| The same text inside the front matter | No thread and no marker |

### Scenario S5 (refusal): A block that cannot be read is not valid

| Input | Outcome |
| --- | --- |
| A header line with another word after the ID than `resolved` | The thread is "the thread block is not valid" |
| A comment element with a missing, repeated or unknown attribute | The thread is not valid and the other comments are read |
| A date that is not an ISO 8601 UTC date and time of a real day | The thread is not valid |
| A comment element without its closing line | The thread is not valid |
| A thread comment inside a list item, a quote or a paragraph | The thread is not valid |
| A target element that cannot be read (SwRS-MDOKFSTUDIO-REVIEW-237 for code, SwRS-MDOKFSTUDIO-REVIEW-245 for a picture) | The thread is not valid |
| An empty author name | The author is read as "Anonymous" |

### Scenario S6 (boundary): Messages typed in the editor are escaped on save

- GIVEN a thread block just inserted by the Thread action, with `a --> b </comment> <b>` typed as its message in the source editor
- WHEN the editor text is saved
- THEN that message is written escaped, so the block still reads as one valid thread
- AND escaping the same text again changes nothing, and no other text of the editor changes
- AND a later message of the block, and a later marker or thread block of the editor, stay as they are

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-226: where a new thread is written.
- SwRS-MDOKFSTUDIO-REVIEW-227: the states of a thread that is read.
- SwRS-MDOKFSTUDIO-REVIEW-237: the target element of a thread on a passage of a code block.
- SwRS-MDOKFSTUDIO-REVIEW-245: the target element of a thread on frames of a picture.
- SwRS-MDOKFSTUDIO-PALETTE-114: the Thread action that inserts a block to type in.

### Verification notes

- Method: test/core/comments/inFileThreads.test.ts and test/core/comments/imageTarget.test.ts (the picture target that cannot be read).
- Criteria: Reading what was written gives the same thread, and each broken or foreign input gives the result of its row.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
  - [StRS-MDOKFSTUDIO-REVIEW-015](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-015.md): A writer keeps a discussion in the Markdown source and answers it from the preview
<!-- okf:links:end -->
