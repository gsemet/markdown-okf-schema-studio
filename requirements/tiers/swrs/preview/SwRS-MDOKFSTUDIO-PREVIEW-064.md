---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-064
uuid: 1bf95932-5bcf-4b93-8151-400fc118d94d
title: The toolbar rows unroll and roll up as one block
description: When the reader expands or collapses the toolbar, Markdown OKF
  Studio SHALL unroll or roll up rows 2 to 4 as one block, and show them without
  motion when the user prefers reduced motion.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-010
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-075
scenarios:
- id: S1
  title: Rows 2 to 4 unroll and roll up as one block
- id: S3
  title: Reduced motion
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/pageChromeStyles.ts
- src/core/preview/styles/propertiesStyles.ts
- src/page/modules/toolbarCollapse.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/page/modules/toolbarCollapse.test.ts
default_owner_email: gaetan@xeberon.net
---

## The toolbar rows unroll and roll up as one block

### Normative behavior

When the reader expands or collapses the toolbar, Markdown OKF Studio SHALL unroll or roll up rows 2
to 4 as one block, and show them without motion when the user prefers reduced motion.

### Scenario S1 (nominal): Rows 2 to 4 unroll and roll up as one block
- GIVEN a preview with the toolbar
- WHEN the reader presses the chevron
- THEN rows 2 to 4 get the animating mark before the hidden attribute changes, unroll (from zero height, fading in) or roll up (height and opacity to zero) together over 160 ms, and lose the mark at the end
- AND the layout is measured again when the mark goes, 200 ms after the last change, also after the load hint

### Scenario S3 (refusal): Reduced motion
- GIVEN the user prefers reduced motion
- WHEN the page starts or the chevron is pressed
- THEN the rows are shown or hidden without animation and without the hint

### Verification notes
- Method: test/page/modules/toolbarCollapse.test.ts (marks, hint timing, cancel, chevron click or key during the hint, once per panel, saved choice, reduced motion)
- Method: test/page/runtimeToolbarHint.test.ts (the ready and scroll state snapshots keep the "hint shown" mark; a page started from the saved state shows no hint)
- Method: test/core/preview/previewStyles.test.ts, tests "CR 162: the toolbar rows unroll as one block, only under the animating mark" and "CR 162: reduced motion turns off the tooltip slide-in and the toolbar rows unroll"
- Criteria: the animating mark precedes the hidden change; the hint starts two frames after the page starts and lasts 700 ms; nothing is posted; the stylesheet animates height and opacity over the 160 ms time under the mark only
- The motion lasts 160 ms (height and fade); the layout is measured again 200 ms after the last change.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-075: the unroll of the toolbar rows when the reader presses the chevron, split from this requirement.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-010](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-010.md): A reader finds the toolbar in four rows and keeps it collapsed
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-075](SwRS-MDOKFSTUDIO-PREVIEW-075.md): A collapsed toolbar unrolls once as a hint when a panel opens
<!-- okf:links:end -->
