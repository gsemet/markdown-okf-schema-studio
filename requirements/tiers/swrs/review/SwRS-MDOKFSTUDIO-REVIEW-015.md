---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-015
uuid: 55130de2-cc11-47c6-8ac0-30305b4c0217
title: The host writes a new comment into the document
description: When the host receives a create message from a preview of a saved
  document, Markdown OKF Studio SHALL write into the document an unresolved
  thread holding one comment, with ids and time chosen by the host, where the
  selection is, refusing with a reason and a warning, and changing nothing, what
  the document or its limits do not allow.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-TRUST-016
- SwRS-MDOKFSTUDIO-TRUST-011
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-079
scenarios:
- id: S1
  title: First comment on a text
- id: S2
  title: A new comment creates no review comments file
- id: S5
  title: Refusal reasons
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
- id: S14
  title: A diagram target in a message
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentJobs.ts
- src/core/comments/commentPassage.ts
- src/core/comments/commentStore.ts
- src/core/comments/diagramTarget.ts
- src/core/comments/inFilePlacement.ts
- src/core/comments/shownCode.ts
- src/core/comments/targetPlans.ts
- src/core/protocol/commentMessages.ts
- src/core/protocol/pageToHost.ts
- src/host-vscode/vscodeFileSystem.ts
- src/session/features/comments.ts
tested_in_files:
- test/core/comments/commentEditing.test.ts
- test/core/comments/inFilePlacement.test.ts
- test/core/comments/reviewReq.requirements.test.ts
- test/core/protocol/pageToHost.test.ts
- test/integration/commentWrite.test.ts
- test/security/renderDepth.test.ts
- test/session/codeTargetComments.test.ts
- test/session/documentComments.requirements.test.ts
- test/session/imageComments.test.ts
- test/session/reviewReqComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The host writes a new comment into the document

### Normative behavior

When the host receives a create message from a preview of a saved document, Markdown OKF Studio
SHALL write into the document an unresolved thread holding one comment, with ids and time chosen by
the host, where the selection is, refusing with a reason and a warning, and changing nothing, what
the document or its limits do not allow.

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

### Scenario S5 (refusal): Refusal reasons

When the host refuses a comment change, it answers the page ok false with the reason below and changes neither the document nor the comments file.

| Condition | Reason answered to the page |
| --- | --- |
| The document is not a saved file (an untitled document, a uri that does not start with file:) | "save the document first." |
| A Markdown edit is open in the preview | "Save or cancel the open Markdown edit before changing a thread." |
| The document holds 1000 threads | "the document holds too many threads." |
| The passage of a new comment changed, is in doubt, or the document changes at every attempt to write | a conflict with its alert (SwRS-MDOKFSTUDIO-REVIEW-084, S3) |
| The file is read-only in VS Code | "This file is read-only in VS Code." |
| The passage of a code target is not at its positions in the named code block | a conflict, "The document changed and this passage can no longer be found for sure. Your text is kept." |
| The element of a diagram target is not at its positions in a diagram of the block, written there or read from a file it names | a conflict, "The document changed and this passage can no longer be found for sure. Your text is kept." |
| No place keeps the page as it was with the markers | "The comment cannot be placed here.", as a conflict |
| A change of the comments file while it is open in an editor with unsaved changes | "{name} has unsaved changes in an editor; save or close it first." |
| A change that makes the serialized comments file larger than 2 MiB (the UTF-8 length above MAX_SIDECAR_BYTES) | "the comments file would become too large." |
| A change of a comments file that is not valid | "the comments file is not valid ({first problem}) and is left untouched." |
| A change of a comments file path that is itself a symbolic link (a dangling one included) | "the comments file is a symbolic link and is left untouched." |

### Scenario S7 (refusal): A refusal also shows a warning

- GIVEN a comments file with unsaved changes in an editor
- WHEN a reply to one of its threads is sent
- THEN the warning "Could not send the reply: {reason}" names the reason and the page is told the same reason
- AND the warning of a refused new comment starts with "Could not save the comment:"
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
- AND the create is refused as a conflict, "The document changed and this passage can no longer be found for sure. Your text is kept.", when the code block of that rank between the markers is missing or does not hold the passage at its positions, even when another code block holds the same text at the same positions

