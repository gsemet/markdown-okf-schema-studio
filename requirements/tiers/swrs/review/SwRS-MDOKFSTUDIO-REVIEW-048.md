---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-048
uuid: cf1ccad1-b9f0-40eb-acf0-ada6b83f43b5
title: A comment action edits the open document as one undo step
description: When the host handles a create, reply, resolve, reopen, delete or
  retarget for a thread of the document, Markdown OKF Studio SHALL apply only
  its ranges as one undo step, unsaved and with no file written, refuse an
  action it cannot apply, and keep the preview where it is while the editor
  beside it scrolls to the write.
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
  title: A create leaves the document unsaved and creates no file
- id: S2
  title: Reply, resolve and reopen change only their ranges
- id: S3
  title: Delete removes the thread block and its markers
- id: S4
  title: Actions on an orphaned thread
- id: S5
  title: Refused actions
- id: S6
  title: The preview does not follow the editor scroll caused by a comment action
- id: S7
  title: A delete gives back the document written before the thread
- id: S8
  title: A document that changes while an action is applied is planned on again
- id: S9
  title: A file error is told as a short reason and logged raw
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentFailures.ts
- src/core/comments/inFileThreads.ts
- src/session/features/commentAnswers.ts
- src/session/features/documentComments.ts
tested_in_files:
- test/core/comments/consecutiveThreads.test.ts
- test/core/comments/inFileThreads.test.ts
- test/integration/commentDraftWindow.ts
- test/integration/commentWrite.test.ts
- test/integration/consecutiveComments.test.ts
- test/integration/reviewComments.test.ts
- test/session/codeTargetComments.test.ts
- test/session/commentFailureMessages.test.ts
- test/session/commentScrollGuard.requirements.test.ts
- test/session/concurrentComments.test.ts
- test/session/documentComments.requirements.test.ts
- test/session/imageComments.test.ts
- test/session/imageRetarget.test.ts
- test/session/retargetComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A comment action edits the open document as one undo step

### Normative behavior

When the host handles a create, reply, resolve, reopen, delete or retarget for a thread of the
document, Markdown OKF Studio SHALL apply only the ranges of that action to the open document as one
undo step, leave it unsaved and write no file, refuse with its reason an action it cannot apply, and
keep the preview where it is while the text editor beside it scrolls to the lines of the write, from
the start of the write until 750 ms after it settled.

### Scenario S1 (nominal): A create leaves the document unsaved and creates no file

- GIVEN a saved document with no user setting, and a create message for a passage of it
- WHEN the host handles it
- THEN the open document gains the two markers and the thread block in one undo step
- AND the document is unsaved, the file on disk is unchanged until a save, and no comments file is created
- AND one undo removes the whole comment, the target element of a passage of a code block or of a picture included

### Scenario S2 (nominal): Reply, resolve and reopen change only their ranges

| Action | Change of the document |
| --- | --- |
| Reply | One comment element before the closing `-->` of the thread block |
| Resolve | The header line of the thread block gains `resolved` |
| Reopen | The header line loses `resolved` |
| Retarget | The target element of the thread block is replaced, or added before its first comment; an image target keeps the text of every untouched frame |
| Retarget of a thread on text | The two markers move to the new passage and the thread block stays as it is (SwRS-MDOKFSTUDIO-REVIEW-083) |

Every other byte of the document stays as it was, and each action is one undo step.

### Scenario S3 (nominal): Delete removes the thread block and its markers

- GIVEN a thread of the document with block or inline markers
- WHEN the host handles a delete for it
- THEN the thread block and every marker of its ID are removed, a marker alone on its line with its line
- AND no other text changes

### Scenario S4 (boundary): Actions on an orphaned thread

| Orphan reason | Reply, resolve, reopen and delete |
| --- | --- |
| Markers missing, duplicated or out of order | Run on the reader's act; delete also removes every marker of the ID |
| "another thread block uses this ID" or "the thread block is not valid" | Refused with "Fix the thread block in the Markdown source first." and nothing changes |

A retarget of an orphaned thread is refused (SwRS-MDOKFSTUDIO-REVIEW-064).

### Scenario S5 (refusal): Refused actions

Each refusal answers the page ok false with the reason, shows the warning "Could not {action}: {reason}", changes nothing and writes nothing. The action is save the comment, send the reply, resolve the thread, reopen the thread, delete the thread or move the comment; the alert of the box or popover shows the reason alone.

