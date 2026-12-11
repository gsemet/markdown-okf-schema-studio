---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-250
uuid: 55966db2-471a-4ed0-aeb1-ec6e69b10ba8
title: The frames of a thread are drawn over its picture
description: >-
  When the target of a picture thread is found, the page SHALL draw its frames over
  the same parts of the picture in place of the outline of the whole picture, whatever
  the zoom and shown size, changing neither the layout, the copy nor the export, and
  SHALL open the thread's popover from a frame.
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
  title: Frames in place of the outline
- id: S2
  title: The same part of the picture at every size
- id: S3
  title: Overlap, keyboard, smaller picture
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/commentPlan.ts
- src/page/modules/imageOverlay.ts
- src/page/modules/imagePictures.ts
tested_in_files:
- test/page/imageFramesInChromium.test.ts
- test/page/imageFramesShownInChromium.test.ts
- test/visual/imageFrameScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The frames of a thread are drawn over its picture

### Normative behavior

When the target of a picture thread is found, the page SHALL draw its frames over the same parts of the picture in place of the outline of the whole picture, whatever the zoom and shown size, changing neither the layout, the copy nor the export, and SHALL open the thread's popover from a frame.

### Scenario S1 (nominal): Frames in place of the outline

- GIVEN a thread with a found image target
- WHEN the page shows the document
- THEN its frames are drawn over the picture in the highlight colour, dotted when the thread is resolved, nothing else between its markers is marked, and no frame shows while comments are hidden

### Scenario S2 (nominal): The same part of the picture at every size

- GIVEN saved frames on a picture
- WHEN the zoom, the page width or the shown size changes
- THEN each frame covers the same part of the picture and follows it

### Scenario S3 (boundary): Overlap, keyboard, smaller picture

- GIVEN frames of several threads that overlap, a frame reached with Tab, or a picture replaced by a smaller one
- WHEN the reviewer presses where two overlap, presses Enter on a focused frame, or the page shows the smaller picture
- THEN the smaller frame's thread opens, the focused frame's thread opens, and each frame that still overlaps the picture is drawn cut to it; a thread with a frame wholly outside it also shows the outline of the whole picture

### Verification notes

- Method: test and demonstration. `test/page/imageFramesShownInChromium.test.ts`, `test/page/imageFramesInChromium.test.ts`, `test/visual/imageFrameScenarios.ts`.
- Criteria: every scenario above passes; a drawn frame is within one and a half CSS pixels of its area.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
