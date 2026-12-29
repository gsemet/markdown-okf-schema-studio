---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-084
uuid: 695dd639-e20d-4bcf-a623-6d8e577796f9
title: A new comment follows its passage when the document changes
description: When the document changes after a comment box is opened, Markdown
  OKF Studio SHALL save the comment on the same passage only where that passage
  is still found without doubt, and otherwise refuse it as a conflict, changing
  nothing.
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
  title: A passage the outside changes did not touch is commented at its new place
- id: S2
  title: A passage is placed only where its place is certain
- id: S3
  title: A passage that changed or cannot be told apart is a conflict and nothing
    is written
- id: S4
  title: The host holds the text each box was opened on until the box closes
- id: S5
  title: A comment on an element of a diagram follows it or is refused
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentPassage.ts
- src/core/comments/diagramPassage.ts
- src/core/comments/followPassage.ts
- src/core/comments/imageComments.ts
- src/core/comments/inFileSource.ts
- src/core/comments/sameBlock.ts
- src/core/comments/shownCode.ts
- src/core/protocol/commentMessages.ts
- src/core/protocol/pageToHost.ts
- src/session/features/commentBoxes.ts
tested_in_files:
- test/core/comments/followPassage.test.ts
- test/core/protocol/hostToPage.test.ts
- test/core/protocol/pageToHost.test.ts
- test/host-web/webStudio.test.ts
- test/integration/commentDraftWindow.ts
- test/session/commentWorkerHosts.test.ts
- test/session/concurrentComments.test.ts
- test/session/diagramCreate.test.ts
- test/session/diagramFileComments.test.ts
- test/session/plantUmlComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A new comment follows its passage when the document changes

### Normative behavior

When the document changes after a comment box is opened, Markdown OKF Studio SHALL save the comment on the same passage only where that passage is still found without doubt, and otherwise refuse it as a conflict, changing nothing.

### Scenario S1 (nominal): A passage the outside changes did not touch is commented at its new place

- GIVEN a comment box opened on a passage, and a document changed before Save
- WHEN the reader presses Save
- THEN the thread is written on the same passage of the current text, and the outside change stays

| Outside change | Outcome |
| --- | --- |
| A reply added to another thread, above or below the passage | Saved, both kept |
| Lines added above, or the section moved as a whole | Saved at the new place |
| Two changes, one on each side of the passage | Saved |
| A whole block, or a picture, moved | Saved |
| Another line of the code block of a commented passage of code changed, or a line added above it in the block | Saved on the same passage, at its new positions |
| A table cell "Yes" among ten, in rows with unique text, and a change elsewhere | Saved on the right cell |

### Scenario S2 (boundary): A passage is placed only where its place is certain

| The current text | Outcome |
| --- | --- |
| The passage is in a run of lines equal in both texts, with a line found once in each text above and below it | Followed, even when its text is elsewhere too |
| Another word of the same paragraph, list item or table row, or another line of the same code block, changed, the source of the passage is exactly once in both texts between the nearest unchanged unique lines, and the block and the passage's sentence, cell or lines keep other words | Followed |
| Lines inserted right above or below the paragraph edited that way | Followed |
| The passage was removed, and the next or previous paragraph, another list item, table row, code line or code block holds its words once | Not followed, a conflict |
| The passage was removed and written elsewhere in its paragraph, or in another paragraph written in its place | Not followed, a conflict |
| The paragraph, list item, heading, sentence, table cell or line of code of the passage was replaced, keeping none of its other words, markup and common words aside | Not followed, a conflict |
| A paragraph or a list item holds no other word than markup or common ones, and another of its words changed | Not certain, a conflict |
| The row of the passage was written with another first cell, or the passage is in another cell | Not followed, a conflict |
| The paragraph of the passage and a line next to it both changed, or most of the other words of the paragraph changed | Not certain, a conflict |
| Only the line endings changed | Followed |
| Identical rows with one added or removed and no unique line between them | Not certain, a conflict |
| A changed line that now holds the passage twice, or a range outside the text | Not certain, a conflict |
| A passage of code whose block holds a twin and whose run of lines broke | Not certain, a conflict |

