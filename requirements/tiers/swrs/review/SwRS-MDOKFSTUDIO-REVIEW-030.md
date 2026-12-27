---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-030
uuid: d495f720-7053-41af-870d-fe7acd7bbd50
title: An open inline thread offers Reply and Delete thread
description: When a preview shows an inline thread, the page SHALL add once to
  the body of the thread a reply text area, a Reply button and a Delete thread
  button, and send a reply or a deletion of the thread to the host with its
  source lines.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-005
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-001
- SwRS-MDOKFSTUDIO-TRUST-016
- SwRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: Controls added once
- id: S2
  title: Page without controls
- id: S3
  title: Reply sends the trimmed text and the source lines
- id: S4
  title: Delete thread asks without confirmation
- id: S5
  title: Nothing is sent
- id: S6
  title: The host refuses the change
- id: S7
  title: Undo and redo keys act on the text of the reply box
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/inlineThread.ts
tested_in_files:
- test/integration/inlineThread.test.ts
- test/page/modules/inlineThread.test.ts
- test/page/ownScroll.test.ts
default_owner_email: gaetan@xeberon.net
---

## An open inline thread offers Reply and Delete thread

### Normative behavior

When a preview shows an inline thread, the page SHALL add once to the body of the thread a reply
text area, a Reply button and a Delete thread button, and send a reply or a deletion of the thread
to the host with its source lines.

### Scenario S1 (nominal): Controls added once

- GIVEN a thread and the content applied twice
- WHEN the page runs the controls
- THEN the thread holds one set of controls (one element with data-okf-thread-actions in its body)

### Scenario S2 (refusal): Page without controls

- GIVEN a page whose host gave the controls disabled (the module is installed with controls off, as in a test host)
- WHEN the thread is shown
- THEN the messages show and no control is added; see SwRS-MDOKFSTUDIO-TRUST-001

### Scenario S3 (nominal): Reply sends the trimmed text and the source lines

- GIVEN a reply box holding "  Thanks  " in a thread on lines 5 to 8
- WHEN the writer presses Reply, or Cmd+Enter or Ctrl+Enter in the box
- THEN the host is asked for a reply with the lines 5 and 8 and the text Thanks, the controls are disabled until the answer and the box is emptied on success; the keys typed in the box never reach the page

### Scenario S4 (nominal): Delete thread asks without confirmation

- GIVEN a thread on lines 5 to 8
- WHEN the writer presses Delete thread
- THEN the host is asked to delete lines 5 to 8 with no text and no question is shown; the writer undoes the deletion in the editor in one undo step

### Scenario S5 (refusal): Nothing is sent

| Input | Outcome |
| --- | --- |
| Reply with an empty reply box | No request is sent, the message "Write a reply first." appears and the box takes the focus |
| Reply with a box holding only spaces | The same |
| Reply or Delete thread on a thread element without valid source lines (no data-line) | No request is sent and the status line says "The thread has no source position. Refresh the preview." |
| Reply or Delete thread while a block or frontmatter editor is open | No request is sent and the status line holds the reason of the open edit, see SwRS-MDOKFSTUDIO-EDIT-009 |

### Scenario S6 (refusal): The host refuses the change

The answer is matched to the request, see SwRS-MDOKFSTUDIO-TRUST-016.

| Input | Outcome |
| --- | --- |
| The host answers a reply or a delete with ok false and a reason | The typed text stays and the reason is shown in the status line next to the buttons |
| The host answers with ok false and no reason | The status line reads "The change was not saved." |

### Scenario S7 (nominal): Undo and redo keys act on the text of the reply box

- GIVEN the reply box of an inline thread with typed text
- WHEN the writer presses Cmd+Z (macOS) or Ctrl+Z, or Cmd+Shift+Z, Ctrl+Shift+Z or Ctrl+Y
- THEN the page cancels the key, stops it at the box and applies one native undo or redo to the text of the box; no reply is sent and the document is not undone; the shared rule is SwRS-MDOKFSTUDIO-FM-028 scenario S10

### Verification notes

- Method: test/page/modules/inlineThread.test.ts (`an open thread gets a reply box and a Delete button once, and apply is idempotent`, `a page with the thread controls off shows the messages without controls` (the module with its controls off), `Reply sends the trimmed text with the source lines and clears the box on success`, `Cmd or Ctrl+Enter in the box replies, and keys in the box never reach the page`, `Delete thread asks the host with the source lines only`, `an empty reply is not sent, and a refusal keeps the text and says why`, `an open edit blocks the change with its reason, and a thread without lines is not sent`). The default text "The change was not saved." is asserted by the refusal test.
- Method: test/integration/inlineThread.test.ts (Delete thread, assert "one undo should restore the thread").
- Method: visual scenario review-annotations/v11-inline-thread-light-900 (controls and reply).
- Criteria: The body holds exactly one element with data-okf-thread-actions in a page with controls and none in a page without; one request carries the lines and the trimmed text and the controls are re-enabled by the answer; one delete request with the lines and no text is posted; no request is posted and the status line holds the message in the refusal cases; the status line holds the reason and the text area keeps its value.
- Method: test/page/modules/inlineThread.test.ts (CR 618: undo and redo keys in the inline reply box run one native command and stay in the box).
- Method: test/page/ownScroll.test.ts (scenario 5, Reply with an empty box in the frame of a height change: the box that takes the focus stays in view).
- Detail: The text area is labelled Reply to this thread with the placeholder Reply; the Delete thread button is titled Delete the whole thread from the document.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-031: the host appends the reply inside the thread comment.
- SwRS-MDOKFSTUDIO-REVIEW-032: the host removes the whole lines of a deleted thread.
- SwRS-MDOKFSTUDIO-REVIEW-018: a review thread's Delete asks first, unlike Delete thread of an inline thread.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-001](../trust/SwRS-MDOKFSTUDIO-TRUST-001.md): A document stays editable in any workspace; only its reads narrow
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
<!-- okf:links:end -->