| Condition | Reason |
| --- | --- |
| An untitled document | "save the document first." |
| A Markdown edit is open in the preview | "Save or cancel the open Markdown edit before changing a thread." |
| A reply, resolve, reopen or delete whose document changes at every attempt, or a retarget or a chip reply whose document changed | "The document changed meanwhile. Try again." |
| A create whose passage changed or is in doubt, a passage of code not at its positions and a picture whose address is not the one at its rank included | a conflict with its alert (SwRS-MDOKFSTUDIO-REVIEW-084, S3) |
| A file VS Code holds read-only | "This file is read-only in VS Code." |
| A reply to a thread of 200 comments | "A thread holds at most 200 comments." |
| A reply whose thread no longer exists | a conflict, "This thread was removed. Your reply was not sent." |
| A resolve, reopen or delete whose thread no longer exists | "the thread no longer exists." |

### Scenario S6 (boundary): The preview does not follow the editor scroll caused by a comment action

- GIVEN the text editor of the document beside the preview with scroll sync on
- WHEN a comment action (reply, resolve, reopen, delete, or the first action on a thread of a comments file, which moves it into the document) is applied to the document and the text editor reports a new visible range
- THEN the page receives no `sourceScroll` and does not move, from the start of the write until 750 ms after it settled
- AND after that window a scroll of the editor reaches the page again
- AND an action that writes nothing (a refusal, a move to the passage the thread holds) leaves that window as it was

### Scenario S7 (boundary): A delete gives back the document written before the thread

- GIVEN a document in which threads were created one after the other, or a document that an earlier version damaged by sharing a line between a thread block and a marker
- WHEN the host handles the delete of its threads, in any order
- THEN the text after the last delete is the text written before the first thread, byte for byte, with no extra blank line
- AND each delete changes no other thread

### Scenario S8 (boundary): A document that changes while an action is applied is planned on again

| Given | When | Then |
| --- | --- | --- |
| The text of the document moves between the plan and the apply of a create, reply, resolve, reopen or delete | The host applies it | It plans again on the new text, a thread found by its id, and writes it there |
| The text moves at every attempt | The last attempt fails | A new comment is a conflict (SwRS-MDOKFSTUDIO-REVIEW-084); the other actions are refused with "The document changed meanwhile. Try again." |
| A retarget, or a reply in a thread written as chips, on a document that changed | The host handles it | Refused with "The document changed meanwhile. Try again.", without a second attempt |

### Scenario S9 (failure): A file error is told as a short reason and logged raw

| Error | From the comments file | From another file (a picture, the document) |
| --- | --- | --- |
| Access denied (EACCES, EPERM, EROFS, NoPermissions) | "the comments file is read-only" | "a file could not be read" |
| File in use (EBUSY, Unavailable) | "the comments file is in use by another program" | "a file could not be read" |
| Disk full (ENOSPC) | "the disk is full" | "the disk is full" |
| Any other error | "an unexpected error occurred" | "an unexpected error occurred" |

- AND no warning or alert holds an error code or a path, and the log of the extension holds the raw error

### Verification notes

- Method: test/core/comments/consecutiveThreads.test.ts (S2 and S7: reply and resolve before the next create, actions on recovered threads, deletes in any order give back the original).
- Method: test/session/codeTargetComments.test.ts (a comment on a passage of a code block).
- Method: test/session/imageComments.test.ts (a comment on frames of a picture, one undo step, and its refusals).
- Method: test/session/imageRetarget.test.ts (a change of frames is one write in its own undo step).
- Method: test/session/retargetComments.test.ts (a retarget is one write in its own undo step, and its refusal for an orphaned thread).
- Method: test/session/commentScrollGuard.requirements.test.ts (the editor's scroll during and after a comment action posts no `sourceScroll`, and one after the window).
- Method: test/session/documentComments.requirements.test.ts, test/core/comments/inFileThreads.test.ts and test/integration/commentWrite.test.ts.
- Method: test/session/concurrentComments.test.ts (S8).
- Method: test/session/commentFailureMessages.test.ts (S9) and test/integration/commentDraftWindow.ts (a read-only comments file in a real window).
- Detail: an action is planned at most 3 times.
- Criteria: The buffer differs from the text before only in the ranges of the action, the file on disk is unchanged, and a refused action leaves both as they were.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-013: the comment box that keeps the typed text until the answer.
- SwRS-MDOKFSTUDIO-REVIEW-015: the create message and the limits of a new thread.
- SwRS-MDOKFSTUDIO-REVIEW-049: the same actions on a thread of a comments file.
- SwRS-MDOKFSTUDIO-REVIEW-064: the code target a retarget writes, and its refusals.
- SwRS-MDOKFSTUDIO-REVIEW-075: the image target a retarget writes, and its refusals.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
