---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-054
uuid: 55130de2-cc11-47c6-8ac0-30305b4c0217
title: "The host writes a new comment into the document, runs changes of the comments
  file one after another and drops a malformed create message"
description: "When the host receives a create message from a preview of a saved document,
  the extension SHALL write into the document a thread that is not resolved and holds
  one comment, with thread and comment ids and the time chosen by the host, where
  the sent selection is, refusing with a reason and a warning, and changing nothing,
  what the document or its limits do not allow; it SHALL run the changes of one review
  comments file one after another on its latest content, writing through a temporary
  file renamed onto it and never into a comments file that is a symbolic link; and
  a create message is dropped without an answer unless its selection is either two
  ends, each with valid source lines, a rendered text of at most 200 000 characters
  and an offset inside that text, or a range of valid source lines, and its body has
  1 to 10 000 characters, and any code target it carries is one a thread block can
  hold."
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-005
- SwRS-MDOKFSTUDIO-TRUST-065
- SwRS-MDOKFSTUDIO-TRUST-090
- SwRS-MDOKFSTUDIO-TRUST-052
scenarios:
- id: S1
  title: First comment on a text
- id: S2
  title: A new comment creates no review comments file
- id: S3
  title: Changes of one file run one after another
- id: S4
  title: A refused change does not stop the queue
- id: S5
  title: Refusal reasons
- id: S6
  title: A write replaces the file in one step
- id: S7
  title: A refusal also shows a warning
- id: S8
  title: The change is written once the cause is gone
- id: S9
  title: Valid create message
- id: S10
  title: Invalid create messages
- id: S11
  title: Accepted limits of a create message
- id: S12
  title: A code block rank counted over several blocks
- id: S13
  title: A retarget message carries a target under the same rules
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentStore.ts
- src/core/comments/inFilePlacement.ts
- src/core/comments/shownCode.ts
- src/core/protocol/pageToHost.ts
- src/host-vscode/vscodeHost.ts
- src/session/features/comments.ts
- src/session/features/documentComments.ts
tested_in_files:
- test/core/comments/commentEditing.test.ts
- test/core/comments/inFilePlacement.test.ts
- test/core/comments/reviewReq.requirements.test.ts
- test/core/protocol/pageToHost.test.ts
- test/host-vscode/fileRename.test.ts
- test/integration/commentWrite.test.ts
- test/node-services/nodeServices.test.ts
- test/session/codeTargetComments.test.ts
- test/session/documentComments.requirements.test.ts
- test/session/imageComments.test.ts
- test/session/reviewReqComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-REVIEW-069
---

## The host writes a new comment into the document, runs changes of the comments file one after another and drops a malformed create message

### Normative behavior

When the host receives a create message from a preview of a saved document, the extension SHALL write into the document a thread that is not resolved and holds one comment, with thread and comment ids and the time chosen by the host, where the sent selection is, refusing with a reason and a warning, and changing nothing, what the document or its limits do not allow; it SHALL run the changes of one review comments file one after another on its latest content, writing through a temporary file renamed onto it and never into a comments file that is a symbolic link; and a create message is dropped without an answer unless its selection is either two ends, each with valid source lines, a rendered text of at most 200 000 characters and an offset inside that text, or a range of valid source lines, and its body has 1 to 10 000 characters, and any code target it carries is one a thread block can hold (SwRS-MDOKFSTUDIO-REVIEW-237), and any picture target it carries is complete and within its limits (SwRS-MDOKFSTUDIO-REVIEW-249).

### Scenario S1 (nominal): First comment on a text

- GIVEN a preview of notes.md and a create message with a selection of a word and the body "First remark"
- WHEN the host handles it
- THEN the document holds the two markers around the word and a thread block that is not resolved, with an id of the form t_ and 8 hex characters and one comment with an id of the form c_ and 8 hex characters and an ISO creation time
- AND the earlier threads of the document are unchanged
- AND the document is left unsaved

### Scenario S2 (nominal): A new comment creates no review comments file

| Input | Outcome |
| --- | --- |
| notes.md with no comments file and a comment is saved | no comments file is created |
| A comments file next to notes.md and a comment is saved | the file is unchanged |

### Scenario S3 (nominal): Changes of one file run one after another

