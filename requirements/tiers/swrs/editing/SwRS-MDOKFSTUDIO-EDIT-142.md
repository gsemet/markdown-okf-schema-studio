---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-142
uuid: 5f078709-4ebe-41bf-97f1-f23792db3993
title: A double-click edits the text of a Mermaid box or arrow
description: When a reader double-clicks a box or a labelled arrow of a document's Mermaid diagram in reading mode, or presses Edit on it once picked, Markdown OKF Studio SHALL open a field holding its label and write the saved text so that Mermaid draws it and every other element is unchanged, or refuse with a reason and change nothing.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-009
depends_on:
- SwRS-MDOKFSTUDIO-REVIEW-087
- SwRS-MDOKFSTUDIO-REVIEW-088
- SwRS-MDOKFSTUDIO-REVIEW-091
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: A double-click opens the field on the label
- id: S2
  title: Enter saves, Escape and a press outside cancel
- id: S3
  title: Over a thread, with comments hidden or off
- id: S4
  title: Where no field opens
- id: S5
  title: Mermaid draws what was typed
- id: S6
  title: A box that shows its id gets a label
- id: S7
  title: One write keeps the threads of the element
- id: S8
  title: A text that is not written
- id: S9
  title: The page message of an edit
- id: S10
  title: Edit opens the same field
- id: S11
  title: The field takes the place of the label
derived_by: []
implemented_in_files:
- src/core/comments/diagramLabel.ts
- src/core/comments/diagramTextEdit.ts
- src/core/protocol/pageToHost.ts
- src/page/modules/diagramTextEdit.ts
- src/page/modules/diagramTextField.ts
- src/page/modules/diagramTooltip.ts
- src/page/runtime.ts
- src/session/features/diagramTextEdits.ts
tested_in_files:
- test/core/comments/diagramTextEdit.test.ts
- test/core/protocol/pageToHost.test.ts
- test/integration/realInput/diagramTextEdit.ts
- test/page/diagramTextEditInChromium.test.ts
- test/page/diagramTextInChromium.test.ts
- test/session/diagramTextEdit.test.ts
- test/visual/diagramPickScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A double-click edits the text of a Mermaid box or arrow

### Normative behavior

When a reader double-clicks a box or a labelled arrow of a document's Mermaid diagram in reading mode, or presses Edit on it once picked, Markdown OKF Studio SHALL open a field holding its label and write the saved text so that Mermaid draws it and every other element is unchanged, or refuse with a reason and change nothing.

### Scenario S1 (nominal): A double-click opens the field on the label

- GIVEN a `flowchart`, `graph`, `flowchart-elk`, `sequenceDiagram`, `classDiagram`, `classDiagram-v2`, `stateDiagram`, `stateDiagram-v2` or `erDiagram` diagram written in the document, drawn in reading mode
- WHEN the reader double-clicks a box, or an arrow that has a label
- THEN a field opens in the place of the label, focused, its text selected, and holds the label as it is drawn, without its syntax, with a `<br/>` as written; a box drawn with its id holds its id
- AND the pick and its buttons, and the popover of a thread, are gone, and no other element is outlined or picked and no comment box opens while the field is open
- AND the field stays over its element, with what was typed, on scroll and on a new render
- AND the field is no part of the content, of a Markdown copy or of an HTML export
- AND a single click does what it does without this requirement, and offers **Edit** as S10 says

### Scenario S2 (nominal): Enter saves, Escape and a press outside cancel

| In the field | Outcome |
| --- | --- |
| Enter on a changed text | the text is written, and the field closes once the host accepted it |
| Enter on an unchanged text | the field closes, nothing is written |
| Escape, or a press outside the field | the field closes, nothing is written, and that press picks nothing |
| Enter or Escape during a composition of an input method | the field stays, nothing is written |
| Enter on an empty text | the field stays with the text and shows "The text cannot be empty."; typing takes the reason away |

### Scenario S3 (nominal): Over a thread, with comments hidden or off

- GIVEN an element that has a thread, or none, with comments shown, hidden, or turned off (`preview.showComments`)
- WHEN the reader double-clicks it, even where the popover that the first click opened covers it
- THEN the field opens and the popover is closed
- AND with comments hidden or off a single click still offers no comment

