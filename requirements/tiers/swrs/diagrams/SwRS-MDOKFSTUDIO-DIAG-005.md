---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-005
uuid: 309dea1a-1462-48cf-a653-8f69219c50c4
title: "The Mermaid action inserts a starter flowchart in GFM mode"
description: "When a writer picks Mermaid in the GFM edition palette or slash menu,
  Markdown OKF Studio SHALL insert a starter flowchart fence after the paragraph that holds the caret,
  set apart from the text around it, with the label Start selected."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
scenarios:
- id: S1
  title: Insert after text
- id: S2
  title: Empty document
- id: S3
  title: GFM mode offers Mermaid
- id: S4
  title: Other palette modes do not offer Mermaid
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/palette/paletteActions.ts
- src/page/modules/blockEditActions.ts
tested_in_files:
- test/core/palette/paletteActions.test.ts
- test/core/render/mystPaletteRendering.test.ts
- test/page/modules/editActions.test.ts
- test/page/modules/editPalette.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/modules/slashMenu.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The Mermaid action inserts a starter flowchart in GFM mode

### Normative behavior

When a writer picks Mermaid in the GFM edition palette or slash menu, Markdown OKF Studio SHALL insert a starter flowchart fence after the paragraph that holds the caret, set apart from the text around it, with the label Start selected.

### Scenario S1 (nominal): Insert after text

- GIVEN the caret at the end of a paragraph
- WHEN the writer picks Mermaid
- THEN a blank line and the fenced mermaid flowchart are inserted after the paragraph and the word Start is selected

### Scenario S2 (boundary): Empty document

- GIVEN an empty document
- WHEN the writer picks Mermaid
- THEN the fence is inserted with no leading blank line and the word Start is selected

### Scenario S3 (nominal): GFM mode offers Mermaid

- GIVEN the edition palette in GFM mode on a block selection
- WHEN the palette is shown and the writer types /diagram in the slash menu
- THEN a one-click Mermaid button with the tooltip "Mermaid diagram" is in the GitHub group and the slash menu finds Mermaid first; the slash aliases are diagram, chart, graph and flowchart

### Scenario S4 (refusal): Other palette modes do not offer Mermaid

- GIVEN the palette in Strict or MyST mode
- WHEN the palette is shown
- THEN no Mermaid action is offered and no button inserts a {mermaid} directive

### Verification notes

- Method: test/core/render/mystPaletteRendering.test.ts (insert after text, empty document: the inserted text renders as a Mermaid diagram figure)
- Method: test/page/modules/editActions.test.ts (insert after text, empty document: the edit action)
- Method: test/core/palette/paletteActions.test.ts (GFM mode offers Mermaid, other modes: the registry entry lists mode gfm only)
- Method: test/page/modules/editPalette.test.ts (GFM mode offers Mermaid, other modes do not: the palette)
- Method: test/page/modules/slashMenu.test.ts (the aliases diagram, chart, graph and flowchart resolve to Mermaid)
- Method: test/page/modules/sampleInsertion.test.ts (the flowchart with the caret in the middle of a paragraph, and with a selection).
- Criteria: The inserted text renders as a Mermaid diagram figure; the registry entry lists mode gfm only and the aliases resolve to it.
- Detail: the starter block is a fenced mermaid block with a top-down flowchart from a node labelled Start to a node labelled End, the label Start selected.

### Known issues

- Known issue: The palette and slash registry rows belong to palette-slash; this requirement owns the inserted content.
- Known issue: No button exists for the {mermaid} directive in the MyST palette mode.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