| Input | Outcome |
| --- | --- |
| Two changes of one comments file queued at the same moment | The file holds the result of both |
| A removal and a rename of the file queued together | The same per-file queue runs them, each on the latest file |
| A document that changes between the plan of a new comment and its edit | The comment is refused with "The document changed meanwhile. Try again." |

### Scenario S4 (refusal): A refused change does not stop the queue

- GIVEN a refused change followed by a valid one for the same comments file
- WHEN both are handled
- THEN the valid change is written

### Scenario S5 (refusal): Refusal reasons

When the host refuses a comment change, it answers the page ok false with the reason below and changes neither the document nor the comments file.

| Condition | Reason answered to the page |
| --- | --- |
| The document is not a saved file (an untitled document, a uri that does not start with file:) | "save the document first." |
| A Markdown edit is open in the preview | "Save or cancel the open Markdown edit before changing a thread." |
| The document holds 1000 threads | "the document holds too many threads." |
| The selected text of an older render is not found at the sent lines or renders at more than one place of the document, a selection of whole blocks of an older render, or the document changes while the change is planned | "The document changed meanwhile. Try again." |
| The file is read-only in VS Code | "This file is read-only in VS Code." |
| The passage of a code target is not at its positions in the named code block | "The document changed meanwhile. Try again." |
| No place keeps the page as it was with the markers | "The comment cannot be placed here." |
| A change of the comments file while it is open in an editor with unsaved changes | "{name} has unsaved changes in an editor; save or close it first." |
| A change that makes the serialized comments file larger than 2 MiB (the UTF-8 length above MAX_SIDECAR_BYTES) | "the comments file would become too large." |
| A change of a comments file that is not valid | "the comments file is not valid ({first problem}) and is left untouched." |
| A change of a comments file path that is itself a symbolic link (a dangling one included) | "the comments file is a symbolic link and is left untouched." |

### Scenario S6 (nominal): A write replaces the file in one step

- GIVEN a valid change to a comments file that is not a symbolic link
- WHEN the host writes it
- THEN the text is written to a temporary file in the same folder and renamed onto the comments file
- AND a failed write or rename removes the temporary file and leaves the comments file as it was

### Scenario S7 (refusal): A refusal also shows a warning

- GIVEN a comments file with unsaved changes in an editor
- WHEN a reply to one of its threads is sent
- THEN the warning "The comment was not saved: {reason}" names the reason and the page is told the same reason
- AND WHEN a comment is saved normally, THEN no warning is shown

### Scenario S8 (boundary): The change is written once the cause is gone

| Input | Outcome |
| --- | --- |
| The same comments file saved or closed in its editor, and the reply sent again | The change is made |
| The open Markdown edit saved or cancelled, and a comment is saved | The comment is written |
| A preview of a saved file, and a comment is created | The comment is written |

### Scenario S9 (nominal): Valid create message

- GIVEN a previewCommentCreate message with a body of 1 character and a selection of two ends on line 3, or a selection of the whole lines 3 to 4
- WHEN the message is validated
- THEN it is accepted

### Scenario S10 (refusal): Invalid create messages

| Input | Outcome |
| --- | --- |
| No selection, or a selection of another kind | dropped without an answer and nothing is written |
| An end or a line range with line 0 | dropped without an answer and nothing is written |
| An end or a line range with endLine before line | dropped without an answer and nothing is written |
| A selection whose second end ends before the first line of the first end | dropped without an answer and nothing is written |
| An end with a text of 200 001 characters | dropped without an answer and nothing is written |
| An offset below 0 or after the end of the text | dropped without an answer and nothing is written |
| A body of 0 characters | dropped without an answer and nothing is written |
| A body of 10 001 characters | dropped without an answer and nothing is written |
| A code target that a thread block cannot hold | dropped without an answer and nothing is written |
| A picture target with a missing or out-of-range field, or with no frame or more than 20 | dropped without an answer and nothing is written |

### Scenario S11 (boundary): Accepted limits of a create message

| Input | Outcome |
| --- | --- |
| An end with a text of 200 000 characters and an offset at its end | accepted |
| A body of 1 character, a body of 10 000 characters | accepted |

### Scenario S12 (boundary): A code block rank counted over several blocks

