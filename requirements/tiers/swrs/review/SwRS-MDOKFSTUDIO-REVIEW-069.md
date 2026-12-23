---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-069
uuid: 87d908f2-5471-4643-94b2-cf79207bf462
title: A drag on a picture draws frames and saves a comment on them
description: When the reviewer drags on a picture that takes frames while
  comments are shown, the page SHALL draw a frame, open the Comment box and, on
  save, have the host write the markers around the picture and the target in one
  undo step, or refuse and change nothing.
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
  title: Draw frames and save
- id: S2
  title: The address of a themed picture
- id: S3
  title: Refusals
- id: S4
  title: A malformed message is dropped
- id: S5
  title: The document, its copy and its export are unchanged
- id: S6
  title: In a VS Code window
- id: S7
  title: A press or drag that draws no new frame
- id: S8
  title: Edit mode
- id: S9
  title: Cancelling
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/imageTarget.ts
- src/core/protocol/pageToHost.ts
- src/page/modules/commentCompose.ts
- src/page/modules/imageDrawing.ts
- src/session/features/imageComments.ts
tested_in_files:
- test/core/comments/imageTarget.test.ts
- test/integration/realInput/imageFrames.ts
- test/page/imageFramesInChromium.test.ts
- test/page/imageFramesShownInChromium.test.ts
- test/page/modules/imageRetarget.test.ts
- test/session/imageComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A drag on a picture draws frames and saves a comment on them

### Normative behavior

When the reviewer drags on a picture that takes frames while comments are shown, the page SHALL draw
a frame, open the Comment box and, on save, have the host write the markers around the picture and
the target in one undo step, or refuse and change nothing.

### Scenario S1 (nominal): Draw frames and save

- GIVEN a picture that takes frames, in read mode with comments shown
- WHEN the reviewer drags a rectangle of at least 8 by 8 CSS pixels, then others on the same picture, then saves a message
- THEN the Comment box opens at the first frame, each frame has a remove control, at most 20 frames are kept, Save is not offered with no frame, the browser's own image drag does not start, and the host writes the markers around the picture (around the whole block where no inline marker fits, for a directive and for an inline SVG) and the thread block with the target, as one undo step, leaving the picture's line unchanged

### Scenario S2 (nominal): The address of a themed picture

- GIVEN a picture with one address per colour scheme
- WHEN a frame comment is saved while any of them is shown
- THEN the address is accepted and written as the source writes it

### Scenario S3 (refusal): Refusals

- GIVEN a picture of that rank whose address is not the one sent, an open Markdown edit, a read-only file, comments turned off in the settings, or an older render naming an address the document shows twice
- WHEN the create reaches the host
- THEN nothing is written and the page shows the refusal; a picture that changed is a conflict with its alert, and the box keeps its text (SwRS-MDOKFSTUDIO-REVIEW-084, S3)
- AND a picture that only moved in the document takes the comment at its new place

### Scenario S4 (refusal): A malformed message is dropped

- GIVEN a create message whose image target has a rank below 1, an empty `src` for an image file, a native width or height of 0 or less, no frame or more than 20, a value with more than two decimals, a negative `x` or `y`, a `width` or `height` of 0 or less, or a frame outside the sent native size
- WHEN it is validated
- THEN it is not a page message

### Scenario S5 (boundary): The document, its copy and its export are unchanged

- GIVEN a thread with an image target
- WHEN the document is rendered, copied as Markdown or exported to HTML
- THEN the picture, its size and the text around it are the same as without the thread

### Scenario S6 (nominal): In a VS Code window

- GIVEN a Markdown file beside an image, open with the preview
- WHEN two frames are drawn with the mouse and saved
- THEN the file holds the markers around the image, the target in native pixels and the image line unchanged, and one undo removes the thread

### Scenario S7 (boundary): A press or drag that draws no new frame

- GIVEN a press with no movement, a drag while the box is open on another picture, a popover open or comments hidden
- WHEN the reviewer presses or drags on a picture
- THEN a press does what a click does there (a link is followed, a commented picture opens its popover), no frame of a new comment is drawn, and a drag that starts on a saved frame with no popover open draws a new frame; with a popover open a drag changes or adds a frame of that thread only (SwRS-MDOKFSTUDIO-REVIEW-072, SwRS-MDOKFSTUDIO-REVIEW-074)

### Scenario S8 (boundary): Edit mode

- GIVEN the preview in edit mode
- WHEN the reviewer drags on a picture, then clicks it
- THEN the drag draws a frame and the click opens the block editor as before

### Scenario S9 (boundary): Cancelling

- GIVEN an open Comment box with drawn frames
- WHEN the reviewer cancels, presses Escape or presses outside, a typed draft being asked about as for a selection
- THEN every drawn frame goes with the box
- AND a reload of the preview brings the box of a typed comment back with its frames (SwRS-MDOKFSTUDIO-REVIEW-085)

### Verification notes

- Method: test. `test/session/imageComments.test.ts`, `test/page/imageFramesInChromium.test.ts`, `test/page/imageFramesShownInChromium.test.ts`, `test/core/comments/imageTarget.test.ts`, `test/integration/realInput/imageFrames.ts`.
- Criteria: every scenario above passes.
- Limits: frames are not drawn by touch.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
