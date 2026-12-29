---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-098
uuid: 66ee8a92-da4c-487c-a01c-4294ac6ed632
title: "The Math button writes the selection as inline or display math"
description: "When the writer presses Math and chooses inline, display or aligned
  from its menu, Markdown OKF Studio SHALL write the selection, or a sample, as an inline equation, a display equation block or an aligned equation block, a sample block going after the paragraph that holds the caret."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-019
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-078
scenarios:
- id: S1
  title: The menu
- id: S2
  title: Inline
- id: S3
  title: Block
- id: S4
  title: Samples with no selection
- id: S5
  title: Unknown kind
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/palette/paletteActions.ts
- src/page/modules/blockEditActions.ts
tested_in_files:
- test/page/modules/editActions.test.ts
- test/page/modules/editPalette.test.ts
- test/page/modules/sampleInsertion.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Math button writes the selection as inline or display math

### Normative behavior

When the writer presses Math and chooses inline, display or aligned from its menu, Markdown OKF Studio SHALL write the selection, or a sample, as an inline equation, a display equation block or an aligned equation block, a sample block going after the paragraph that holds the caret.

### Scenario S1 (nominal): The menu

- GIVEN the MyST mode
- WHEN the writer presses Math
- THEN the menu has the three entries with the values inline, display and aligned, and the tooltip reads Math (choose inline, display or aligned)

### Scenario S2 (nominal): Inline

- GIVEN the text a b c with b selected
- WHEN Inline is chosen
- THEN the text is `a $b$ c` with b selected

### Scenario S3 (nominal): Block

- GIVEN the caret after Intro
- WHEN Aligned is chosen
- THEN a `$$` block with the align environment and the sample a &= b follows Intro after a blank line, with the sample selected

### Scenario S4 (boundary): Samples with no selection

| Kind | Sample written with no selection |
| --- | --- |
| Inline | x |
| Display | E = mc^2 |
| Aligned | a &= b |

### Scenario S5 (refusal): Unknown kind

- GIVEN the argument bogus
- WHEN the math action runs
- THEN no edit is produced

### Verification notes

- Method: test/page/modules/editActions.test.ts, through test/page/modules/editActions.test.ts (unit tests "the MyST actions are myst-only with no shortcut; sub and sup also work in a cell": scenario The menu; "math inline, display and aligned": scenarios Inline, Block, Samples with no selection and Unknown kind, the argument bogus)
- Method: test/page/modules/sampleInsertion.test.ts (display and aligned samples with the caret in the middle of a paragraph).
- Criteria: The tooltip reads Math (choose inline, display or aligned); with no selection the inline sample is x and the display sample is E = mc^2.
- Details: the menu entries are Inline $…$, Display $$ and Aligned; an inline equation is written $text$, a display equation as a $$ block, an aligned equation as a $$ block with a begin and end align environment; any other kind is refused (scenario Unknown kind).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-019](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-019.md): A writer inserts MyST constructs
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-078](SwRS-MDOKFSTUDIO-EDIT-078.md): A palette popover opens in the frame and closes on Escape or typing
<!-- okf:links:end -->
