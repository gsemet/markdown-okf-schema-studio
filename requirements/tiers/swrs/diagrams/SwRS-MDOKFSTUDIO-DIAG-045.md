---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-045
uuid: 67a093b8-afbc-4900-a4c8-55aaeb5f7cce
title: "Mermaid diagrams are shown compact unless the author sets a size"
description: "When Mermaid draws a diagram, Markdown OKF Studio SHALL draw it with
  the compact label size and spacings and show it scaled down, unless the diagram
  sets its own size, whose values then win."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
relates_to:
- SwRS-MDOKFSTUDIO-DIAG-001
scenarios:
- id: S1
  title: A diagram is compact by default
- id: S2
  title: A size the author sets wins
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mermaidFont.ts
- src/page/modules/mermaidAuthorSize.ts
- src/page/modules/mermaidDisplaySize.ts
- src/page/modules/mermaidPreview.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/page/mermaidCompact.test.ts
- test/page/modules/mermaidAuthorSize.test.ts
- test/page/modules/mermaidDisplaySize.test.ts
- test/page/modules/mermaidPreviewEntry.test.ts
- test/visual/diagramCompactScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Mermaid diagrams are shown compact unless the author sets a size

### Normative behavior

When Mermaid draws a diagram, Markdown OKF Studio SHALL draw it with the compact label size and spacings and show it scaled down, unless the diagram sets its own size, whose values then win.

### Scenario S1 (nominal): A diagram is compact by default

| Part | Outcome |
| --- | --- |
| Label size | drawn at 20px (`MERMAID_FONT_SIZE`, the one source of the measure element, the Mermaid configuration and the theme variables) and shown scaled down by `MERMAID_DISPLAY_SCALE` (0.7, one constant, the width and height of the image), so the text reads at 14px, never under 12px |
| Spacings | one constant of the page (`COMPACT_SPACINGS`), per diagram type, of at most 60 percent (rounded up) of Mermaid's defaults: flowchart, state and class node and rank spacing (30 for 50), flowchart padding and diagram padding, entity-relationship spacing and padding, sequence actor and box margins |
| Shown size | at least 20 percent smaller than before this change in width and in height, for a flowchart and a state diagram drawn with the same text; a picture is never enlarged by the scale and a wide one is still capped to the content column (scenario S6 of SwRS-MDOKFSTUDIO-DIAG-001) |
| Shown width | `:width:` sets the width the picture is shown at and nothing else (no display scale then): Mermaid gets the same configuration with and without it, so the drawing and its natural size are the same |

- GIVEN a flowchart and a state diagram with no init directive, front matter size or spacing of their own
- WHEN the page draws them
- THEN Mermaid is initialized with the 20px label size and those spacings, the labels are drawn at 20px and fit their boxes, and the image is shown at 0.7 of its drawn size, so its text reads at 14px and the picture is at least 20 percent smaller than the one of the 16px drawing with Mermaid's own spacings
- AND the spacings and the display scale are part of the key of the drawing, so a diagram drawn with other values is drawn again

### Scenario S2 (boundary): A size the author sets wins

- GIVEN a diagram whose own `%%{init}%%` directive or front matter `config:` sets `themeVariables.fontSize` (for example 28px), or any spacing
- WHEN the page draws it
- THEN Mermaid merges the author's values over the page's, so each value the author sets wins and the others keep the compact ones, and the labels are measured at the author's font size (the measure element takes it as its own size) so none is cut, and the picture is shown as drawn, with no display scale (the author's size is the size the reader sees)

### Verification notes

- Method: test/page/mermaidCompact.test.ts (headless Chromium: a state diagram and a flowchart are smaller than on main at commit 970f3d09, with labels drawn at 20px and read at 14px, shown at least 20 percent smaller than on main, none cut; one with an init font size of 28px is drawn and shown at 28px; `:width:` changes the shown width only)
- Method: test/page/modules/mermaidPreviewEntry.test.ts (the 20px size and the spacings given to Mermaid, each at most 60 percent of its default read from the installed package; the image shown at the display scale, not scaled again with a width or an own size; the author's font size set on the measure element)
- Method: test/page/modules/mermaidDisplaySize.test.ts (the size of a drawing from its viewBox, times the scale)
- Method: test/page/modules/mermaidAuthorSize.test.ts (the font size an init directive or front matter sets)
- Method: test/visual/diagramCompactScenarios.ts (visual scenarios diagrams v39 to v42: the same diagrams in light, dark, cream and high contrast)
- Method: test/core/preview/previewStyles.test.ts (the effective label size is at least 12px)
- Criteria: the 20px label size, the compact spacings and the display scale are given to Mermaid; a size the author sets wins and the picture is then shown as drawn; the picture is never enlarged by the scale and a wide one is still capped to the content column.

### Known issues

- Known issue: The default layout of Mermaid 12.4 (elk) ignores `nodeSpacing` and `rankSpacing` and its default look sizes the nodes itself: the spacings of S8 take effect for the layouts that read them (a diagram that sets `layout: dagre`), for entity-relationship padding and sequence margins; a flowchart or a state diagram is made smaller by drawing it larger and showing it scaled down. The scale also shrinks the spacings, the borders and the shadow by the same factor (a 1px border is shown at 0.7px).

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-001: the figure and the picture that this size applies to

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
- Relates to:
  - [SwRS-MDOKFSTUDIO-DIAG-001](SwRS-MDOKFSTUDIO-DIAG-001.md): Mermaid fences become inert diagram pictures
<!-- okf:links:end -->
