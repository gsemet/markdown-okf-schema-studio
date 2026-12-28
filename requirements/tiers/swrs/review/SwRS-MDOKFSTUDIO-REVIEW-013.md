---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-013
uuid: e9332166-f796-4629-9afe-08cbdfbdf596
title: A comment editor sends its text on Save and keeps it until accepted
description: When a reader writes a comment in the comment box or a reply in the
  reply box of a thread popover, the page SHALL send the typed text to the host
  only on Save, Reply or the send shortcut with a non-blank text, and keep the
  box and its text until the host answers that the text is saved.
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
- SwRS-MDOKFSTUDIO-TRUST-016
- SwRS-MDOKFSTUDIO-TRUST-001
- SwRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: Box content
- id: S2
  title: Save or Cmd/Ctrl+Enter sends the comment
- id: S3
  title: Empty or blank text is not sent
- id: S4
  title: Escape or Cancel closes the box
- id: S5
  title: Keys typed in the box stay in the box
- id: S6
  title: A saved comment closes the box
- id: S7
  title: A refused comment keeps the box and its text
- id: S8
  title: No answer from the host after 15 seconds
- id: S9
  title: "A blank comment is answered as empty, a longer one is dropped"
- id: S10
  title: "Reply box: the popover of a preview ends with the reply box"
- id: S11
  title: "Reply box: none without a reply hook"
- id: S12
  title: "Reply box: Reply sends the thread id and the trimmed text"
- id: S13
  title: "Reply box: keys typed in the box stay in the box"
- id: S14
  title: "Reply box: length of the reply"
- id: S15
  title: "Reply box: a reply accepted by the host empties the box"
- id: S16
  title: "Reply box: a reply the host does not accept keeps its text"
- id: S17
  title: Undo and redo keys act on the text of the box
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/commentCompose.ts
- src/page/modules/commentPopoverView.ts
- src/session/features/comments.ts
tested_in_files:
- test/core/comments/commentEditing.test.ts
- test/core/protocol/pageToHost.test.ts
- test/page/modules/commentCompose.test.ts
- test/page/modules/commentThreads.test.ts
- test/session/documentComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A comment editor sends its text on Save and keeps it until accepted

### Normative behavior

When a reader writes a comment in the comment box or a reply in the reply box of a thread popover,
the page SHALL send the typed text to the host only on Save, Reply or the send shortcut with a
non-blank text, and keep the box and its text until the host answers that the text is saved.

### Scenario S1 (nominal): Box content

When the comment box opens, the page shows a dialog named New comment holding the quoted text, a text area labelled Comment with the placeholder Write a comment and a limit of 10 000 characters, and Save and Cancel buttons.

| Input | Outcome |
| --- | --- |
| A selection of the words "second paragraph" and the box opens | The dialog shows those words, an empty text area with the focus, Save and Cancel |
| A selection whose text looks like HTML and the box opens | The quote and the typed text are set as text, never as markup |

### Scenario S2 (nominal): Save or Cmd/Ctrl+Enter sends the comment

- GIVEN a box holding the text "Why?"
- WHEN the reader presses Save, or presses Cmd+Enter or Ctrl+Enter in the box
- THEN a create message with the anchor of the selection and the body Why? is sent, exactly one per save, and Save is disabled until the host answers

### Scenario S3 (refusal): Empty or blank text is not sent

- GIVEN an empty box, or a box holding only spaces
- WHEN the reader presses Save, or presses Cmd+Enter
- THEN no message is sent and the box stays open

### Scenario S4 (nominal): Escape or Cancel closes the box

| Input | Outcome |
| --- | --- |
| An open box with no text and the reader presses Escape, wherever the focus is | The box closes and nothing is sent |
| An open box with typed text and the reader presses Escape | The box asks Discard or Keep editing and nothing is sent (SwRS-MDOKFSTUDIO-REVIEW-038) |
| An open box and the reader presses Cancel | The box closes, nothing is sent, and the selection state is looked at again; a box that was in a conflict first asks "Discard this comment?" (SwRS-MDOKFSTUDIO-REVIEW-085) |

### Scenario S5 (boundary): Keys typed in the box stay in the box

| Input | Outcome |
| --- | --- |
| The reader types a letter that is also a shortcut in the open box | The letter goes to the text area, each key event is stopped, and no other key handler of the page acts |
| A key is pressed outside the box and it is not the comment chord | The event is left alone |

### Scenario S6 (nominal): A saved comment closes the box

