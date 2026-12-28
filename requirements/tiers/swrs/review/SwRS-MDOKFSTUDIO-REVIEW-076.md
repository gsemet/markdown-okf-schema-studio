---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-076
uuid: f51879e3-ac43-4077-b049-7188f63c5f83
title: A thread-only comment action updates the shown page without a render
description: When a reviewer creates, replies to, resolves, reopens, moves into
  the document, retargets or deletes a review thread and the change to the
  document is thread-only, the host SHALL update the shown page in place, and
  otherwise, or when the page does not confirm
  within 30 seconds of the post, render the current text as before.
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
  title: A reply, a resolve or a reopen
- id: S2
  title: A create, a move or a retarget
- id: S3
  title: A delete
- id: S4
  title: Same page as a render
- id: S5
  title: The cases that render
- id: S6
  title: The page cannot apply the update, or does not confirm it
- id: S7
  title: The next request of the page is not stale
- id: S8
  title: A create, a move or a retarget under a conf.py with extensions
- id: S9
  title: A diagnostic on or below the first changed line
- id: S10
  title: The record of the host follows the action
- id: S11
  title: A page created again or a setting changed after an action shows the
    comment
- id: S12
  title: The record cannot follow the action
- id: S13
  title: The page answers after 3 seconds
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentJobs.ts
- src/core/comments/threadChangeLines.ts
- src/core/comments/threadChangeUpdate.ts
- src/core/comments/threadCreateChange.ts
- src/core/comments/threadHtmlLocate.ts
- src/core/comments/threadOnlyChange.ts
- src/core/protocol/commentMessages.ts
- src/core/protocol/hostToPage.ts
- src/core/protocol/pageToHost.ts
- src/core/protocol/pageToHostMessages.ts
- src/page/features/blockLayout.ts
- src/page/features/hostHandlers.ts
- src/page/features/scrollCore.ts
- src/page/features/threadChange.ts
- src/session/features/comments.ts
- src/session/features/documentComments.ts
- src/session/features/pageDocument.ts
- src/session/features/placementContext.ts
- src/session/features/plantUml.ts
- src/session/features/threadChanges.ts
- src/session/hostEvents.ts
- src/session/modeGate.ts
- src/session/pageMessages.ts
tested_in_files:
- test/core/comments/placementCheckCost.test.ts
- test/core/comments/threadChangeDiagnostics.test.ts
- test/core/comments/threadCreateChange.test.ts
- test/core/comments/threadOnlyChange.test.ts
- test/core/protocol/hostToPage.test.ts
- test/core/protocol/pageToHost.test.ts
- test/host-web/webStudio.test.ts
- test/page/pageMessages.test.ts
- test/page/threadChangeInChromium.test.ts
- test/page/threadCreateInChromium.test.ts
- test/session/threadChangeRecord.test.ts
- test/session/threadChangeSession.test.ts
default_owner_email: gaetan@xeberon.net
---

## A thread-only comment action updates the shown page without a render

### Normative behavior

When a reviewer creates, replies to, resolves, reopens, moves into the document, retargets or
deletes a review thread and the change to the document is thread-only, the host SHALL update the
shown page in place, and otherwise, or when the page does not confirm
within 30 seconds of the post, render the current text as before.

### Scenario S1 (nominal): A reply, a resolve or a reopen

- GIVEN a preview in any mode that shows a document with an in-file thread, its page ready, `preview.incrementalUpdates` and `preview.showComments` on, the panel visible and no render pending
- WHEN the reviewer replies to the thread, resolves it or reopens it
- THEN the document holds the new thread block, no render is queued and no content patch or page HTML is assigned, the page gets one `previewThreadChange` message that names the shown render, its new revision, the line map and the threads of the new text, and the stage of the preview holds the new text and revision

### Scenario S2 (nominal): A create, a move or a retarget

