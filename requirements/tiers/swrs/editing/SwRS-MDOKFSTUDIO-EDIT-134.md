---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-134
uuid: 3ed0dce7-4e64-40d6-a97f-57cf14a9c3a9
title: A click near a horizontal rule opens its editor
description: When a writer clicks just above or below the line of a horizontal
  rule in edit mode, Markdown OKF Studio SHALL open the block editor of the rule
  and leave the spacing around the rule unchanged.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-003
relates_to:
- SwRS-MDOKFSTUDIO-EDIT-005
scenarios:
- id: S1
  title: Click above or below the line
- id: S2
  title: Spacing unchanged
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/preview/styles/contentBlockStyles.ts
- src/core/preview/styles/editModeStyles.ts
- src/page/features/blockMoves.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/page/blockEditorInChromium.test.ts
- test/visual/deleteBlockBarScenarios.ts
---

## A click near a horizontal rule opens its editor

### Normative behavior

When a writer clicks just above or below the line of a horizontal rule in edit mode, Markdown OKF Studio SHALL open the block editor of the rule and leave the spacing around the rule unchanged.

### Scenario S1 (nominal): Click above or below the line

- GIVEN a rendered page with a horizontal rule and edit mode on
- WHEN the writer clicks 10 px above or below the line of the rule, anywhere across the column, its left edge included
- THEN the click lands on the rule and opens its block editor

### Scenario S2 (boundary): Spacing unchanged

- GIVEN the same page
- WHEN the rule is laid out
- THEN its 12 px of padding on each side is taken from its margin, so the distance between the surrounding blocks is the same as with a bare 1 px rule

### Verification notes

- Method: test/core/preview/previewStyles.test.ts (the hr rule has 12px padding, content-box and a margin reduced by the padding); visual scenarios palette-slash/v23-edit-bar-tooltip-rule-cream-900 and v24-edit-bar-tooltip-rule-dark-900 (element at 10 px above and below the line is the rule, box 25 px tall).
- Method: test/page/blockEditorInChromium.test.ts (the move and Delete block buttons of the insert point in front of a rule end above its zone at several zooms; under each kind of block, only the rule takes the pointer between the top of its zone and its line, at the left edge and at the x of each button; a click 10 px above the line at those places opens the rule; in front of other blocks the buttons keep their size); visual scenarios block-editing/v60-delete-block-bar-rule-light-900 and v61-delete-block-bar-rule-dark-900 (the bar above a rule).
- Criteria: The rule box is at least 24 px tall and document.elementFromPoint 10 px above and below its line returns the rule.
- Details: the horizontal rule box is 25 px tall: the 1 px line plus 12 px of transparent padding above and below, taken from the margin so that the page spacing is unchanged; a click within 12 px of the line opens the rule's block editor, which SwRS-MDOKFSTUDIO-EDIT-005 specifies. In front of a rule, the move and Delete block buttons of the insert point are less tall, so that they end above that zone.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-005: the click that opens the editor of a mapped block, which the rule is one of.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-003](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-003.md): A writer edits the raw Markdown of a block in a framed editor
- Relates to:
  - [SwRS-MDOKFSTUDIO-EDIT-005](SwRS-MDOKFSTUDIO-EDIT-005.md): A click or Enter on a mapped block opens its editor
<!-- okf:links:end -->
