---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-049
uuid: 6ebb42aa-611d-4ece-8698-7cddbbedd451
title: A comments-file thread moves into the document on its first action
description: When the host handles the first reply, resolve or reopen of a
  thread read from a comments file, Markdown OKF Studio SHALL write the thread
  with that change into the open document and remove it from the file only once
  that edit is applied, and remove a deleted thread from the file only.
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
  title: A reply moves the thread into the document
- id: S2
  title: Resolve or reopen moves the thread
- id: S3
  title: Delete removes the thread from the file only
- id: S4
  title: Orphaned threads, the last thread and unusable IDs
- id: S5
  title: The removal from the file fails
- id: S6
  title: A refused move leaves the file unchanged
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileMove.ts
- src/session/features/comments.ts
tested_in_files:
- test/core/comments/inFilePlacement.test.ts
- test/integration/commentWrite.test.ts
- test/session/commentFailureMessages.test.ts
- test/session/documentComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## A comments-file thread moves into the document on its first action

### Normative behavior

When the host handles the first reply, resolve or reopen of a thread read from a comments file,
Markdown OKF Studio SHALL write the thread with that change into the open document and remove it
from the file only once that edit is applied, and remove a deleted thread from the file only.

### Scenario S1 (nominal): A reply moves the thread into the document

- GIVEN a thread of a comments file whose quote is in the document
- WHEN the host handles a reply to it
- THEN the document gains markers around that passage, placed as a new comment on it is (SwRS-MDOKFSTUDIO-REVIEW-046, S1), and a thread block with every message of the thread and the reply, as one edit
- AND only once that edit is applied is the thread removed from the comments file, through its per-file queue

### Scenario S2 (nominal): Resolve or reopen moves the thread

| Action | Thread written into the document |
| --- | --- |
| Resolve | With every message, resolved |
| Reopen | With every message, not resolved |

### Scenario S3 (nominal): Delete removes the thread from the file only

- GIVEN a thread of a comments file
- WHEN the host handles a delete for it
- THEN it is removed from the comments file and the document is unchanged

### Scenario S4 (boundary): Orphaned threads, the last thread and unusable IDs

| Input | Outcome |
| --- | --- |
| A thread whose quote is not found | Its thread block is appended at the end of the document without markers, so it stays orphaned with "both markers are missing" |
| A quote found more than once or in a way that cannot be told apart | The markers surround the whole block of the anchor |
| The last thread of the file leaves | The file stays, with an empty list |
| An ID the document already uses, or outside the ID form | The thread takes a new ID |

### Scenario S5 (failure): The removal from the file fails

- GIVEN a move whose document edit is applied and whose removal from the comments file fails
- WHEN the host finishes the action
- THEN the thread stays in the document, which the page shows, and the entry stays in the file
- AND a warning says the entry is left in the comments file, with the short reason of SwRS-MDOKFSTUDIO-REVIEW-048 (S9), never the raw error

### Scenario S6 (refusal): A refused move leaves the file unchanged

| Condition | Outcome |
| --- | --- |
| The document edit is refused | The reason is answered and the comments file is unchanged |
| The comments file has unsaved changes in an editor, is not valid or is a symbolic link | Refused before the document changes |
| The found passage can take no markers | Refused and both files are unchanged |

### Verification notes

- Method: test/session/documentComments.requirements.test.ts, test/session/commentFailureMessages.test.ts, test/core/comments/inFilePlacement.test.ts and test/integration/commentWrite.test.ts.
- Criteria: After each action the document and the comments file hold what its row says, and the document edit comes before the removal.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-079: the per-file queue and the writes of the comments file.
- SwRS-MDOKFSTUDIO-REVIEW-048: the document edit and its refusals.
- SwRS-MDOKFSTUDIO-REVIEW-017: the messages for these actions.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
