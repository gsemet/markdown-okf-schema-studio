---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-073
uuid: e07509d3-c0d9-463d-baf5-258b09b85ac8
title: Every edit bar button shows the slide-in tooltip
description: While a block editor is open, Markdown OKF Studio SHALL show, when
  a writer hovers or focuses a button of its edit bar, the same sliding tooltip
  bubble as the floating toolbar, with the text of the button's title.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-017
scenarios:
- id: S1
  title: Hovering a button
- id: S2
  title: Shortcut in the tooltip
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/palette/paletteIcons.ts
- src/core/preview/styles/pageChromeStyles.markers.ts
- src/page/modules/editPalette.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/page/runtimeEditPalette.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
---

## Every edit bar button shows the slide-in tooltip

### Normative behavior

While a block editor is open, Markdown OKF Studio SHALL show, when a writer hovers or focuses a
button of its edit bar, the same sliding tooltip bubble as the floating toolbar, with the text of
the button's title.

### Scenario S1 (nominal): Hovering a button

- GIVEN a paragraph editor open with its edit bar
- WHEN the pointer rests on the Horizontal rule button
- THEN the button carries data-tooltip "Horizontal rule" and a bubble with that text slides in under it within 100 ms, as under a floating toolbar button

### Scenario S2 (boundary): Shortcut in the tooltip

- GIVEN the edit bar of a paragraph editor
- WHEN the buttons are built
- THEN each data-tooltip equals the title of its button, including the shortcut in parentheses (for example "Bold (Ctrl+B)") and the title stays for the accessible hint

### Verification notes

- Method: test/page/runtimeEditPalette.test.ts (T21b: every palette button carries a data-tooltip equal to its title); test/core/preview/previewStyles.test.ts (the edit bar tooltip rules); visual scenarios palette-slash/v23-edit-bar-tooltip-rule-cream-900 and v24-edit-bar-tooltip-rule-dark-900 (hovered button shows its bubble)
- Detail: every button of the edit bar carries the data-tooltip attribute with the text of its title.
- Criteria: Every direct button of the edit bar has a non-empty data-tooltip equal to its title; the computed ::after of the hovered button is visible, opaque and contains the button's name.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-017](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-017.md): A writer formats text with buttons and shortcuts
<!-- okf:links:end -->
