---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-254
uuid: deb959fb-a470-4ce5-8b63-2b9b4d43a20f
title: Draw frames on an existing thread
description: While a thread popover is open on a preview that offers Reply and
  shows comments, the preview SHALL let a drag on a picture the open thread can
  take frames on draw a frame and send the new target of that thread to the
  host.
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
  title: Add a frame to a found target
- id: S2
  title: A thread on a whole picture takes its first frame
- id: S3
  title: A target not found is replaced
- id: S4
  title: A press elsewhere is a press outside
- id: S5
  title: No new frame
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileSource.ts
- src/core/comments/shownPictures.ts
- src/page/modules/imageRetarget.ts
tested_in_files:
- test/core/comments/imageRetargetPlan.test.ts
- test/integration/realInput/imageFrames.ts
- test/page/modules/imageRetarget.test.ts
- test/session/imageRetarget.test.ts
default_owner_email: gaetan@xeberon.net
---

## Draw frames on an existing thread

### Normative behavior

While a thread popover is open on a preview that offers Reply and shows comments, the preview SHALL let a drag on a picture the open thread can take frames on draw a frame and send the new target of that thread to the host.

### Scenario S1 (nominal): Add a frame to a found target

- GIVEN the popover of a thread with a found image target of fewer than 20 frames is open
- WHEN the reader drags at least 8 by 8 CSS pixels on its picture outside its frames
- THEN a frame is added, the others are sent as stored, no new comment is started, the popover stays and a typed reply is kept

### Scenario S2 (nominal): A thread on a whole picture takes its first frame

- GIVEN a thread without a target whose markers wrap one picture and nothing else (a picture alone, a figure, an image directive, an SVG picture), with its popover open
- WHEN the reader drags on that picture
- THEN the page sends a target with rank 1, the picture's address or `picture="svg"`, and the frame

### Scenario S3 (nominal): A target not found is replaced

- GIVEN a thread whose target is not found, with its popover open
- WHEN the reader drags on any picture between its markers
- THEN the page sends a new target on that picture with that one frame

### Scenario S4 (boundary): A press elsewhere is a press outside

- GIVEN the popover open
- WHEN the reader presses on a picture outside the markers, on another picture of a found target, on a picture of a whole-image thread whose markers wrap more than that picture, on a picture that takes no frame, or on another thread's frame
- THEN the popover closes, or asks Discard or Keep editing, and that gesture draws no frame and moves none

### Scenario S5 (boundary): No new frame

| Input | Outcome |
| --- | --- |
| a press without a movement on a picture that takes frames | nothing happens: nothing is drawn or sent, no block editor opens and the popover stays; in preview mode a linked picture is still followed, except by a click on the thread's own highlight (the picture of a thread without a target) or outline (a target not found) |
| a drag under 8 by 8 CSS pixels | dropped, nothing is sent |
| 20 frames, and a press on the picture outside them | a press outside the popover |

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-249: drawing the frames of a new comment.
- SwRS-MDOKFSTUDIO-REVIEW-251: the target that is not found.
- SwRS-MDOKFSTUDIO-REVIEW-218: a press outside the popover.
- SwRS-MDOKFSTUDIO-REVIEW-255: what the host writes.

### Verification notes

- Method: test. `test/page/modules/imageRetarget.test.ts` (S1 to S5), `test/session/imageRetarget.test.ts` (the pictures the host accepts) and `test/integration/realInput/imageFrames.ts` (S3 in a VS Code window).
- Criteria: every scenario above passes.
- Limits: frames are not drawn by touch.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
