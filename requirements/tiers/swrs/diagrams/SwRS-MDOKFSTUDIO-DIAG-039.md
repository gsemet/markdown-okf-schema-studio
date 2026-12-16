---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-039
uuid: 79983085-f403-44b1-8a90-57b9ce47784a
title: "A draw.io drawing follows the preview theme and redraws on change"
description: "When the preview theme is dark, Markdown OKF Studio SHALL draw a draw.io
  diagram in the dark variant that its adaptive colours mode gives, or on a white
  panel when the mode is none, and draw it again when the theme or the source changes."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-008
scenarios:
- id: S1
  title: The dark preview draws the dark variant, or a white panel for none
- id: S2
  title: A change of theme draws again
- id: S3
  title: The picture is transparent
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/page/modules/drawioPreview.ts
tested_in_files:
- test/page/drawioCsp.test.ts
- test/page/drawioExport.test.ts
- test/page/drawioPage.test.ts
- test/visual/drawioScenarios.ts
---

## A draw.io drawing follows the preview theme and redraws on change

### Normative behavior

When the preview theme is dark, Markdown OKF Studio SHALL draw a draw.io diagram in the dark variant that its adaptive colours mode gives, or on a white panel when the mode is none, and draw it again when the theme or the source changes.

### Scenario S1 (nominal): The dark preview draws the dark variant, or a white panel for none

| Diagram | Light preview | Dark preview |
| --- | --- | --- |
| `adaptiveColors="auto"` (the default) | drawn as saved; the picture says `color-scheme: light` | the colours that draw.io leaves to the theme are drawn light on dark, the colours the diagram sets itself are kept; the picture says `color-scheme: dark` |
| `adaptiveColors="simple"` | as auto | as auto: light strokes and text on a dark fill |
| `adaptiveColors="none"` | drawn as saved | drawn as saved, with a white panel behind it that covers the drawing, so its dark lines stay readable; the picture says `color-scheme: light` |

The preview's theme is read from the page; no setting is added.

### Scenario S2 (boundary): A change of theme draws again

- GIVEN a drawn draw.io diagram
- WHEN the preview theme changes, or the text of the diagram changes
- THEN the diagram is drawn again for the new theme or text, and a return to a theme already drawn shows the first picture again, with no second draw of a picture the runtime already holds for the same theme, text and page

### Scenario S3 (boundary): The picture is transparent

- GIVEN a diagram that saves a page colour (`background`, `pageColor`)
- WHEN it is drawn in any theme
- THEN that colour is not in the picture: the page of the preview shows through

### Verification notes

- Method: test/page/drawioCsp.test.ts (the colours in pixels, dark and light, for auto and none), test/page/drawioPage.test.ts (the theme change and the return; the declared background is not drawn), test/page/drawioExport.test.ts (the picture in an exported page, light and dark)
- Criteria: the scheme of the picture follows the table; the colour of a declared background is not in the picture.
- Detail: the dark variant comes from the adaptiveColors mode of the file; a white panel is used when the mode is none.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-031: the redraw and the cache of the common runtime
- SwRS-MDOKFSTUDIO-DIAG-027: an exported drawing is the picture the preview shows

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-008](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-008.md): A writer reads a draw.io diagram in the page
<!-- okf:links:end -->