### Scenario S13 (boundary): A retarget message carries a target under the same rules

- GIVEN a previewCommentRetarget message
- WHEN it is validated
- THEN a code target is held to the rules of the target of a create message and a picture target to those of SwRS-MDOKFSTUDIO-REVIEW-063, and a target that a thread block cannot hold drops the message without an answer

### Scenario S14 (boundary): A diagram target in a message

| Diagram target of a create, a retarget, a box locate or the place a box locate answers | Outcome |
| --- | --- |
| a box, an arrow or a subgraph, with or without an id where the source writes none, that a thread block can hold (SwRS-MDOKFSTUDIO-REVIEW-087) | accepted |
| a target that a thread block cannot hold | the message is dropped |

### Verification notes

- Method: test/integration/commentWrite.test.ts (First comment on a text in a real window).
- Method: test/session/documentComments.requirements.test.ts (First comment on a text, A new comment creates no review comments file, the document refusal rows, the document that changes meanwhile, the older selection whose text is also somewhere else).
- Method: test/core/comments/commentEditing.test.ts, unit tests `T43: ids are a prefix and 8 hex characters` (First comment on a text), `T43: an invalid existing file is never overwritten, and a refusal does not stop the queue` (the invalid file row), `S-04: a comments file that is a symbolic link is refused and its target is never written` (the symbolic link row).
- Method: test/core/comments/reviewReq.requirements.test.ts, a change that makes the serialized file larger than 2 MiB is refused before the write (the 2 MiB row).
- Method: test/session/reviewReqComments.requirements.test.ts, a comment for a document that is not a file is refused with 'save the document first.' (the not-a-file row).
- Method: test/session/imageComments.test.ts (the malformed picture target of the invalid messages).
- Method: test/session/codeTargetComments.test.ts (a comment on a passage of a code block, its refusals and the rank counted over several blocks).
- Method: test/core/protocol/pageToHost.test.ts (unit test `T43: previewCommentCreate and previewCommentReply validate selection, id and body limits`: valid create message, invalid create messages, accepted limits).
- Method: test/core/protocol/pageToHost.test.ts (`CR 589: previewCommentRetarget validates the thread id and the code target`: the retarget message).
- Method: real window review-annotations/r04-thread-created (First comment on a text).
- Method: test/core/protocol/pageToHost.test.ts (a diagram target in a message) and test/session/diagramCreate.test.ts (a comment on an element and its refusals).
- Criteria: The ids match the stated forms; the text outside the markers and the thread block is unchanged; a refused change leaves the document text and the comments file byte for byte; the validator accepts the boundary values and refuses one more.
- Detail: The create message is dropped without an answer unless its selection is two ends, each with valid source lines, a rendered text of at most 200 000 characters and an offset inside that text, or a range of valid source lines, and its body has 1 to 10 000 characters.
- Detail: Any code target it carries must be one a thread block can hold (SwRS-MDOKFSTUDIO-REVIEW-057) and any picture target must be complete and within its limits (SwRS-MDOKFSTUDIO-REVIEW-069).
- Detail: The queue and the atomic write of the comments file are SwRS-MDOKFSTUDIO-REVIEW-079.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-013: the comment box that shows the answer of the host.
- SwRS-MDOKFSTUDIO-REVIEW-016: the author stored with the comment.
- SwRS-MDOKFSTUDIO-REVIEW-017: the other changes of a thread of the comments file.
- SwRS-MDOKFSTUDIO-REVIEW-046: where the markers and the thread block are written.
- SwRS-MDOKFSTUDIO-REVIEW-048: how a change of the document is applied and refused.
- SwRS-MDOKFSTUDIO-REVIEW-050: the setting off refuses every change.
- SwRS-MDOKFSTUDIO-REVIEW-084: the passage is followed when the document changed.
- SwRS-MDOKFSTUDIO-REVIEW-063: the validation of a retarget message.
- SwRS-MDOKFSTUDIO-REVIEW-091: the comment on an element of a diagram.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-003](../trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-079](SwRS-MDOKFSTUDIO-REVIEW-079.md): Changes of one comments file run in turn and are written in one step
<!-- okf:links:end -->
