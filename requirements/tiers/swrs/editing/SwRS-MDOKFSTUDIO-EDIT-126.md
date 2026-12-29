---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-126
uuid: c1497b7b-91bf-4ec8-b5db-eac213db783a
title: "The Grid form writes a MyST grid of cards after the paragraph"
description: "When the writer chooses Grid in the MyST palette or the slash menu,
  Markdown OKF Studio SHALL open a form for the grid columns, gutter, number of cards
  and the header, footer and link of each card and, on Insert, write a grid directive
  holding that many card directives after the paragraph that holds the caret."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-019
scenarios:
- id: S1
  title: Open the form and insert
- id: S2
  title: Refusals and cancel
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/palette/paletteActions.ts
- src/page/features/editorChrome.ts
- src/page/modules/cardGridDirectives.ts
- src/page/modules/directivePanel.ts
tested_in_files:
- test/page/modules/cardGridDirectives.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/runtimeDirectiveForms.test.ts
- test/visual/cardGridFormScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The Grid form writes a MyST grid of cards after the paragraph

### Normative behavior

When the writer chooses Grid in the MyST palette or the slash menu, Markdown OKF Studio SHALL open a form for the grid columns, gutter, number of cards and the header, footer and link of each card and, on Insert, write a grid directive holding that many card directives after the paragraph that holds the caret.

### Scenario S1 (nominal): Open the form and insert

- GIVEN a block editor in the MyST palette mode
- WHEN the writer presses the Grid button, or chooses Grid in the slash menu (the typed /query is removed first)
- THEN a form opens under the palette with the fields Columns, Gutter, Cards, Headers, Footers and Links; Insert writes a {grid} directive after the paragraph that holds the caret, with the columns as its argument, a :gutter: option when the gutter is filled, and one {grid-item-card} per requested card, and selects the title of the first card. Headers, Footers and Links hold one entry per card, separated by |: entry N of Links becomes the :link: option of card N, entry N of Headers its header line above a ^^^ separator and entry N of Footers its footer line under a +++ separator after the body (a grid card takes no :header: or :footer: option, unlike the Card form of SwRS-MDOKFSTUDIO-EDIT-125), and an empty or missing entry leaves the option, line or separator out

### Scenario S2 (boundary): Refusals and cancel

| Input | Outcome |
| --- | --- |
| Columns that are not one to four numbers from 1 to 12 | The form stays open and says why; nothing is written |
| A gutter that is not a number from 0 to 5 (empty is allowed) | The form stays open and says why; nothing is written |
| A number of cards outside 1 to 24 | The form stays open and says why; nothing is written |
| Headers, Footers or Links with more entries than cards | The form stays open and says why; nothing is written |
| Escape or Cancel | The form closes and the text is unchanged |

The vertical bar character inside a value is read as the separator between cards.

### Verification notes

- Method: test/page/modules/cardGridDirectives.test.ts (generated MyST of the grid, including the per-card header, footer and link, and the validation of each field)
- Method: test/page/runtimeDirectiveForms.test.ts (the form opens from the toolbar button and from the slash menu, Insert writes the grid with the per-card options, an invalid value keeps the form open)
- Method: test/page/modules/sampleInsertion.test.ts (the grid with the caret in the middle of a paragraph, and with a selection).
- Criteria: The text written is the {grid} directive the renderer draws as a grid of cards, each with the header and footer typed in the form; the Grid button shows in the MyST and Full palette modes only.
- Details: the directives written are {grid} and {grid-item-card}.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-019](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-019.md): A writer inserts MyST constructs
<!-- okf:links:end -->