- GIVEN a page that shows the code of several source blocks in one element (raw HTML holding Markdown, a `+++` section) and a create message whose target counts its rank in that element
- WHEN the host places the markers
- THEN the rank written is the sent rank less the number of code blocks that element holds before the start marker
- AND the create is refused with "The document changed meanwhile. Try again." when the code block of that rank between the markers is missing or does not hold the passage at its positions, even when another code block holds the same text at the same positions

### Scenario S13 (boundary): A retarget message carries a target under the same rules

- GIVEN a previewCommentRetarget message
- WHEN it is validated
- THEN a code target is held to the rules of the target of a create message and a picture target to those of SwRS-MDOKFSTUDIO-REVIEW-243, and a target that a thread block cannot hold drops the message without an answer

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-044: the comment box that shows the answer of the host.
- SwRS-MDOKFSTUDIO-REVIEW-065: the author stored with the comment.
- SwRS-MDOKFSTUDIO-REVIEW-074: the other changes of a thread of the comments file.
- SwRS-MDOKFSTUDIO-REVIEW-226: where the markers and the thread block are written.
- SwRS-MDOKFSTUDIO-REVIEW-228: how a change of the document is applied and refused.
- SwRS-MDOKFSTUDIO-REVIEW-230: the setting off refuses every change.
- SwRS-MDOKFSTUDIO-REVIEW-243: the validation of a retarget message.

### Verification notes

- Method: test/session/documentComments.requirements.test.ts (First comment on a text, A new comment creates no review comments file, the document refusal rows, the document that changes meanwhile, the older selection whose text is also somewhere else).
- Method: test/core/comments/commentEditing.test.ts, unit tests `T43: ids are a prefix and 8 hex characters` (First comment on a text), `T43: two quick creates never lose one (per-file queue: read latest, apply, write)`, `T43: a create and a reply queued together both land` and `T44: resolve and delete go through the same per-file queue as create` (Changes of one file run one after another), `T43: an invalid existing file is never overwritten, and a refusal does not stop the queue` (A refused change does not stop the queue, the invalid file row), `S-04: a comments file that is a symbolic link is refused and its target is never written` and `S-04: a write goes to a temporary file and is renamed onto the comments file; a failed rename leaves no temporary file` (the symbolic link row, A write replaces the file in one step).
- Method: test/core/comments/reviewReq.requirements.test.ts, a change that makes the serialized file larger than 2 MiB is refused before the write (the 2 MiB row).
- Method: test/session/reviewReqComments.requirements.test.ts, a comment for a document that is not a file is refused with 'save the document first.' (the not-a-file row).
- Method: test/node-services/nodeServices.test.ts, `the Node file system reports a link itself, a dangling one included, and not a missing path`.
- Method: test/integration/commentWrite.test.ts (First comment on a text in a real window).
- Method: test/session/imageComments.test.ts (the malformed picture target of the invalid messages).
- Method: test/session/codeTargetComments.test.ts (a comment on a passage of a code block, its refusals and the rank counted over several blocks).
- Method: test/core/protocol/pageToHost.test.ts (unit test `T43: previewCommentCreate and previewCommentReply validate selection, id and body limits`: valid create message, invalid create messages, accepted limits).
- Method: test/core/protocol/pageToHost.test.ts (`CR 589: previewCommentRetarget validates the thread id and the code target`: the retarget message).
- Method: real window review-annotations/r04-thread-created (First comment on a text).
- Criteria: The ids match the stated forms; the text outside the markers and the thread block is unchanged; a refused change leaves the document text and the comments file byte for byte; the validator accepts the boundary values and refuses one more.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-005](../trust-security/SwRS-MDOKFSTUDIO-TRUST-005.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-065](../trust-security/SwRS-MDOKFSTUDIO-TRUST-065.md): A page message is matched to the shown render or document by the gate of its type
  - [SwRS-MDOKFSTUDIO-TRUST-090](../trust-security/SwRS-MDOKFSTUDIO-TRUST-090.md): Every page request is answered once by its id and result type, or ends with a readable error
  - [SwRS-MDOKFSTUDIO-TRUST-052](../trust-security/SwRS-MDOKFSTUDIO-TRUST-052.md): Every page message has a registered type and a valid envelope before any handler runs
- Supersedes:
  - [SwRS-MDOKFSTUDIO-REVIEW-069](SwRS-MDOKFSTUDIO-REVIEW-069.md): A comment create message needs a valid anchor and a bounded body
<!-- okf:links:end -->
