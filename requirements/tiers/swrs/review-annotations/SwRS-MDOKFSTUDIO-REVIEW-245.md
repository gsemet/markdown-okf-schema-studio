---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-245
uuid: 19f126ea-0d5d-41a4-aa49-9f6ef7ef14f1
title: A thread block names the frames of a picture in a target element
description: >-
  When a thread block holds a target element of kind image, the review model SHALL
  read the picture rank, its address as written and its frames, and SHALL take the
  block as not valid when that element cannot be read for certain.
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
  title: A written target reads back
- id: S2
  title: A target that cannot be read for certain
- id: S3
  title: Writes keep the target byte for byte
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/imageTarget.ts
- src/core/comments/inFileFormat.ts
- src/core/comments/shownPictures.ts
tested_in_files:
- test/core/comments/imageTarget.test.ts
- test/core/render/writingSkill.test.ts
- test/session/imageComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A thread block names the frames of a picture in a target element

### Normative behavior

When a thread block holds a target element of kind image, the review model SHALL read the picture rank, its address as written and its frames, and SHALL take the block as not valid when that element cannot be read for certain.

### Scenario S1 (nominal): A written target reads back

- GIVEN a thread block whose target element of kind `image` follows the header line: `image` is the 1-based rank of the picture between the markers, `src` its address as the source writes it with `&`, `<`, `>` and `"` escaped as the other attributes are, then one `<frame x y width height/>` line per frame, 1 to 20 of them, each value with at most two decimals and a `.` as separator
- WHEN the block is read, with LF or CRLF line endings
- THEN the target holds that rank, that address and those frames, whatever the address holds; an inline SVG picture is written `picture="svg"` with no `src`

### Scenario S2 (refusal): A target that cannot be read for certain

- GIVEN an image target with an unknown or repeated attribute, an `image` below 1, no `src` or an empty one for an image file, both `src` and `picture`, no `<frame>` or more than 20, an unknown attribute of a `<frame>`, a value that is not a number or has more than two decimals, a negative `x` or `y`, a `width` or `height` of 0 or less, text other than white space between frames, a second `<target>` or a `<target>` after a `<comment>`
- WHEN the block is read
- THEN the thread block is not valid, so it is listed with its reason and never rewritten

### Scenario S3 (boundary): Writes keep the target byte for byte

- GIVEN a thread with an image target
- WHEN a reply, a resolve, a reopen, a repair of the markers or a move from the comments file rewrites the document
- THEN the target element is unchanged byte for byte; a delete removes it with its block

### Verification notes

- Method: test. `test/core/comments/imageTarget.test.ts`, `test/session/imageComments.test.ts`.
- Criteria: every scenario above passes against `src/core/comments/imageTarget.ts` and `inFileFormat.ts`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
