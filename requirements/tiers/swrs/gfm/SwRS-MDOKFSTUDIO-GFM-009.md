---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-009
uuid: 5a915238-f748-40fd-b42b-c4494c91bbbc
title: Diff blocks show additions and deletions
description: When a diff or patch block is shown, Markdown OKF Studio SHALL mark
  each line that starts with a plus as an addition and each line that starts
  with a minus as a deletion, keeping the literal markers, in a full-width
  panel.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-001
depends_on: []
scenarios:
- id: S1
  title: Additions and deletions are marked
- id: S2
  title: The first character decides the mark
- id: S3
  title: The panel is full width, bordered on the dark code background
- id: S4
  title: A nested diff block keeps the look
- id: S5
  title: Forced-colours mode uses system colours
- id: S6
  title: Outside forced-colours mode the theme colours apply
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/core/render/highlight.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/core/render/highlight.test.ts
- test/page/gfmLayoutInChromium.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Diff blocks show additions and deletions

### Normative behavior

When a diff or patch block is shown, Markdown OKF Studio SHALL mark each line that starts with a plus as an addition and each line that starts with a minus as a deletion, keeping the literal markers, in a full-width panel.

### Scenario S1 (nominal): Additions and deletions are marked

- GIVEN a `diff` block with one `+` line, one `-` line and one context line
- WHEN the preview renders it
- THEN the `+` line shows as an addition, the `-` line as a deletion and the context line is unmarked, all with their markers

### Scenario S2 (boundary): The first character decides the mark

| Line | Outcome |
| --- | --- |
| `+x` | Addition, marker kept in the text |
| `-x` | Deletion, marker kept in the text |
| `--- a/f` (file header) | Deletion, like an ordinary `-` line |
| `+++ b/f` (file header) | Addition, like an ordinary `+` line |
| context line starting with a space | Unmarked |
| empty line | Unmarked |
| `@@ -1 +1 @@` | Unmarked |
| `diff --git` header line | Unmarked |

A two-file diff has two deletion and two addition lines; `patch` blocks are marked the same way as `diff` blocks.

### Scenario S3 (nominal): The panel is full width, bordered on the dark code background

- GIVEN a `diff` block in a prose paragraph context
- WHEN the preview renders it
- THEN the panel spans the block width; with the dark code background, the default, it has a 1 px border and 4 px corners, and with the dark code background off it has square corners and no border

### Scenario S4 (boundary): A nested diff block keeps the look

- GIVEN a `diff` block nested in a list or admonition
- WHEN the preview renders it
- THEN the panel spans its container width with the same look as in S3

### Scenario S5 (nominal): Forced-colours mode uses system colours

- GIVEN forced-colours mode is active and a diff block is shown
- WHEN the preview renders it
- THEN additions use the system Highlight colours and deletions the system Mark colours

### Scenario S6 (boundary): Outside forced-colours mode the theme colours apply

- GIVEN forced-colours mode is inactive
- WHEN the preview renders the same block
- THEN the theme-aware addition and deletion colours apply instead

### Verification notes

- Method: test/core/render/highlight.test.ts (marks per line, file header lines, literal markers, `diff` and `patch` fences)
- Method: test/core/preview/previewStyles.test.ts (the base rules of the panel, the theme tints, forced-colours rules)
- Method: test/page/gfmLayoutInChromium.test.ts, a real Chromium page (width, border and corners of a top-level, a list and an admonition diff block, with the dark code background on and off)
- Method: test/visual/scenarioDefinitions1.ts (diff visual scenarios: marks and panel)
- Criteria: line classes match the first character and the markers stay in the text; two deletion and two addition lines for a two-file diff; width equal to the container; computed border 1 px and radius 4 px with the dark code background, none and 0 without it; the Highlight and Mark rules exist inside the forced-colours media query for both line classes

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-015: wraps diff blocks into lines
- SwRS-MDOKFSTUDIO-GFM-008: colours addition and deletion tokens from the VS Code theme

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-001](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-001.md): A reader reads highlighted and diff code
<!-- okf:links:end -->
