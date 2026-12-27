---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-031
uuid: 3ba79ec3-29e2-4373-8399-13bb93a74c34
title: "An Excalidraw drawing follows the preview theme and redraws on change"
description: "When the preview theme or the source of an Excalidraw drawing changes,
  Markdown OKF Studio SHALL draw the scene again in the colours of the theme on a
  transparent background."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-006
scenarios:
- id: S1
  title: The drawing takes the colours of the preview theme
- id: S2
  title: A theme or source change draws again
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/diagramRuntime.ts
- src/page/modules/excalidrawPreview.ts
- src/page/modules/motion.ts
tested_in_files:
- test/page/excalidrawPage.test.ts
- test/page/modules/diagramRuntime.test.ts
- test/visual/excalidrawScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## An Excalidraw drawing follows the preview theme and redraws on change

### Normative behavior

When the preview theme or the source of an Excalidraw drawing changes, Markdown OKF Studio SHALL draw the scene again in the colours of the theme on a transparent background.

### Scenario S1 (nominal): The drawing takes the colours of the preview theme

| Preview theme | Drawing |
| --- | --- |
| light (cream or white palette) | the scene as drawn, on a transparent background |
| dark | the scene with the dark filter of Excalidraw (`invert` and `hue-rotate`), on a transparent background, so the page background shows |

### Scenario S2 (boundary): A theme or source change draws again

- GIVEN a drawn Excalidraw figure
- WHEN the theme switches between light and dark, or the scene text changes
- THEN the figure is drawn again for the new theme or text, and a drawing already made for the same theme, scene and options is shown without being drawn twice

### Verification notes

- Method: test/page/excalidrawPage.test.ts (light and dark drawings differ by the filter, the cache key follows the theme, a return to the first theme shows the first picture)
- Method: test/page/modules/diagramRuntime.test.ts `after the toolbar's theme switch a drawing is drawn again once the colours have faded`, `a drawing pass while the colours fade does not hide the theme change from the drawings made before` and `a second theme click within the fade leaves no drawing made during the fade in the other variant` (the toolbar button with animations on)
- Method: test/visual (the diagrams scenarios v23 cream and v24 dark)
- Criteria: the dark drawing holds the filter, the light one does not; neither paints a background.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-003: diagrams are drawn once per source and theme

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-006](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-006.md): A writer reads an Excalidraw drawing in the page
<!-- okf:links:end -->
