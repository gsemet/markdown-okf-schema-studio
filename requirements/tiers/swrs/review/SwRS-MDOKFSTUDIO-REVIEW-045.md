---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-045
uuid: e6a42904-be7e-4b17-a3b5-0de8e8cf6ec1
title: Review threads of a Markdown source are markers and a thread block
description: When Markdown OKF Studio reads or writes a review thread of a
  Markdown source, Markdown OKF Studio SHALL take as the thread each thread
  comment the parser sees as HTML, with the word its passage starts on, its
  comment elements and its start and end markers, and write texts that can end
  neither the comment nor the message.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
- StRS-MDOKFSTUDIO-REVIEW-005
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
- id: S7
  title: A block that shares its line with comment markers
- id: S8
  title: Where a passage starts
- id: S9
  title: The reads of the whole document do not grow with the threads
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileBlockRead.ts
- src/core/comments/inFileFormat.ts
- src/core/comments/inFileSource.ts
- src/core/comments/inFileStart.ts
- src/core/comments/inFileThreads.ts
- src/core/comments/overlappingComments.ts
- src/core/comments/trimEnds.ts
tested_in_files:
- test/core/comments/consecutiveThreads.test.ts
- test/core/comments/imageTarget.test.ts
- test/core/comments/inFilePlacement.test.ts
- test/core/comments/inFileReadCost.test.ts
- test/core/comments/inFileRepair.test.ts
- test/core/comments/inFileThreads.test.ts
- test/core/comments/placementCatalogue.test.ts
- test/core/comments/threadOnlyChange.test.ts
- test/core/edits/findReplace.test.ts
- test/integration/consecutiveComments.test.ts
- test/page/commentInContainerInChromium.test.ts
- test/page/modules/editActions.test.ts
- test/session/commentRepairOnSave.test.ts
- test/session/documentComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Review threads of a Markdown source are markers and a thread block

### Normative behavior

When Markdown OKF Studio reads or writes a review thread of a Markdown source, Markdown OKF Studio SHALL take as the
thread each thread comment the parser sees as HTML, with its resolved word, its comment elements and
its start and end markers, and write texts that can end neither the comment nor the message.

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
| Many openings closed by one `-->` | Each thread block is read with the same result as if read alone, without waiting |
| Many comment elements, or target elements, with no closing line | The thread is not valid and is read without waiting |
| A line holding a very long run of spaces | The line is read as written, without waiting |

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
| A target element that cannot be read (SwRS-MDOKFSTUDIO-REVIEW-057 for code, SwRS-MDOKFSTUDIO-REVIEW-065 for a picture) | The thread is not valid |
| An empty author name | The author is read as "Anonymous" |

### Scenario S6 (boundary): Messages typed in the editor are escaped on save

- GIVEN a thread block just inserted by the Thread action, with `a --> b </comment> <b>` typed as its message in the source editor
- WHEN the editor text is saved
- THEN that message is written escaped, so the block still reads as one valid thread
- AND escaping the same text again changes nothing, and no other text of the editor changes
- AND a later message of the block, and a later marker or thread block of the editor, stay as they are

| Input | Outcome |
| --- | --- |
| A typed message with a line holding a very long run of spaces | The message is escaped, without waiting |

### Scenario S7 (boundary): A block that shares its line with comment markers

| Input | Outcome |
| --- | --- |
| A thread block whose closing `-->` is followed on the same line by a start or end marker comment, in a top-level node that holds only comments | The block is read as a top-level block; the thread is valid and sits under its passage |
| The same text where the node holds anything but comments, or the block is in a list item, a quote or a paragraph | The thread is not valid (S5) |
| A document read this way | It is not changed by reading |

### Scenario S8 (nominal): Where a passage starts

- GIVEN a thread whose end marker stands in text and whose start marker is followed on its line by nothing but white space
- WHEN the thread is read
- THEN the passage starts at the next visible content after the start marker: blank lines, the prefixes and marks of a line (quote, list, task, footnote, definition and alert marks), container opening lines with no title, option lines, closing `:::` lines, the `---` row of a table, other threads' markers and thread blocks are skipped
- AND a title is visible content: a passage that starts above a titled container starts in its title
- AND a start marker followed by text on its line, and a whole-block thread (the end marker alone on its line), start where the marker is
- AND every use of the start (the highlight, the passage and the grips, the move of an edge, the check of a new comment, the rewrite of an old form) reads it the same way

| Source | Passage starts at |
| --- | --- |
| `[S]` alone on a line, then `Inner[E] text.` (R2) | `Inner` |
| `[S]` under the opening line and the option line of a card, then `Inner[E] ...` | `Inner` |
| `2. [S]`, then `   Inner[E] ...` (R3) | `Inner` |
| An old form: `Intro.[S]`, a blank line, then `Inner[E] text.` | `Inner` |
| An old form: `Intro.[S]`, a blank line, `:::{note}`, `:::{tip}`, then `Inner[E] ...` | `Inner` |
| An old form: `Intro.[S]`, a blank line, `:::{admonition} Title two`, then `Inner[E] ...` | `Title` |

### Scenario S9 (boundary): The reads of the whole document do not grow with the threads

- GIVEN a Markdown source with a few threads on text, and one with many
- WHEN the threads of each are read once
- THEN the read makes as many whole-document scans and comment listings for the many as for the few

### Verification notes

- Method: test/core/comments/inFileReadCost.test.ts (S9: the scans and listings of one read are counted for 2 and for 40 threads; S8: in documents with LF, CRLF and CR line endings, each thread reads the same with the scan shared between threads as alone).
- Method: test/core/comments/inFileStart.test.ts (S8: every row of the table, LF and CRLF) and test/core/comments/placementMatrix.test.ts (the passage read back for every case of the matrix).
- Method: test/core/comments/consecutiveThreads.test.ts (S5 and S7: the shapes the format never writes stay refused, a block sharing its line with a marker is valid, the orphan reason is kept, reading changes nothing).
- Method: test/core/comments/inFileThreads.test.ts and test/core/comments/imageTarget.test.ts (the picture target that cannot be read).
- Method: test/core/comments/inFileThreads.test.ts (S3 and S6: overlapping blocks read as before, the seeded comparison with the former reading, the hostile inputs read in a bounded time); test/core/comments/imageTarget.test.ts, test/core/comments/inFilePlacement.test.ts, test/core/comments/inFileRepair.test.ts, test/core/comments/placementCatalogue.test.ts, test/core/comments/threadOnlyChange.test.ts and test/core/edits/findReplace.test.ts (S3: the other readers of comments that hold one another).
- Criteria: Reading what was written gives the same thread, and each broken or foreign input gives the result of its row.
- Detail: The comment form is COMMENT:<id>:thread.
- Detail: The texts written are the message text and the author names.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-046: where a new thread is written.
- SwRS-MDOKFSTUDIO-REVIEW-055: the rewrite on save of a thread written in an old form.
- SwRS-MDOKFSTUDIO-REVIEW-047: the states of a thread that is read.
- SwRS-MDOKFSTUDIO-REVIEW-057: the target element of a thread on a passage of a code block.
- SwRS-MDOKFSTUDIO-REVIEW-065: the target element of a thread on frames of a picture.
- SwRS-MDOKFSTUDIO-EDIT-092: the Thread action that inserts a block to type in.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
<!-- okf:links:end -->