| Input | Outcome |
| --- | --- |
| A box waiting for the host, and the host answers a create with ok true | The box closes and the text selection is cleared |
| An answer of another kind arrives | The answer is ignored and the box stays |
| An answer arrives with no save pending | The answer is ignored and the box stays |

### Scenario S7 (refusal): A refused comment keeps the box and its text

- GIVEN a box waiting for the host
- WHEN the host answers a create with ok false and the reason "the comments file is full."
- THEN the box and the text stay, an alert shows the reason as text (cut at 500 characters) and Save is enabled again

| Input | Outcome |
| --- | --- |
| The answer ok false has no reason | The alert reads "The comment was not saved." |
| The answer ok false has conflict true | Select again and Cancel replace Save and Cancel, and the text stays (SwRS-MDOKFSTUDIO-REVIEW-085) |

### Scenario S8 (refusal): No answer from the host after 15 seconds

- GIVEN a box waiting for the host
- WHEN 15 seconds pass without an answer
- THEN the alert reads "No answer from the editor. Your text is kept: try Save again.", the box and the text stay and Save is enabled
- AND WHEN the host answers ok true later, THEN the box closes

### Scenario S9 (refusal): A blank comment is answered as empty, a longer one is dropped

A create or reply message passes the protocol only when its body holds 1 to 10 000 characters. One with no character or more than 10 000 is dropped with no answer; one that is blank within that length reaches the host, which answers ok false. Nothing is written in either case.

| Input | Outcome |
| --- | --- |
| A create message with the body of three spaces | The page is told "the comment is empty or too long." and no thread is written |
| A reply message with the body of three spaces | The page is told "the reply is empty or too long." |
| A create or reply message with a body of 0 or of 10 001 characters | dropped without an answer |

### Scenario S10 (nominal): Reply box: the popover of a preview ends with the reply box

- GIVEN a preview and a thread
- WHEN its popover opens
- THEN the popover ends with the text area (aria-label "Reply to this thread", placeholder Reply, maxlength 10000) and the Reply button

### Scenario S11 (refusal): Reply box: none without a reply hook

- GIVEN a page whose host gave no reply hook (the runtime context carries commentsEnabled false, as in a test host)
- WHEN the popover opens
- THEN no reply box is shown

### Scenario S12 (nominal): Reply box: Reply sends the thread id and the trimmed text

- GIVEN a reply box holding "  Thanks  "
- WHEN the reader presses Reply, or presses Cmd+Enter or Ctrl+Enter in the box
- THEN one reply message with the thread id and the text Thanks is sent to the host

- GIVEN a reply box that is empty or holds only blanks
- WHEN the reader presses Reply, or presses Cmd+Enter or Ctrl+Enter in the box
- THEN nothing is sent (the body must not be empty)

### Scenario S13 (nominal): Reply box: keys typed in the box stay in the box

- GIVEN an open reply box
- WHEN the reader types a letter that is also a shortcut of the page
- THEN the letter goes to the text area, the key event is stopped (stopImmediatePropagation) and no other key handler of the page acts
- AND when the reader presses Cmd+Enter with text, the reply is sent and the event is stopped

### Scenario S14 (boundary): Reply box: length of the reply

| Input | Outcome |
| --- | --- |
| a reply of 10 000 characters | the reply is sent |
| a text of 10 001 characters forced into the box | nothing is sent (the text area also carries maxlength 10000) |

### Scenario S15 (nominal): Reply box: a reply accepted by the host empties the box

- GIVEN a reply waiting for the host
- WHEN the host answers ok true
- THEN the reply box is emptied of the text that was sent
- AND when the reader typed other text in the box after the reply was sent, the box keeps that new text (the box is cleared only when it still equals the sent text)

### Scenario S16 (refusal): Reply box: a reply the host does not accept keeps its text

| Input | Outcome |
| --- | --- |
| the host answers ok false with a reason | the text stays, the reason is shown as text in an alert of at most 500 characters and Reply works again |
| the host answers ok false without a reason | the text stays and the alert reads "The reply was not saved." |
| the host gives no answer within 15 seconds | the text stays, the message reads "No answer from the editor. Your text is kept: try Reply again." and Reply works again |
| the host answers ok true after that timeout | the box is emptied |

### Scenario S17 (nominal): Undo and redo keys act on the text of the box

