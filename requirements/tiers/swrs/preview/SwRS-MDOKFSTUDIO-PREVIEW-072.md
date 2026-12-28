---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-072
uuid: aaaa3770-12ec-434b-83d7-5731067a9b99
title: The toolbar bottom edge is published for the sticky palette
description: While the floating toolbar shares horizontal space with the text
  column, Markdown OKF Studio SHALL publish the bottom edge of the toolbar, with
  a small margin, so that the sticky palette stays below it, and publish none
  otherwise.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-006
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-019
scenarios:
- id: S1
  title: Palette bottom edge of the first-block editor
- id: S2
  title: Toolbar bottom edge for the sticky palette
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/firstClearance.ts
tested_in_files:
- test/page/modules/firstClearance.test.ts
default_owner_email: gaetan@xeberon.net
---

## The toolbar bottom edge is published for the sticky palette

### Normative behavior

While the floating toolbar shares horizontal space with the text column, Markdown OKF Studio SHALL publish the bottom edge of the toolbar, with a small margin, so that the sticky palette stays below it, and publish none otherwise.

### Scenario S1 (boundary): Palette bottom edge of the first-block editor
| Input | Outcome |
| --- | --- |
| Column 0 to 900 px, toolbar 600 to 850 px reaching down to 84 px, open first-block editor (frame gives up 292 px) | --sphinx-preview-first-bar-bottom is 0px and the palette stays in the 40 px place, while --sphinx-preview-toolbar-bottom is 92px |
| 460 px column, toolbar 200 to 450 px reaching down to 84 px, open first-block editor (inset 0) | --sphinx-preview-first-bar-bottom is 92px, so the palette sticks below the toolbar |

### Scenario S2 (boundary): Toolbar bottom edge for the sticky palette
| Input | Outcome |
| --- | --- |
| 460 px column and a toolbar from 200 to 450 px ending at 84 px | --sphinx-preview-toolbar-bottom is 92px |
| 600 px column from 100 px and a toolbar from 800 px | The toolbar bottom is 0px |

### Verification notes

- The edge is the bottom edge of the toolbar plus 8 px, published as --sphinx-preview-toolbar-bottom (0 otherwise), and it is measured again with the clearance after the layout changes listed in the requirement it was split from.
- Method: test/page unit tests of the first-element clearance and the visual checks of the sticky palette.
- Criteria: the published value equals the toolbar bottom edge plus 8 px while the toolbar shares horizontal space with the column.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-019: the first-element clearance that keeps the first control clear of the toolbar, which stays in the requirement it was split from.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-006](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-006.md): A reader sees every document start clear of the top and the toolbar
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-019](SwRS-MDOKFSTUDIO-PREVIEW-019.md): A control under the floating toolbar moves or narrows out of its way
<!-- okf:links:end -->