- GIVEN the same preview, and a selection of words, a heading, a table cell, an admonition line, a footnote, a block, a code block, a formula, a diagram or an element of a flowchart, a figure or a picture whose placement check found the place
- WHEN the reviewer saves a new thread on it, moves a thread of the comments file into the document, or retargets a thread to a code passage, a picture frame or an element of a diagram, or drags the start or the end of a thread on text to another character of its block
- THEN the thread is written, no render is queued and no content patch or page HTML is assigned, the page gets one `previewThreadChange` message whose update adds the thread's two marker elements (named by thread id, side and element, with the block and the offset or the place before or after the block) and moves the lines below (for the edges of a thread on text: the two marker elements of the thread go to their new places, with the highlight following), and the same page as a render of the new text is shown

### Scenario S3 (nominal): A delete

- GIVEN the same preview and a thread whose two markers and block the delete removes without joining two blocks of the page
- WHEN the reviewer deletes the thread
- THEN the document no longer holds the thread, no render is queued, the page gets one `previewThreadChange` message that removes the two marker elements and moves the lines below the block, and the same page as a render of the new text is shown

### Scenario S4 (boundary): Same page as a render

- GIVEN the generated page of a document with an in-file thread, with edit mode off and with edit mode on, with and without frontmatter
- WHEN the page applies the update of a reply, a resolve or a delete
- THEN its content, once the attributes of every element are sorted, is the content a full load of the new text gives, for each kind of create of S2 too, the identifiers that hold a source line included

### Scenario S5 (boundary): The cases that render

- GIVEN a comment action
- WHEN the change is not the one edit of a comment action (a typed edit, an undo, a redo, a block edit or a change from outside), another change is pending or being rendered or arrives while the update awaits its confirmation, the panel is hidden, the page is not ready for the stage, `incrementalUpdates` is off, a block editor is open, a diagnostic of the stage sits on a line the action writes, or the rule cannot show that the page of the new text differs only as above (an edit outside the thread block, a delete that leaves two blocks touching or sits against a list, a quote or a code block, a create on a whole list or a raw HTML block, a move that finds no place for the thread so that it stays at the end of the document, a create whose two renders differ by more than the markers)
- THEN the current text renders as before, and the late answer of an update that was replaced does nothing

### Scenario S6 (failure): The page cannot apply the update, or does not confirm it

- GIVEN a thread update posted to a page
- WHEN the page refuses it (it shows another render, a block or a marker it names is not found, an offset is outside the text of its block, an editor is open or the message is not valid), or says nothing for 30 seconds after the update was posted
- THEN the page is unchanged by a refusal, the stage of the preview is put back to the text it held, and the current text renders as before

### Scenario S7 (nominal): The next request of the page is not stale

- GIVEN a page that confirmed a thread update
- WHEN the page sends a selection, a comment, a block edit or a checkbox
- THEN the host takes it for a request of the shown render and handles it, and the next change that is not thread-only renders from the recorded stage and is planned against the record that S10 describes

### Scenario S8 (nominal): A create, a move or a retarget under a conf.py with extensions

- GIVEN the same preview as S2, whose document is governed by a `conf.py` that enables MyST extensions, and may include files
- WHEN the reviewer saves a new thread, moves a thread of the comments file into the document, or retargets a thread
- THEN the placement check has rendered the text before and the text after with the source path, the included files and the MyST extensions the shown page was rendered with, no render of the document is queued, and the page of the new text is shown as in S2

### Scenario S9 (nominal): A diagnostic on or below the first changed line

- GIVEN a preview whose stage holds diagnostics that name a line, one above the lines the action writes and one below them, whose status region lists both and whose Problems panel shows the extension warnings among them
- WHEN the reviewer saves, replies, resolves, reopens or deletes a thread, or moves one into the document, and the action adds or removes lines above the diagnostic
- THEN no render is queued, the stage holds the diagnostic of the lower line at the line its text now stands on, the page gets that line of its status region in the same message (the page shows the status region of a render of the new text), the Problems panel shows the warning on that line once the page confirmed the update, and a diagnostic on a line the action writes (the header of the thread block, a marker line it removes) still renders the current text

### Scenario S10 (nominal): The record of the host follows the action

- GIVEN a preview whose page the host recorded as a render builds it (a document rendered by chunks or a small one), a page that confirmed the update of one of these actions on a whole block or on a passage: create, reply, resolve, reopen, move into the document, retarget, delete
- WHEN the page confirms
- THEN no render is queued, the record is not outdated and equals the record of a render of the new text (its content, blank runs, revision of the boot context and counts of top elements, the line numbers and the identifiers made from them, the status region and the diagnostics, with a diagnostic below the action at the line a render gives it), and a chunk the action changed has a key that no render gives, so that it is never taken for an unchanged one

