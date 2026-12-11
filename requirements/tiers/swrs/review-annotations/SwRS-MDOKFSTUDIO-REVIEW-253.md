---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-253
uuid: bd91441f-dd6e-4b39-b372-846d9140d292
title: Remove a frame of an image comment
description: While the popover of a thread with a found image target of two
  frames or more is open on a preview that offers Reply and shows comments, the
  preview SHALL offer on each drawn frame a control that removes it and sends
  the remaining target to the host at once.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
scenarios:
- id: S1
  title: Remove a frame
- id: S2
  title: The last frame
- id: S3
  title: No keyboard way
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/imageRetarget.ts
tested_in_files:
- test/page/modules/imageRetarget.test.ts
- test/visual/imageFrameScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Remove a frame of an image comment

### Normative behavior

While the popover of a thread with a found image target of two frames or more is open on a preview that offers Reply and shows comments, the preview SHALL offer on each drawn frame a control that removes it and sends the remaining target to the host at once.

### Scenario S1 (nominal): Remove a frame

- GIVEN the popover of a thread with two frames or more is open
- WHEN the reader presses the remove control of one
- THEN the frame goes at once and the page sends the target without it, the popover stays and a typed reply is kept

### Scenario S2 (boundary): The last frame

- GIVEN a target of one frame, or of one drawn frame and one wholly outside a smaller picture
- WHEN the popover opens
- THEN the first has no remove control and the drawn frame of the second has one

### Scenario S3 (boundary): No keyboard way

- GIVEN the popover of a thread with two frames or more is open
- WHEN the reader moves the focus with Tab or Shift+Tab, or a keyboard activation reaches a remove control
- THEN no remove control takes the focus on the way and no frame is removed

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-252: the frames being edited.
- SwRS-MDOKFSTUDIO-REVIEW-255: what the host writes.

### Verification notes

- Method: test. `test/page/modules/imageRetarget.test.ts` and `test/integration/realInput/imageFrames.ts`.
- Criteria: every scenario above passes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
