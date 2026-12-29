---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-085
uuid: 3f1c7a4f-37a5-4d1e-a139-7c89c51e74ef
title: A typed comment or reply is kept until it is saved or discarded
description: While a reviewer has typed a comment or a reply that is not saved,
  Markdown OKF Studio SHALL keep the text through a refusal and a reload of the
  preview until it is saved or the reviewer discards it.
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
  title: A refused comment keeps its text and offers to select again
- id: S2
  title: A reload of the preview keeps the typed text
- id: S3
  title: A typed reply whose thread is gone stays in the popover
- id: S4
  title: Hidden comments keep the typed text
- id: S5
  title: A comment on an element of a diagram keeps its text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentJobs.ts
- src/core/preview/styles/reviewCommentStyles.ts
- src/core/protocol/commentMessages.ts
- src/core/protocol/pageToHost.ts
- src/page/features/hostHandlers.ts
- src/page/features/scrollCore.ts
- src/page/modules/commentBoxView.ts
- src/page/modules/commentCompose.ts
- src/page/modules/commentDrafts.ts
- src/page/modules/commentEditorParts.ts
- src/page/modules/commentReply.ts
- src/page/modules/commentThreads.ts
- src/page/modules/diagramPick.ts
- src/page/modules/imageDrawing.ts
- src/page/runtime.ts
- src/session/features/commentAnswers.ts
- src/session/features/commentBoxes.ts
tested_in_files:
- test/core/protocol/hostToPage.test.ts
- test/core/protocol/pageToHost.test.ts
- test/host-web/webPanel.test.ts
- test/integration/commentDraftWindow.ts
- test/page/diagramPickInChromium.test.ts
- test/page/modules/commentKeptText.test.ts
- test/page/runtimeCommentKeptText.test.ts
- test/session/commentBoxes.test.ts
- test/session/commentWorkerHosts.test.ts
- test/session/concurrentComments.test.ts
- test/session/diagramFileComments.test.ts
- test/session/modeGate.test.ts
default_owner_email: gaetan@xeberon.net
---

## A typed comment or reply is kept until it is saved or discarded

### Normative behavior

While a reviewer has typed a comment or a reply that is not saved, Markdown OKF Studio SHALL keep the text through a refusal and a reload of the preview until it is saved or the reviewer discards it.

### Scenario S1 (nominal): A refused comment keeps its text and offers to select again

- GIVEN a comment box with typed text
- WHEN the host answers its Save with ok false and conflict true
- THEN the quote and the text stay, an alert under the text shows the reason, and Select again and Cancel replace Save and Cancel
- AND WHEN the reader presses Select again, THEN the box folds, and the next comment box of the same document holds the text with Save and Cancel, whether the Comment button, the shortcut, the Thread action or frames drawn on a picture open it
- AND in such a box, before or after the fold, Cancel asks "Discard this comment?" and drops the text only on Discard

| Given | Outcome |
| --- | --- |
| A refusal without conflict true | Save stays |
| Two folded texts of one document | The next box takes the older, the one after it the other |
| The preview shows another document | A box opened there is empty; the text comes back only in a box of its own document |

### Scenario S2 (boundary): A reload of the preview keeps the typed text

A reload is a render that replaces the page while the preview stays open, such as the Refresh button, the Refresh Preview command or a canvas resource refresh.

| Editor before the reload | After the reload |
| --- | --- |
| A comment box, passage unchanged or moved | The box opens again on its passage with the text, with Save and Cancel; frames drawn on a picture come back |
| A comment box, passage changed or in doubt | The box opens in the conflict state of S1 |
| A reply field | The popover of its thread opens again with the reply; a thread that is gone gives S3 |
| An editor in a conflict state, a folded text, a hidden text | The same state |
| Save or Reply waiting for its answer | The answer still counts; a saved text does not come back, a refused one comes back with its reason |
| An editor with no typed text | It closes |

### Scenario S3 (boundary): A typed reply whose thread is gone stays in the popover

| Trigger | Outcome |
| --- | --- |
| The thread is removed, or its comments file deleted, while a reply is typed | The popover stays with the text, the alert "This thread was removed. Your reply was not sent.", Select again and Cancel; the messages, Resolve, Delete and Reply are gone |
| A reply sent just before the thread disappeared | The same state |
| The thread is posted again before the reader acts | The popover is the normal one again, with the text |
| Select again | As in S1, the text becomes a new comment |
| Ctrl+Alt+M or Cmd+Alt+M over a typed reply | The popover asks "Discard this reply?" and no box opens |
| No typed text | The popover closes |

### Scenario S4 (boundary): Hidden comments keep the typed text

| Given | When | Then |
| --- | --- | --- |
| A box or a popover with typed text | The Comments button, or preview.showComments, hides the comments | The editor closes without a question; the press on the button is not a press outside |
| The text kept | The comments are shown again | The box comes back on its passage, or the popover on its thread; while another box is open it comes back when that box closes |
| Save or Reply waiting | The answer arrives while hidden | A saved text does not come back, a refused one comes back with its reason |
| An editor with no typed text | Comments are hidden and shown again | It does not come back |

### Scenario S5 (boundary): A comment on an element of a diagram keeps its text

| Given a comment box on a picked element with typed text | Outcome |
| --- | --- |
| the host answers its Save with a conflict | the box stays with its quote and the text, and shows the alert, as in S1 |
| a reload of the preview | the box comes back with the text, on that element where it is found |

### Verification notes

- Method: test/page/modules/commentKeptText.test.ts (every row, on a replaced page built from the saved state) and test/page/runtimeCommentKeptText.test.ts (the whole page runtime).
- Method: test/session/commentBoxes.test.ts (the answer to a reloaded page), test/core/protocol/pageToHost.test.ts, test/core/protocol/hostToPage.test.ts, test/session/modeGate.test.ts and test/host-web/webPanel.test.ts (the box messages).
- Method: test/integration/commentDraftWindow.ts (a real window: conflict and Select again, a forced reload, a removed thread).
- Method: test/page/diagramPickInChromium.test.ts (a conflict keeps the text) and test/page/runtimeCommentKeptText.test.ts (the reload).
- Criteria: the typed text leaves the page only on a saved comment or reply, on Discard, or on closing an editor with no text.
- Detail: the texts are in the saved state of the page under commentDrafts; a reloaded page sends previewCommentBoxLocate for each, waits 15 seconds for the answer, and waits 1 second for the thread list before it shows a thread as removed.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-013: Save, Reply and the answer of the host.
- SwRS-MDOKFSTUDIO-REVIEW-038: Escape, a press outside and the Discard question.
- SwRS-MDOKFSTUDIO-REVIEW-084: how the host tells a conflict.
- SwRS-MDOKFSTUDIO-REVIEW-091: the comment on an element of a diagram.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
