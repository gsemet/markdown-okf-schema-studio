---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-105
uuid: 65b441d4-7c9d-4659-ba1c-9edf96e7da99
title: "The figure form edits the options of a figure and checks them"
description: "When the writer opens the figure form on a figure or a lone image, Markdown
  OKF Studio SHALL show a dialog with the figure fields, check them when the form
  is applied, and show each problem under its field while the form stays open and
  unchanged."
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
- SwRS-MDOKFSTUDIO-EDIT-137
scenarios:
- id: S4
  title: Fields of the form
- id: S5
  title: Form after inserting a figure
- id: S6
  title: Lone Markdown image
- id: S7
  title: Directive found for the form
- id: S8
  title: Keys that apply the form
- id: S9
  title: Problems under the fields
- id: S10
  title: Figure that cannot be edited and stale submit
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/figureDirective.ts
tested_in_files:
- test/integration/realWindowGaps.ts
- test/page/modules/figureDirective.test.ts
- test/page/paletteReq.requirements.test.ts
- test/page/runtimePaletteActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## The figure form edits the options of a figure and checks them

### Normative behavior

When the writer opens the figure form on a figure or a lone image, Markdown OKF Studio SHALL show a dialog with the figure fields, check them when the form is applied, and show each problem under its field while the form stays open and unchanged.

### Scenario S4 (nominal): Fields of the form

- GIVEN the caret in a figure
- WHEN the form opens
- THEN the dialog is named Edit figure, the fields Source with a Browse... button, Alt text, Caption, Legend, Width with the placeholder 60% or 300px, Align with None, Left, Center and Right, and Name are filled from the directive, and the Source field has the focus with its text selected; the fields carry the accessible names Source, Alt text, Caption, Legend, Width, Align and Name

### Scenario S5 (nominal): Form after inserting a figure

- GIVEN the Figure button pressed outside a figure and an image picked
- WHEN the directive is written
- THEN the form opens on it without another click, and the Caption field has the focus with its text selected

### Scenario S6 (nominal): Lone Markdown image

- GIVEN the caret in an image alone in its paragraph
- WHEN the form opens
- THEN the dialog is named Convert image to figure, its submit button reads Convert to figure and has the focus

### Scenario S7 (boundary): Directive found for the form

| Input | Outcome |
| --- | --- |
| a figure that holds another figure and the caret in the inner one | the inner directive is edited (the innermost figure that holds the caret) |
| the editor opened by Edit figure | the first figure of the text is edited |
| the caret in ![a](b.png) alone in its paragraph | the form converts that image |
| an image with other text in its paragraph | not a lone image, no figure |

### Scenario S8 (boundary): Keys that apply the form

| Input | Outcome |
| --- | --- |
| Enter in a one-line field (for example Width) | the form is applied |
| Cmd+Enter or Ctrl+Enter anywhere in the form | the form is applied |
| Enter in Caption or Legend | a line break is typed and the form is not applied |
| Enter on a button | keeps its own effect |
| Enter during an IME composition | ignored |

### Scenario S9 (refusal): Problems under the fields

| Input | Outcome |
| --- | --- |
| Width wide, applied | the message Use a number with px, %, em or rem, for example 60% or 300px. appears under Width (role alert), the field is aria-invalid and has the focus, the form stays open and the text is unchanged |
| widths 50, 50%, 12.5px, 3em, 2rem or an empty width | accepted, no problem reported (a non-negative number with an optional decimal part and the unit px, %, em, rem or none) |
| widths 50 %, -1px, 50pt, wide, 1.px | each refused with the width message |
| an empty Source | Choose or type the image path. under Source |
| a Source that is not on one line | The path is one line. |
| an Alt text that is not on one line | The alt text is one line. |
| a Name that is not on one line | The name is one line. |
| an Align that is not empty, left, center or right | Use left, center or right. |
| a Caption of more than one paragraph | The caption is one paragraph; put the others in the legend. |
| an empty Caption and a Legend | A legend needs a caption. under Legend |
| valid values | no message is shown and the directive is rewritten (see SwRS-MDOKFSTUDIO-EDIT-106) |

When several fields are invalid the first invalid field gets the focus.

### Scenario S10 (refusal): Figure that cannot be edited and stale submit

| Input | Outcome |
| --- | --- |
| the form asked for a figure whose first body line is --- (YAML option block) | the status line reads This figure uses a YAML option block: edit it in the text box. and the text is unchanged |
| the form asked with the caret in a plain paragraph | the status line reads No figure at the caret. |
| Apply pressed after the text of the text box changed from the text at the opening of the form (for example by a script) | the form closes and nothing is written |
| Apply pressed on the same text | the directive is written |

The range recorded at opening is never applied to a different text.

### Verification notes

- Method: test/page/runtimePaletteActions.test.ts (T32: a Markdown image alone in its paragraph converts to a figure; an invalid width shows an inline error and keeps the form open without editing; checks the fields, lone image and problems scenarios)
- Method: test/page/modules/figureDirective.test.ts (T32: the width pattern matches the renderer's; locateFigure finds the directive around the caret, or the first one, and sees a Markdown image alone in its paragraph; a YAML option block and other directives are not parsed; the other validation messages are asserted as validate results only; checks the directive, width and problems scenarios)
- Method: test/integration/realInput/editorWidgets.ts (scenarioFigureEditor, with its markers in test/integration/realInput/markers.ts; checks the fields and keys scenarios)
- Method: test/page/paletteReq.requirements.test.ts (a figure form submitted on a text that changed is closed without writing; checks the stale submit rows)
- Criteria: Only the width message is asserted by a panel test; the two status messages (YAML option block, No figure at the caret) are deduced from the code (openFigurePanel in src/page/features/editorChrome.ts) and not tested; parseFigure returns undefined for the YAML block and locateFigure returns undefined outside a figure or a lone image.
- Details: the form opens from the Edit figure button over a hovered figure in edit mode (SwRS-MDOKFSTUDIO-EDIT-137), or from Figure with the caret in a figure; its fields are Source, Alt text, Caption, Legend, Width, Align and Name.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-137: the Edit figure button over a hovered figure, which opens this form.
- SwRS-MDOKFSTUDIO-EDIT-106: what Apply writes.
- SwRS-MDOKFSTUDIO-EDIT-104: the Figure button and Browse.
- SwRS-MDOKFSTUDIO-MYST-009: the width pattern is the one the figure directive renderer uses.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-013](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-013.md): A writer inserts links, images, figures, tables and emoji with pickers
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
- Relates to:
  - [SwRS-MDOKFSTUDIO-EDIT-137](SwRS-MDOKFSTUDIO-EDIT-137.md): The Edit figure button opens the form of a hovered figure
<!-- okf:links:end -->
