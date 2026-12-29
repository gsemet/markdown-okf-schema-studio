---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-125
uuid: 1a337252-7ad1-4556-8a92-df4651e8b26e
title: "The Card form writes a MyST card after the paragraph"
description: "When the writer chooses Card in the MyST palette or the slash menu,
  Markdown OKF Studio SHALL open a form for the card title, header, footer and link
  and, on Insert, write a card directive with the filled options after the paragraph that holds the caret."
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
  title: Cancel, empty title and line breaks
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

## The Card form writes a MyST card after the paragraph

### Normative behavior

When the writer chooses Card in the MyST palette or the slash menu, Markdown OKF Studio SHALL open a form for the card title, header, footer and link and, on Insert, write a card directive with the filled options after the paragraph that holds the caret.

### Scenario S1 (nominal): Open the form and insert

- GIVEN a block editor in the MyST palette mode
- WHEN the writer presses the Card button, or chooses Card in the slash menu (the typed /query is removed first)
- THEN a form opens under the palette with the fields Title, Header, Footer and Link; Insert writes a {card} directive after the paragraph that holds the caret, with a :header:, :footer: and :link: option for each filled field, an empty field leaving its option out, and selects the body placeholder

### Scenario S2 (boundary): Cancel, empty title and line breaks

| Input | Outcome |
| --- | --- |
| Escape or Cancel | The form closes and the text is unchanged |
| Empty Title | The directive is written as {card} without an argument |
| A value with line breaks or runs of spaces | It is written on one line with single spaces |
| The text typed in the text box while the form is open | The form closes |

### Verification notes

- Method: test/page/modules/cardGridDirectives.test.ts (generated MyST of the card for each option and for the empty values)
- Method: test/page/runtimeDirectiveForms.test.ts (the form opens from the toolbar button and from the slash menu, Insert writes the card, Escape or Cancel leaves the text unchanged, typing in the text box closes the form)
- Method: test/page/modules/sampleInsertion.test.ts (the card with the caret in the middle of a paragraph, and with a selection).
- Criteria: The text written is the {card} directive the renderer draws as a card; the Card button shows in the MyST and Full palette modes only.
- Details: the directive written is {card}, with a :header:, :footer: and :link: option for each filled field.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-019](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-019.md): A writer inserts MyST constructs
<!-- okf:links:end -->
