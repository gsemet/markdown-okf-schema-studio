---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-066
uuid: 6d634dd5-2f89-4e90-8ce9-6e311c0a170c
title: Images and inline SVG take frames, diagrams and broken ones do not
description: When a reviewer comments on a picture, the page SHALL count and
  take frames on Markdown, reference, HTML, image directive and figure pictures,
  SVG files and inline SVG pictures, and take none on a diagram file, an undrawn
  SVG, a broken picture, a picture without a native size, included content, an
  open block editor or a footnote-leading picture.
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
  title: The pictures that count
- id: S2
  title: No frame is drawn
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileSource.ts
- src/core/comments/shownPictures.ts
- src/core/render/mystBlockTransforms.ts
- src/page/modules/imageDrawing.ts
- src/page/modules/imagePictures.ts
tested_in_files:
- test/core/comments/imageTarget.test.ts
- test/page/imageFramesInChromium.test.ts
- test/page/imageFramesShownInChromium.test.ts
- test/security/renderDepth.test.ts
default_owner_email: gaetan@xeberon.net
---

## Images and inline SVG take frames, diagrams and broken ones do not

### Normative behavior

When a reviewer comments on a picture, the page SHALL count and take frames on Markdown, reference,
HTML, image directive and figure pictures, SVG files and inline SVG pictures, and take none on a
diagram file, an undrawn SVG, a broken picture, a picture without a native size, included content,
an open block editor or a footnote-leading picture.

### Scenario S1 (nominal): The pictures that count

- GIVEN a Markdown image, a reference image, a raw `<img>` the preview keeps, the picture of an `{image}` or `{figure}` directive, any of these with an `.svg` file, an `svg` fence or a raw `<svg>` block the preview draws, one of them alone in a `<details>`, a `+++` section, a list item, a table cell, an admonition or a tab
- WHEN the host reads the source and the page reads its content
- THEN both count the same pictures in the same order, so the rank between the markers names the picture the reviewer drew on; a diagram file shown as an image, a `<svg>` inside a sentence and a `<svg>` the sanitizer refuses count for neither

### Scenario S2 (refusal): No frame is drawn

- GIVEN a diagram file, a picture that did not load, a picture with no native size, a picture in included content, a picture while a block editor is open or a picture that begins its line of a footnote, where the host writes no marker
- WHEN the reviewer drags on it
- THEN no frame is drawn and no Comment box opens

### Verification notes

- Method: test. `test/core/comments/imageTarget.test.ts`, `test/page/imageFramesInChromium.test.ts` (each picture form, host and page together), `test/page/imageFramesShownInChromium.test.ts`.
- Criteria: every scenario above passes.
- Detail: A footnote-leading picture is one that begins its line of a footnote.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
