---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-071
uuid: 6f8d255d-5053-482b-88a4-0a906ded1874
title: A framed picture that is no longer there is told, not lost
description: When the target of a picture thread is not found, the page SHALL
  keep the thread on its markers with the outline of the whole picture or the
  badge of the block and tell in its popover that the framed image is no longer
  here, without listing the thread as orphaned.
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
  title: The page is told
- id: S2
  title: How it looks
- id: S3
  title: The popover and the orphan box
- id: S4
  title: In a VS Code window
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/commentPlan.ts
- src/page/modules/commentPopoverView.ts
- src/page/modules/imageOverlay.ts
- src/session/features/documentComments.ts
tested_in_files:
- test/integration/realInput/imageFrames.ts
- test/page/imageFramesShownInChromium.test.ts
- test/session/imageComments.test.ts
- test/visual/imageFrameScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A framed picture that is no longer there is told, not lost

### Normative behavior

When the target of a picture thread is not found, the page SHALL keep the thread on its markers with
the outline of the whole picture or the badge of the block and tell in its popover that the framed
image is no longer here, without listing the thread as orphaned.

### Scenario S1 (nominal): The page is told

- GIVEN a thread whose picture was removed from between its markers
- WHEN the host posts the threads
- THEN the thread says that its target is not found

### Scenario S2 (nominal): How it looks

- GIVEN a not-found image thread beside found ones
- WHEN the page shows them
- THEN the whole picture is outlined and no frame is drawn for it

### Scenario S3 (boundary): The popover and the orphan box

- GIVEN a thread whose address no longer matches
- WHEN the reviewer opens it
- THEN the popover shows the line "Target not found: the framed image is no longer here." above the messages, and the thread is not in the Orphaned comments box; a frame drawn then on a picture between its markers replaces the target (SwRS-MDOKFSTUDIO-REVIEW-074)

### Scenario S4 (nominal): In a VS Code window

- GIVEN a thread with frames whose image address is then changed in the text editor
- WHEN the preview updates and the reviewer opens the thread
- THEN the picture is outlined and the popover shows the line

### Verification notes

- Method: test. `test/session/imageComments.test.ts`, `test/page/imageFramesShownInChromium.test.ts`, `test/visual/imageFrameScenarios.ts`, `test/integration/realInput/imageFrames.ts`.
- Criteria: every scenario above passes.
- Detail: The text shown is Target not found: the framed image is no longer here.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
