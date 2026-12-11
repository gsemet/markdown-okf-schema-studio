---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-252
uuid: 081986a8-161c-48ec-88b6-7d8e76096629
title: Change the frames of an image comment
description: While the popover of a thread with a found image target is open on
  a preview that offers Reply and shows comments, the preview SHALL let the
  pointer move each drawn frame and resize it with eight grips inside its
  picture, and SHALL send the whole new target to the host when the drag ends.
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
  title: Move a frame
- id: S2
  title: Resize a frame
- id: S3
  title: Stops, no change, Escape, waiting and refusal
- id: S4
  title: A small frame and a linked picture
- id: S5
  title: Where no grip shows
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/commentThreads.ts
- src/page/modules/imageRetarget.ts
tested_in_files:
- test/integration/realInput/imageFrames.ts
- test/page/modules/imageRetarget.test.ts
- test/visual/imageFrameScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Change the frames of an image comment

### Normative behavior

While the popover of a thread with a found image target is open on a preview that offers Reply and shows comments, the preview SHALL let the pointer move each drawn frame and resize it with eight grips inside its picture, and SHALL send the whole new target to the host when the drag ends.

### Scenario S1 (nominal): Move a frame

- GIVEN the popover of a thread with frames on a found picture is open, resolved or not
- WHEN the reader drags inside a frame
- THEN each drawn frame shows eight grips and the outline of a frame being edited, the frame follows the pointer in the native pixels of the picture, to two decimals, whatever the zoom, page width and shown size, and on release the page sends the picture's rank, its address or `picture="svg"`, its native size and every frame of the target, those not drawn with their stored values

### Scenario S2 (nominal): Resize a frame

- GIVEN the popover is open
- WHEN the reader drags a corner grip or an edge grip
- THEN a corner grip moves two sides and an edge grip one, the frame follows the pointer, and the whole target is sent on release

### Scenario S3 (boundary): Stops, no change, Escape, waiting and refusal

| Input | Outcome |
| --- | --- |
| a drag past an edge of the picture | the frame stops at that edge, never past a native size cut to two decimals |
| a resize under 8 by 8 CSS pixels as shown | the side stops at 8 CSS pixels |
| a release where the drag started, or a press without a movement | nothing is sent |
| Escape during a drag | the frame goes back, nothing is sent and the popover stays |
| no answer of the host yet | the frame stays at its new place and no other change of that thread is sent |
| the host refuses | every frame goes back and the popover shows the reason until it closes |

A frame cut to a smaller picture that is moved or resized is written with the cut size.

### Scenario S4 (boundary): A small frame and a linked picture

- GIVEN a frame shown smaller than 8 by 8 CSS pixels, on a picture inside a link
- WHEN the reader drags it or a grip
- THEN it moves, a resize that would shrink it moves nothing, one that grows it is sent, and a press on a frame, a grip or a remove control follows no link, selects no text, starts no image drag and keeps the popover open

### Scenario S5 (boundary): Where no grip shows

- GIVEN the popover closed, comments hidden, a preview that does not offer Reply, a picture inside an open block editor or included content, or a target that is not found
- WHEN the page shows the thread
- THEN it has no grip and no remove control; in edit mode the open popover has them, and a press on them opens no block editor

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-250: how the frames are drawn.
- SwRS-MDOKFSTUDIO-REVIEW-253: removing a frame.
- SwRS-MDOKFSTUDIO-REVIEW-255: what the host writes.
- SwRS-MDOKFSTUDIO-REVIEW-217: the place of the popover, which leaves the picture reachable.

### Verification notes

- Method: test. `test/page/modules/imageRetarget.test.ts` (real Chromium page: S1 to S5, the same move at 70 % and 200 % zoom on a PNG, an SVG file with a `width` option and an inline SVG) and `test/integration/realInput/imageFrames.ts` (S1 in a VS Code window).
- Criteria: every scenario above passes; a sent frame is within a few native pixels of the dragged area.
- Limits: frames are not moved or resized with the keyboard or by touch.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
