---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-247
uuid: 9744ef7b-5cc3-4cbe-ac4c-fb1689e438b8
title: Frames are stored in the pixels of the picture itself
description: >-
  When the reviewer draws a frame, the page SHALL store it in the native coordinates
  of the picture, as the page measures it, converted from the box where the picture
  is drawn, whatever the preview zoom, the page width, the margins and the shown size.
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
  title: A drag is converted to native pixels
- id: S2
  title: The same frame at every zoom and width
- id: S3
  title: Native sizes of the pictures
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/imagePictures.ts
- src/page/modules/imageRetarget.ts
tested_in_files:
- test/page/imageFramesInChromium.test.ts
- test/page/modules/imageRetarget.test.ts
- test/visual/capture_image_frame_checks.py
- test/visual/imageFrameScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Frames are stored in the pixels of the picture itself

### Normative behavior

When the reviewer draws a frame, the page SHALL store it in the native coordinates of the picture, as the page measures it, converted from the box where the picture is drawn, whatever the preview zoom, the page width, the margins and the shown size.

### Scenario S1 (nominal): A drag is converted to native pixels

- GIVEN an image of native size 400 by 200 shown at another size
- WHEN the reviewer drags a rectangle on it
- THEN the frame is (pointer minus drawn origin) times native size over drawn size on each axis, rounded to two decimals and kept inside the picture

### Scenario S2 (boundary): The same frame at every zoom and width

- GIVEN one area of a picture, drawn over at 70 % and at 200 % zoom and in each page width mode, with or without a `width` option
- WHEN the same part of the picture is dragged
- THEN the same native frame results, within the pixel a pointer can name

### Scenario S3 (boundary): Native sizes of the pictures

- GIVEN an image file, an SVG file with a width and height or only a `viewBox`, and an inline SVG with a `viewBox`, with plain or `px` `width` and `height`, or with neither
- WHEN the page measures the picture
- THEN an image takes its natural width and height, an inline SVG the size of its `viewBox` (frames measured from its top-left corner), else its `width` and `height`, and a picture that measures 0 or has none takes no frame

### Verification notes

- Method: test. `test/page/imageFramesInChromium.test.ts`, `test/visual/capture_image_frame_checks.py` and `test/visual/imageFrameScenarios.ts` (real Chromium).
- Criteria: every scenario above passes; the posted frame is within one and a half CSS pixels of the dragged area.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