### Scenario S4 (boundary): Where no field opens

| Case | On a double-click |
| --- | --- |
| edit mode, or a Studio that cannot write | no field |
| a block editor open, blocks selected, or a save in flight | no field |
| a group, an arrow without a label, or what is never an element (SwRS-MDOKFSTUDIO-REVIEW-088 S7), such as a note or a title | no field |
| a member, a method or an annotation of a class, an attribute of an entity | no field; the name of the box above them opens its field |
| another diagram type or kind, PlantUML included, a diagram that failed to draw, a diagram with more than 500 arrows | no field |
| included content, the old side of a comparison card | no field |
| a diagram kept in a `.mmd` file | as SwRS-MDOKFSTUDIO-EDIT-143 says |
| a label written over several source lines, or longer than 2000 characters | no field |
| a popover that holds a reply that is not sent | no field, the reply is kept |
| a text of a diagram was just written, and the page does not show the document with it yet | no field until the page shows it |

### Scenario S5 (nominal): Mermaid draws what was typed

- GIVEN a label in any written form of its diagram type, such as `-->|yes|` and `-- yes -->` in a flowchart, or the text after a colon
- WHEN a text that holds characters of the grammar of the diagram is saved
- THEN the label alone changes, with quotes or `#…;` entities where the grammar needs them, and Mermaid draws the typed text
- AND a typed `<br/>` is a line break
- AND what Mermaid would read as formatting, such as `**`, `_` or a leading `-` in a state or ER label, and `$$…$$` in any diagram, is drawn as typed; only a label written as a Markdown string stays Markdown
- AND the id, the shape, the arrow style, the classes and the `@{…}` properties are kept

### Scenario S6 (boundary): A box that shows its id gets a label

- GIVEN a box that is drawn with its id because no label is written
- WHEN a text is saved
- THEN a label is written in the form of the diagram type and the id is kept, such as `A["New text"]`, `participant A as New text`, `class A["New text"]`, `state "New text" as A` or an alias of an entity
- AND a declaration line is added only where the elements keep their order

### Scenario S7 (nominal): One write keeps the threads of the element

- GIVEN a diagram in a fence, in a list item or in a quote, with LF or CRLF lines, and threads on the edited element
- WHEN the text is saved, with comments shown or off
- THEN one edit of the document, its own undo step, changes the label and the stored target of each thread on the element, and nothing else
- AND a thread on one of several arrows between the same two ends stays on that arrow
- AND the indentation, the quote marks and the line endings are kept

### Scenario S8 (refusal): A text that is not written

| State at the save | Message shown beside the field, which keeps the typed text |
| --- | --- |
| the text is empty or only spaces | "The text cannot be empty." |
| the document changed, the element is no longer at its positions, or under the open field the source of its diagram changed, or a diagram with the same source was added or taken out | "The preview is out of date. Try again once it has refreshed." |
| a Markdown edit of a block is open | "Save or cancel the open Markdown edit before editing a diagram text." |
| the diagram with the new text would not have the same elements, in the same order, with the same kinds, ids, ends and other names, or would not draw the typed text | "This text cannot be written without changing the diagram. Nothing was changed." |
| VS Code did not apply the edit | "VS Code could not apply the diagram edit.", or the reason of a read-only file |

In each case the document is left byte for byte. A change elsewhere in the document, a scroll, a zoom or a redraw for the theme, which leave the source of the diagram as it was when the field opened, do not refuse the save.

### Scenario S9 (boundary): The page message of an edit

| `previewDiagramTextEdit` | Outcome |
| --- | --- |
| an edit id, the lines of the block, a diagram target and a text of at most 2000 characters | accepted; the host checks the element and the text |
| a text longer than 2000 characters, or no text, no edit id, an empty or reversed line range, or a target that is not of a diagram | dropped by the envelope check, nothing is changed |

### Scenario S10 (nominal): **Edit** opens the same field