- GIVEN the new comment box, or the reply box of a comment popover, with typed text
- WHEN the reader presses Cmd+Z (macOS) or Ctrl+Z, or Cmd+Shift+Z, Ctrl+Shift+Z or Ctrl+Y
- THEN the page cancels the key, stops it at the box and applies one native undo or redo to the text of the box; the box stays open, nothing is sent, the document is not undone, and a key pressed during an IME composition runs no command; the shared rule is SwRS-MDOKFSTUDIO-FM-028 scenario S10

### Verification notes

- Method: test/page/modules/commentCompose.test.ts, unit tests `T43: typing in the box is not seen by other key handlers, and the box text is data` (Box content, Keys typed in the box stay in the box), `T43: Escape cancels the box, Cmd/Ctrl+Enter saves, an empty body posts nothing` (Save or Cmd/Ctrl+Enter sends the comment, Empty or blank text is not sent, Escape on a blank box closes it), `T43 r2: results of other kinds, or without a pending save, are ignored` (A saved comment closes the box), `T43 r2: a refused save keeps the box and the text, shows the reason as text and allows a retry` (A refused comment), `an accepted comment clears the selection; a refusal without a reason says it was not saved` (the default text), `T43 r2: no answer in time keeps the text, says so, and a late ok still closes the box` (No answer from the host).
- Method: real window review-annotations/r04-thread-created (Box content, Save sends the comment, A saved comment closes the box).
- Method: test/core/comments/commentEditing.test.ts, unit test `T43: normalizeBody trims and enforces 1 to 10000 characters` (the trimming and length rule of A blank comment is answered as empty, a longer one is dropped); the handler answers are asserted by test/session/documentComments.requirements.test.ts `a blank or too long comment or reply is answered as empty and nothing is written`; the messages that pass or are dropped are asserted by test/core/protocol/pageToHost.test.ts `T43: previewCommentCreate and previewCommentReply validate selection, id and body limits`.
- Criteria: The dialog holds a textarea with maxlength 10000 and two buttons; the quote is set with textContent. Exactly one create message is posted per save and the post hook is not called for a trimmed empty body. stopImmediatePropagation is called for keydown inside the box only. The result handler returns true and closes only for a create answer while a save is pending. The error line has role alert and holds the reason cut at 500 characters. The no-answer message appears after ANSWER_TIMEOUT_MS = 15000 and a late answer closes the box. The placeholder is Write a comment and the textarea carries maxlength 10000. normalizeBody returns undefined for a blank body and the host answers with the reason, without a warning.
- Method: test/page/modules/commentThreads.test.ts, `T43: the popover has a reply box that posts the thread id and the trimmed body` (popover with a reply hook, Reply sends the trimmed text), `T43: no reply box without a reply hook (read-only previews)` (no hook), `T43: Cmd/Ctrl+Enter sends a reply and keys typed in the reply box stay there` (keyboard, keys stay in the box), `T43: a reply over 10000 characters is cut by the box and refused by the page` (length), `T43 r2: a refused reply keeps the text and shows the reason as text` (refusal with a reason; the default text "The reply was not saved." is not asserted), `T43 r2: no answer keeps the text, says so, and a late ok still empties the box` (timeout and late ok true).
- Method: real window review-annotations/r05-thread-reply (reply sent, immediate ok true empties the box).
- Method: test/page/modules/commentThreads.test.ts also checks that text typed after the send stays when the host accepts the reply.
- Criteria: The reply box exists only when the reply hook is installed; one reply message is posted with the trimmed body; the textarea value is unchanged after a refusal and empty after ok true; the message appears after 15000 ms.
- Method: test/page/modules/commentCompose.test.ts and test/page/modules/commentThreads.test.ts (CR 618: undo and redo keys in the new comment box and in the reply box run one native command and stay in the box).
- Detail: The send shortcut is Cmd+Enter or Ctrl+Enter.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-012: the Comment button and the keyboard shortcut open the box.
- SwRS-MDOKFSTUDIO-REVIEW-014: the anchor that the create message carries.
- SwRS-MDOKFSTUDIO-REVIEW-015: the host writes the comment and refuses it with the reasons shown here.
- SwRS-MDOKFSTUDIO-REVIEW-037: where the box sits and how it follows its text.
- SwRS-MDOKFSTUDIO-REVIEW-038: Escape and a press outside, and the Discard question.
- SwRS-MDOKFSTUDIO-REVIEW-085: the text kept through a conflict, a reload and hidden comments.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-003](../trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
  - [SwRS-MDOKFSTUDIO-TRUST-001](../trust/SwRS-MDOKFSTUDIO-TRUST-001.md): A document stays editable in any workspace; only its reads narrow
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
<!-- okf:links:end -->