### Scenario S3 (refusal): A passage that changed or cannot be told apart is a conflict and nothing is written

When the host refuses a new comment because of the content of the document, it answers ok false with conflict true and the alert below, warns, and leaves the document byte for byte.

| Case | Alert |
| --- | --- |
| The passage changed, was removed, or was removed and written elsewhere | "This passage changed while you were writing. Your text is kept." |
| The place of the passage is not certain; the host no longer holds the old text and today's rule refuses; a check of the planner fails; the document changes at every attempt to write | "The document changed and this passage can no longer be found for sure. Your text is kept." |
| No marker can be placed on the passage | "The comment cannot be placed here." |

- AND a comment that the rule for an older render accepts (its exact text found at its lines and nowhere else) is still saved

### Scenario S4 (boundary): The host holds the text each box was opened on until the box closes

| Given | When | Then |
| --- | --- | --- |
| A box open while the document changes several times | Save | The passage is followed from the text of the render the box was opened on |
| A box hidden, or closed and reopened by a reload of the preview | Save | The same text is used |
| A box saved, discarded or folded | It closes | Its text is released |
| A box the host does not know (dropped as the oldest of too many, or after a window reload) | Save | The comment is accepted only by the rule for an older render, else it is a conflict |

### Scenario S5 (boundary): A comment on an element of a diagram follows it or is refused

The source text of the element is followed as a passage of code (S1 to S3), in the document or, for a diagram kept in a file, in the text of the file, and the element found there must still have the id, or the two ends, it was picked with.

| Change while the box is open | Outcome |
| --- | --- |
| lines added above, another line of the diagram changed, a line added in the diagram, a diagram added above in the same block | saved on the same element, at its new place |
| the text of the element changed, only its id renamed, an end of an arrow with or without a label changed, the diagram removed | a conflict, "This passage changed while you were writing. Your text is kept.", and nothing is written |
| the diagram file changed and its element moved, the block that names the file moved too or not | saved on the same element, at its new place in the file |
| the text, the id or an end of the element changed in the diagram file, or the file can no longer be read | a conflict, and nothing is written |

Save makes no search by the text of the element elsewhere.

### Verification notes

- Method: test/core/comments/followPassage.test.ts (the rule of the place, on the pure module).
- Method: test/session/concurrentComments.test.ts (the host saves, follows or refuses; the text of a box is kept and released).
- Method: test/core/protocol/pageToHost.test.ts and test/core/protocol/hostToPage.test.ts (the box messages and the conflict field), test/host-web/webStudio.test.ts (a box open while the application calls setText).
- Method: test/integration/commentDraftWindow.ts (a real window, a file written by another program before Save).
- Method: test/session/diagramCreate.test.ts and test/session/diagramFileComments.test.ts (S5).
- Criteria: after each success one undo removes the comment only; after each refusal the document is unchanged.
- Detail: a block is edited around its passage when it is the same kind of block between the same lines (or with lines inserted on one side), no reading of the change keeps more words by writing the passage anew, and it keeps other words on their side of the passage: one at least, half of those it had and half of those it has now, or its whole text with two other words or more. Markup is no such word, nor, outside code, is a word of one or two characters or a common English or French one. The sentence that holds the passage, its table cell or its lines of code keep such words too when they changed; in a table row the passage keeps its cell, and the row its first cell; changed lines of code keep their place among the lines. A picture alone needs no other word. Comment markers and thread blocks are not compared (src/core/comments/sameBlock.ts).
- Detail: the host keeps at most 32 boxes and the texts of the last 4 renders.
- Detail: the alerts are the constants of src/core/protocol/commentMessages.ts.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-015: the create message and the other refusals of a new comment.
- SwRS-MDOKFSTUDIO-REVIEW-048: the write of the document, planned again when the text moves.
- SwRS-MDOKFSTUDIO-REVIEW-085: what the page does with a conflict.
- SwRS-MDOKFSTUDIO-REVIEW-051: the time budgets of a comment save.
- SwRS-MDOKFSTUDIO-REVIEW-091: the comment on an element of a diagram.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