- GIVEN a picked element (SwRS-MDOKFSTUDIO-REVIEW-091 S2)
- WHEN a double-click at the clicked point would open the field
- THEN the tooltip shows **Comment**, **Edit** and, below them, "Double-click to edit"
- AND **Edit**, named "Edit the text of this element", does what that double-click does: the tooltip goes and the field opens on the element, focused, its text selected
- AND otherwise the tooltip shows neither **Edit** nor the hint
- AND the buttons, the hint and **Set target** (SwRS-MDOKFSTUDIO-REVIEW-092) do not overlap and stay inside the window, and the tooltip does not cover the element when there is room above or below it
- AND the toolbar of the preview covers neither button nor **Set target**: where it would, the tooltip goes to the other side of the element, beside the toolbar or under it; in a window with none of these places clear, it stays where it was, under the toolbar

### Scenario S11 (nominal): The field takes the place of the label

| Aspect | While editing |
| --- | --- |
| Old label | not visible, no part of it, whatever the length of the typed text |
| Place | centred on the label itself, such as the name at the top of a class box, or the label of an arrow |
| Text | font family, size, weight, style, line height and colour of the drawn label, at the zoom shown; centred |
| Smallest size | 11 CSS pixels, when the diagram is shown so small that its labels are below that |
| Background | the fill of the shape; for an arrow, the background of its label; the page background when the fill is not one plain colour |
| Outline | one line of 1 CSS pixel at most, no shadow and no input background; the shape stays visible around it |
| Long text | the field widens with the text up to the width at which Mermaid wraps that label (the width of the element where Mermaid does not wrap), then wraps and grows in height, still centred |
| Limits | it stays inside the window, the field and the reason of a refusal are painted over the toolbar of the preview and its find bar; a text taller than the window scrolls inside the field |

- GIVEN a light or a dark theme, and colours of the author (`style`, `classDef`)
- WHEN the field is open
- THEN it is shown as the table says, follows its element on scroll, zoom and a new render, and keeps the typed text
- AND the picture is not changed, and a Markdown copy and an HTML export carry nothing of the field
- AND the wrapping is visual only: Enter saves, with Shift too, no line break can be typed, a pasted line break is not kept (a trailing one is removed, another one becomes a space), the length limit stays, and a `<br/>` is shown and typed as written
- AND a refusal shows its reason beside the field without covering the typed text

### Verification notes

- Method: test. `test/page/diagramTextEditInChromium.test.ts` (S1 to S4, S10, S11), `test/core/comments/diagramTextEdit.test.ts` (S5 to S8), `test/page/diagramTextInChromium.test.ts` (S5, S6, drawn by Mermaid), `test/session/diagramTextEdit.test.ts` (S7, S8), `test/core/protocol/pageToHost.test.ts` (S9) and `test/visual/diagramPickScenarios.ts` (S10, S11) and `test/integration/realInput/diagramTextEdit.ts` (S1, S2, S7, S10, in VS Code).
- Criteria: Each row of S2, S4, S8 and S9 gives the outcome written; a saved text is the drawn text of the element, the other elements unchanged; the field is centred on the label within 3 CSS pixels; the text of the field and of a refusal has a contrast of at least 4.5:1 on its background with the colours of the theme, in every page theme and on a light and a dark host, and that of the drawn label with the author's colours.
- Detail: There is no keyboard way to pick an element, so none to open the field. A participant of a sequence diagram whose name holds a space and has no alias cannot take a label: the save is refused.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-091: the pick and the elements.
- SwRS-MDOKFSTUDIO-REVIEW-087 and SwRS-MDOKFSTUDIO-REVIEW-088: the target of a thread and how it is found again.
- SwRS-MDOKFSTUDIO-EDIT-009: one edit at a time.
- SwRS-MDOKFSTUDIO-EDIT-143: the edit of a diagram kept in a `.mmd` file.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-REVIEW-087](../review/SwRS-MDOKFSTUDIO-REVIEW-087.md): A thread can name an element of a diagram
  - [SwRS-MDOKFSTUDIO-REVIEW-088](../review/SwRS-MDOKFSTUDIO-REVIEW-088.md): A commented element of a diagram is found again
  - [SwRS-MDOKFSTUDIO-REVIEW-091](../review/SwRS-MDOKFSTUDIO-REVIEW-091.md): A reader picks an element of a diagram and comments it
<!-- okf:links:end -->
