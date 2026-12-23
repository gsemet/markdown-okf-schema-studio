---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-029
uuid: dc69e2f7-e573-42a5-9253-d81a425dd0f6
title: An inline thread comment shows as a thread chip with its messages
description: When a document holds a thread comment as its own block, Markdown
  OKF Studio SHALL write a green chip with a speech bubble, labelled with the
  author of the first message and the number of messages, whose box lists each
  message with its author, date and text, and write any other thread comment as
  an ordinary comment chip.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-005
depends_on: []
scenarios:
- id: S1
  title: Chip label
- id: S2
  title: Open thread lists one entry for each message
- id: S3
  title: A message is a header line followed by indented text
- id: S4
  title: Indentation and blank lines
- id: S5
  title: A THREAD comment that is not a thread
- id: S6
  title: A thread inside a tab item keeps its own source lines
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inlineThread.ts
- src/core/comments/trimEnds.ts
- src/core/render/commentMarkers.ts
- src/core/render/mystGridToctree.ts
tested_in_files:
- test/core/comments/inlineThread.holes.test.ts
- test/core/comments/inlineThread.test.ts
- test/core/preview/previewStylesGutter.test.ts
- test/core/render/cardsTabs.test.ts
- test/core/render/commentMarkers.test.ts
default_owner_email: gaetan@xeberon.net
---

## An inline thread comment shows as a thread chip with its messages

### Normative behavior

When a document holds a thread comment as its own block, Markdown OKF Studio SHALL write a green chip with
a speech bubble, labelled with the author of the first message and the number of messages, whose box
lists each message with its author, date and text, and write any other thread comment as an ordinary
comment chip.

### Scenario S1 (nominal): Chip label

| Thread | Chip |
| --- | --- |
| Two messages, the first by User 1 | The chip reads "User 1 (2)"; its wrapper has the kind thread and the count 2 |
| One message by Ada | The chip reads Ada |

### Scenario S2 (nominal): Open thread lists one entry for each message

- GIVEN a thread of two messages
- WHEN the chip is opened
- THEN a box titled Thread shows two entries with author, date and text, and the text keeps its line breaks; the same thread written with CRLF line ends and trailing spaces gives the same entries

### Scenario S3 (nominal): A message is a header line followed by indented text

- GIVEN a thread with the headers "User 1 (2026-10-16 10:47):" and "User 2 (2026-10-16 10:52):", the first text spanning two lines
- WHEN the body is read
- THEN two messages are returned with author, date and text; each line after a header up to the next header loses one indentation of up to two spaces or a tab, and blank lines inside a message are kept

### Scenario S4 (boundary): Indentation and blank lines

| Input | Outcome |
| --- | --- |
| A message indented with a tab and holding a blank line | The text is "first\n\nsecond" |
| A line that is not indented | The line is kept as text |
| A line holding a very long run of spaces followed by text | The text is kept as written and read without waiting |
| A very long run of blank lines followed by text | The blank lines stay in the text, which is read without waiting |
| A line ending with a non-breaking space, then spaces or tabs | The spaces and tabs are removed, the non-breaking space stays |

### Scenario S5 (refusal): A THREAD comment that is not a thread

| Input | Outcome |
| --- | --- |
| The comments "THREADS", "TODO THREAD", "THREAD" alone | None is a thread; THREADS and THREAD alone are ordinary comment chips, TODO THREAD is a TODO chip |
| "THREAD" with stray text before the first header | Not a thread |
| A header dated 2026-1-2 3:04 (another date format) | Not a thread |
| A THREAD comment inside a paragraph | A gray comment chip |

### Scenario S6 (boundary): A thread inside a tab item keeps its own source lines

- GIVEN a tab item that holds an inline thread comment from line 7 to line 12
- WHEN the document is rendered
- THEN the thread wrapper carries data-line 7 and data-end-line 12, so that the reply and the delete of the thread name those lines, and the tab panel stays one block

### Verification notes

- Method: test/core/render/commentMarkers.test.ts (`a THREAD comment is a green thread chip with one entry per message`, `a single-message thread chip shows only the author`, `a THREAD comment with CRLF line ends and trailing spaces renders the same`, `a THREAD without a valid message, or inside a paragraph, stays an ordinary comment`).
- Method: test/core/comments/inlineThread.test.ts (`a thread body is read as messages with author, date and text`, `CRLF line ends and trailing spaces or tabs do not change the messages`, `blank lines inside a message are kept, and a tab indent is accepted`, `what is not a thread is refused`).
- Method: test/core/preview/previewStyles.test.ts (`an inline thread is a green chip with a bubble, a green titled box, and goes with the gray chips`).
- Method: visual scenarios review-annotations/v11-inline-thread-light-900, v12-inline-thread-dark-900 and v13-inline-thread-cream-900 (v13 asserts only).
- Criteria: The wrapper carries data-okf-comment-kind thread and the chip label follows the number of messages; the hidden body holds one entry per message with author, date and text elements; the parsed messages equal the expected author, date and text; parseThreadBody returns undefined and the chip kind is comment for what is not a thread.
- Method: test/core/comments/inlineThread.test.ts (`trailing spaces and tabs and trailing blank lines go, a trailing non-breaking space and inner blank lines stay`, `a message line with a very long run of spaces is read without waiting`, `a message with a very long run of blank lines is read without waiting`, `removing trailing spaces, tabs and line breaks gives what the former expressions gave`).
- Method: test/core/render/cardsTabs.test.ts, unit test `a comment and a thread in a tab item keep their own source line range` (A thread inside a tab item keeps its own source lines).
- Detail: The inline form opens with <!-- THREAD.
- Detail: The number of messages follows the label in parentheses when there are several.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
<!-- okf:links:end -->
