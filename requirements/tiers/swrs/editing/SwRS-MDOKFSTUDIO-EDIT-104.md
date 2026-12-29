---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-104
uuid: 70130425-9704-45c8-92b9-e57c3bec543e
title: "The Figure button writes a figure for a picked image"
description: "When the writer presses Figure outside a figure and picks an image,
  Markdown OKF Studio SHALL write a figure directive with the picked path, the file
  name as alt text, and the touched lines, or an empty line, as the caption, after the paragraph that holds the caret when nothing is selected."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-013
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-080
scenarios:
- id: S1
  title: Picked image
- id: S2
  title: Selection becomes the caption
- id: S3
  title: Fence and path
- id: S4
  title: Missing path
- id: S5
  title: Where Figure opens a dialog or the form
- id: S6
  title: Form opens after the pick
- id: S7
  title: Browse in the figure form
- id: S8
  title: Browse refused
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/editorChrome.ts
- src/page/modules/blockEditActions.ts
tested_in_files:
- test/integration/realWindowGaps.ts
- test/page/modules/editActions.test.ts
- test/page/modules/figureDirective.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/runtimePaletteActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Figure button writes a figure for a picked image

### Normative behavior

When the writer presses Figure outside a figure and picks an image, Markdown OKF Studio SHALL write a figure directive with the picked path, the file name as alt text, and the touched lines, or an empty line, as the caption, after the paragraph that holds the caret when nothing is selected.

### Scenario S1 (nominal): Picked image

- GIVEN the path pics/cat.png picked and the caret in the paragraph Intro
- WHEN the action runs
- THEN a directive `:::{figure} pics/cat.png` with `:alt: cat` and an empty caption line is inserted after a blank line, with the caret on the caption line

### Scenario S2 (nominal): Selection becomes the caption

- GIVEN the selected line A cat
- WHEN Figure runs with a picked path
- THEN the touched lines are the caption inside the directive

### Scenario S3 (boundary): Fence and path

| Input | Outcome |
| --- | --- |
| a selection that holds a fence of three colons | the outer fence has four colons (one colon more than the longest colon fence in the touched lines) |
| a selection without a colon fence | the outer fence has three colons (never shorter than three) |
| the path pics/cat.png | written as picked, with no angle brackets |

### Scenario S4 (refusal): Missing path

- GIVEN no path
- WHEN the action runs
- THEN no edit is produced

### Scenario S5 (boundary): Where Figure opens a dialog or the form

| Input | Outcome |
| --- | --- |
| the caret in a plain paragraph | the image dialog is requested (see SwRS-MDOKFSTUDIO-EDIT-109) |
| the caret inside a figure directive, or in a Markdown image alone in its paragraph | the figure form opens and no dialog is requested (see SwRS-MDOKFSTUDIO-EDIT-105) |
| the caret in nested figures | the deepest directive that holds the caret wins |

### Scenario S6 (nominal): Form opens after the pick

- GIVEN the caret in a plain paragraph and the Figure button pressed
- WHEN the host answers a path and the directive is written
- THEN the figure form opens at once on the new directive, with the Source and Alt text filled and the focus on the Caption field; Escape closes the form and keeps the inserted directive with its default values

### Scenario S7 (nominal): Browse in the figure form

- GIVEN the figure form open
- WHEN Browse is pressed and the host answers a path
- THEN the editor stays open, the Source field holds the path and has the focus

### Scenario S8 (refusal): Browse refused

- GIVEN the host refuses the pick
- WHEN the answer arrives
- THEN the Source field is unchanged and the reason is shown in the status line; a picked path that arrives after the form closed is ignored, and a refusal that arrives then still shows its reason

### Verification notes

- Method: test/page/modules/editActions.test.ts, with its markers in test/page/modules/editActions.test.ts (T31: figure inserts the directive with alt text and an empty caption line; figure keeps the touched lines as the caption and uses one more colon than the fences inside; checks the picked image, selection, fence and missing path scenarios)
- Method: test/page/runtimePaletteActions.test.ts (T32: the Figure button with the caret inside a figure opens the form, not the file dialog; the Figure button outside any figure still picks an image; Browse asks the host for an image, keeps the editor open, and fills Source; checks the where-Figure-opens and Browse scenarios)
- Method: test/page/runtimePaletteActions.test.ts (CR117: inserting a figure from a picked image opens the figure form on its caption; Escape keeps the inserted figure; checks the form-opens-after-the-pick scenario)
- Method: test/integration/realWindowGaps.ts (real window, image dialog stubbed: the form opens on the caption after the pick, a caption typed and applied is saved)
- Method: test/page/modules/sampleInsertion.test.ts (the figure with the caret in the middle of a paragraph).
- Criteria: The path is written as picked, with no angle brackets; the outer fence is never shorter than three colons.
- Details: the host answers a path to the page; the alt text is the option :alt:.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-109: the host image picker that answers the path.
- SwRS-MDOKFSTUDIO-EDIT-105: the figure form.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-013](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-013.md): A writer inserts links, images, figures, tables and emoji with pickers
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-080](SwRS-MDOKFSTUDIO-EDIT-080.md): A palette action edits in one undo step or leaves the text as is
<!-- okf:links:end -->