### Scenario S11 (nominal): A page created again or a setting changed after an action shows the comment

| Input | Outcome |
| --- | --- |
| VS Code creates the webview again after an action and loads the HTML of its last assignment, which is older than the action, and the page reports the older revision | The host assigns the record as a new document under a fresh nonce, with no render, and the comment is shown |
| A setting that the page reads at startup changes after an action, while the last render of the build queue is older than the action | The host renders the current text, not the last render, so the comment is shown |

### Scenario S12 (failure): The record cannot follow the action

- GIVEN a record that cannot be brought exactly to the new text (it holds no parts to edit, it is not described, a place the action names is not found in it, or its markup is not read)
- WHEN the page confirms the update
- THEN the record is marked outdated, and when it is to be loaded again (a page created again, the next load) the current text is rendered first, and the next typed edit renders from the recorded stage, as it did before the record followed an action

### Scenario S13 (boundary): The page answers after 3 seconds

- GIVEN a thread update posted to a page
- WHEN the page confirms it 3 seconds after the post
- THEN nothing is rendered, no content patch or page HTML is assigned, `threadChangeFallbacks` stays 0 and the record of the host follows the action as in S10

### Verification notes

- Method: test/core/comments/threadOnlyChange.test.ts (the classifier: line maps, markers, blank runs, the marker lines of a thread placed on whole blocks and of hand-written markers in a list item with their line breaks, and every case that is not thread-only).
- Method: test/session/threadChangeSession.test.ts (the real preview manager with a stub page: one message, the records, the confirmation, the refusal, the timeout, a change while waiting, the cases that render, a stage with included files and one with diagnostics above and below the change, one with a diagnostic on a line the action writes, the Problems panel after an update, a hidden panel, an undo and a redo, two previews, and each of the five actions, a move and a retarget with and without a `conf.py` that enables extensions: no render of the document) and test/core/comments/placementCheckCost.test.ts (the characters the check of a create gives to the chunk renderer of a document already shown).
- Method: test/session/threadChangeRecord.test.ts (S10: the record equals the record of a render of the new text for create on a whole block and on a passage, reply, resolve, reopen, a thread moved into the document, a retarget and a delete, in a document rendered by chunks and, for the actions that apply, in a small one; a create on the blocks that start and end a chunk and on the last block; a diagnostic below the action, in the status region and in the diagnostics of the record; S11: a webview created again after a reply, and a setting that changes after a reply) and test/session/threadChangeSession.test.ts (S12: a record without parts is marked outdated, and is rendered before it is loaded again).
- Method: test/host-web/commentThenEditInChromium.test.ts (the edit after a create and after a delete, accepted as a delta by the page, which equals a page loaded with the text) and test/host/commentEditCost.test.ts (the edit after a comment is a delta of the size of the edit alone); the page brings its own records of the content and of the blocks' lines to the new state after the update (SwRS-MDOKFSTUDIO-WORK-015, S16).
- Method: test/page/threadChangeInChromium.test.ts (the page of a reply, a resolve and a delete in Chromium, also on a document with included files, against a full load of the new text, markup and text node boundaries, edit mode off and on; the delete of markers around a whole block, around the last block of the page, set apart from a heading and on lines of their own in a list item; the status region after a reply, a resolve and a delete with a diagnostic above and below equals a full load, and a page that lacks the line of the status region refuses; the three refusals leave the page unchanged), and test/core/comments/threadChangeDiagnostics.test.ts (the lines an action writes, and the shift of a diagnostic).
- Method: test/core/comments/threadCreateChange.test.ts (the classifier of a create: words, heading, whole block, last block, the cases that are not thread-only, the renders reused) and test/page/threadCreateInChromium.test.ts (sixteen kinds of create, three kinds of create on a document with included files, a move and a retarget in Chromium against a full load of the new text, edit mode off and on, and a create, a move and a retarget under a `conf.py` that enables extensions on a document with included files; a page that lacks the place refuses and changes nothing).
- Method: test/host-web/webStudio.test.ts (a reply in read-write mode in the web host), test/core/protocol/hostToPage.test.ts, test/core/protocol/pageToHost.test.ts and test/page/pageMessages.test.ts (the validators of the three messages).
- Criteria: no render and no page HTML for S1 and S3; the compared pages are equal for S4; the render count is 0 for S2, S8, S9, S10, S13 and for the page created again in S11 and 1 for every case of S5 and S6 and for S12 when the record is loaded again; the line of a diagnostic below the action is the line a render gives, in the stage, the status region and the Problems panel for S9; the request after the update is handled for S7.
- Detail: A change is thread-only for a preview when all of these hold: it is the edit of one comment action applied through the comments controller (never a typed edit, an undo, a redo, a block edit, a paste, a change from outside or an action of an inline <!-- THREAD chip); the preview shows the document, is visible, has loaded its page for the stage it shows, has no render pending and no earlier update unconfirmed, has no block editor open or being saved, and holds the text before the action as shown; the settings preview.incrementalUpdates and preview.showComments are on; no diagnostic of the stage names a line the action writes; and the page of the new text would differ from the shown page only by the marker elements the action adds or removes and by the attributes and identifiers that hold a source line, which the lines the action added or removed shift.
- Detail: A diagnostic that names no line, or a line above or below the lines the action writes, is the diagnostic a render of the new text gives, at the line the line map moves its text to: the host shifts its line in the stage, tells the page the lines of the status region whose number moved, and shows the shifted warnings in the Problems panel. The files the stage read, which a thread block never changes, do not matter: the nodes of an included file carry the lines of their {include} directive, which the line map moves with the others.
- Detail: The host decides the last point without rendering the document for the page: for a reply, a resolve, a reopen and a delete from the edits, and for a create, a move and a retarget from the render of the text before and of the text after that the placement check of the new thread already made (the same page with the thread's two marker elements added and the lines renumbered, byte for byte). The check renders with what the shown page was rendered with: its source path, the files it includes and the MyST extensions of the conf.py that governs the document, so that a conf.py that enables extensions does not make the document render. It says not thread-only whenever it cannot show it.

### Known issues

- Known issue: A create on a whole list or a raw HTML block, a move that leaves the thread at the end of the document, and every other action on a thread of the comments file still render the current text.
- Known issue: The 500 ms of a create on a 500 kB document is met by this requirement only where the update path is taken: a save still renders once the page has not confirmed the stage. The placement check renders the chunks the comment changes, and the chunks after it again where the lines it adds move their cuts, so its cost still follows the size of the document.
- Known issue: The generated page is not fingerprinted: the equivalence of the placement check with the shown page is shown in Chromium.
- Known issue: A delete whose block or marker lines sit next to a list, a quote, a table or a code block (the neighbouring lines must be plain paragraph or heading lines at the same indentation), whose marker lines touch text inside a list item, or whose inline markers sit at the start of a line, are not shown to leave the page as a render gives it, so they render. A marker on a line of its own is removed with its line break only when it stands at a column of 0 to 3 spaces, and inside a list item only between blank lines whose neighbouring text is at the same column.
- Known issue: The equivalence of S4 is checked in Chromium (the `visual` CI job), and skipped where no Chromium can start.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-010: typing renders the new text; this is the exception for the comment actions.
- SwRS-MDOKFSTUDIO-REVIEW-043: the elements the page restyles for a reply.
- SwRS-MDOKFSTUDIO-REVIEW-044: the page places the threads of the update through the same update that changes only what differs.
- SwRS-MDOKFSTUDIO-REVIEW-083: the move of the edges of a thread on text is applied through this update.
- SwRS-MDOKFSTUDIO-REVIEW-046: the marker elements the page of a thread carries, and the context of the placement check.
- SwRS-MDOKFSTUDIO-MYST-018: the extension warnings of the stage move with the text for these actions, in the status region and in the Problems panel.
- SwRS-MDOKFSTUDIO-TRUST-013: the `own-id` gate of the two answers of the page.
- SwRS-MDOKFSTUDIO-REVIEW-091 and SwRS-MDOKFSTUDIO-REVIEW-092: the create and the retarget on an element of a flowchart.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
