---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-137
uuid: 34977b87-fe01-468e-b5a9-786b8da060a2
title: The Edit figure button opens the form of a hovered figure
description: When the writer presses the Edit figure button shown over a hovered
  figure in edit mode, Markdown OKF Studio SHALL open the block editor of the
  figure and, once its source arrives, the figure form.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-013
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
relates_to:
- SwRS-MDOKFSTUDIO-EDIT-105
scenarios:
- id: S1
  title: Edit figure button
- id: S2
  title: Edit figure button hidden
- id: S3
  title: Edit figure button next to the preview controls
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/page/features/editorChrome.ts
- src/page/modules/figurePanel.ts
tested_in_files:
- test/integration/realInput/editorWidgets.ts
- test/page/figureEditButtonClearance.test.ts
- test/page/runtimePaletteActions.test.ts
- test/visual/capture_figure_button.py
- test/visual/scenarioDefinitions1.ts
---

## The Edit figure button opens the form of a hovered figure

### Normative behavior

When the writer presses the Edit figure button shown over a hovered figure in edit mode, Markdown OKF Studio SHALL open the block editor of the figure and, once its source arrives, the figure form.

### Scenario S1 (nominal): Edit figure button

- GIVEN edit mode on and the pointer over a figure
- WHEN the writer presses Edit figure, shown at the top right of the figure
- THEN the block editor of the figure opens and, once its source arrives, the figure form; while the editor of the figure is open the button is hidden

### Scenario S2 (boundary): Edit figure button hidden

| Input | Outcome |
| --- | --- |
| edit mode off | the button is hidden |
| a scroll | the button follows the hovered figure and stays shown |
| the pointer over another element | the button is hidden |
| a press on the button | the focus never moves |

The button is a child of the body placed with the CSSOM, so a content patch never removes it.

### Scenario S3 (boundary): Edit figure button next to the preview controls

- GIVEN edit mode on, a figure whose top right is covered by the fixed preview controls, and no room under them inside the figure (a figure shorter than the controls' bottom edge, in a pane about 420 px wide)
- WHEN the pointer is over the figure
- THEN the Edit figure button is placed left of the preview controls, inside the figure, so a press on it reaches the button and not a control

A figure with room below the controls keeps the button at its top right, below them.

### Verification notes

- Method: test/page/runtimePaletteActions.test.ts (T32: hovering a figure in edit mode shows Edit figure, outside edit mode it does not; Edit figure opens the block editor and, once the source arrives, the form).
- Method: test/page/figureEditButtonClearance.test.ts (a figure shorter than the preview controls gets the button left of them, a taller one keeps it at its top right) and the visual scenario palette-slash/v29-edit-figure-button-narrow-cream-420 (check_edit_figure_button in test/visual/capture_figure_button.py: at 420 px a 93 px high figure 60 and 140 px under the top of the pane; the point at the button's centre is the button, the press opens the form and the form clears the palette; fails when the button stays under the controls)
- Criteria: the button is shown over a hovered figure in edit mode only, never takes the focus, and a press opens the block editor of the figure and then the form of SwRS-MDOKFSTUDIO-EDIT-105.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-105: the figure form that the button opens.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-013](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-013.md): A writer inserts links, images, figures, tables and emoji with pickers
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
- Relates to:
  - [SwRS-MDOKFSTUDIO-EDIT-105](SwRS-MDOKFSTUDIO-EDIT-105.md): The figure form edits the options of a figure and checks them
<!-- okf:links:end -->
