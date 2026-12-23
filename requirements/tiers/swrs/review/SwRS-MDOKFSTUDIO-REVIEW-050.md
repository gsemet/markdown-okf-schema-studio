---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-050
uuid: adab1fc6-4ece-41ba-803d-09042673d8df
title: With review comments off, no review comment is created or changed
description: While review comments are turned off by their setting, Markdown OKF
  Studio SHALL offer no way to create or change a review comment, post no review
  thread, and refuse every create, reply, resolve, delete and retarget message
  with the reason that review comments are turned off, changing nothing.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-004
- StRS-MDOKFSTUDIO-REVIEW-002
- StRS-MDOKFSTUDIO-REVIEW-005
scenarios:
- id: S1
  title: The shipped default offers review comments
- id: S2
  title: The page offers no way to comment
- id: S3
  title: The host refuses every comment and thread message
- id: S4
  title: No thread is shown and ordinary chips stay hidden
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/settingsRegistry.ts
- src/page/features/hostHandlers.ts
- src/page/modules/commentCompose.ts
- src/page/modules/editActions.ts
- src/page/modules/imageDrawing.ts
- src/page/modules/imageRetarget.ts
- src/session/features/sourceEdits.ts
tested_in_files:
- test/integration/reviewComments.test.ts
- test/page/imageFramesShownInChromium.test.ts
- test/page/modules/codeRetarget.test.ts
- test/page/modules/commentCompose.test.ts
- test/page/modules/editActions.test.ts
- test/page/modules/imageRetarget.test.ts
- test/session/codeTargetComments.test.ts
- test/session/documentComments.requirements.test.ts
- test/session/imageRetarget.test.ts
- test/session/retargetComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## With review comments off, no review comment is created or changed

### Normative behavior

While review comments are turned off by their setting, Markdown OKF Studio SHALL offer no way to
create or change a review comment, post no review thread, and refuse every create, reply, resolve,
delete and retarget message with the reason that review comments are turned off, changing nothing.

### Scenario S1 (nominal): The shipped default offers review comments

- GIVEN no user setting
- WHEN a preview of a saved document is shown and text is selected
- THEN threads are highlighted, the Comment button and its shortcut work, the Thread action is offered and a comment is written into the document

### Scenario S2 (refusal): The page offers no way to comment

| With preview.showComments off | Outcome |
| --- | --- |
| Text is selected | No Comment button |
| A picture is dragged | No frame and no comment box |
| A thread with frames was open | No frame, grip or remove control |
| A thread on text was open, or the pointer is over its highlight | No text grip |
| Cmd+Alt+M or Ctrl+Alt+M is pressed | No comment box |
| An editor palette or the slash menu is opened | No Thread action |
| A passage of a code block is selected, or a thread was open on one | No grip and no Set target |
| A comment box or a popover held typed text | It closes without a question and the text comes back once the setting is on again (SwRS-MDOKFSTUDIO-REVIEW-085) |

### Scenario S3 (refusal): The host refuses every comment and thread message

- GIVEN preview.showComments off
- WHEN the host receives previewCommentCreate, previewCommentReply, previewCommentResolve, previewCommentDelete, previewCommentRetarget, previewThreadReply or previewThreadDelete
- THEN it refuses with "Review comments are turned off (preview.showComments).", which the warning of a comment action puts after what it could not do (SwRS-MDOKFSTUDIO-REVIEW-048)
- AND the document and the comments file are unchanged byte for byte

### Scenario S4 (nominal): No thread is shown and ordinary chips stay hidden

- GIVEN a document with thread blocks, a comments file and an ordinary HTML comment, with preview.showComments off
- WHEN the preview is shown
- THEN no thread, highlight, popover or Orphaned comments box is shown, and the comments file is not read
- AND the chip of the ordinary HTML comment is hidden as before

### Verification notes

- Method: test/session/documentComments.requirements.test.ts, test/page/modules/commentCompose.test.ts, test/page/modules/editActions.test.ts and test/integration/reviewComments.test.ts.
- Method: test/page/imageFramesShownInChromium.test.ts (no frame drawing) and test/page/modules/imageRetarget.test.ts (no grip).
- Method: test/page/modules/codeRetarget.test.ts (no grip and no Set target) and test/session/retargetComments.test.ts (the retarget refused).
- Criteria: Nothing is offered or posted, each message is refused with the text, and both files are byte for byte as before.
- Detail: The setting is preview.showComments.
- Detail: Nothing offered means no Comment button, comment shortcut, Thread action, grip or Set target button.
- Detail: Neither the document nor the comments file is changed.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-008: when the threads are posted.
- SwRS-MDOKFSTUDIO-REVIEW-012: the comment chips the setting hides.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-004](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-004.md): A writer sees HTML comments and TODO notes as chips and toggles them
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
<!-- okf:links:end -->
