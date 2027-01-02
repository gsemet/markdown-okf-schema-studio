---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-091
uuid: d126011d-0968-4d0c-8cee-7c82899695ef
title: A reader picks an element of a diagram and comments it
description: When a reader clicks a box, an arrow or a group of a Mermaid
  or PlantUML box-and-arrow diagram in reading mode, Markdown OKF Studio SHALL offer a
  comment on that element and save it as a thread that names the element, its
  markers around the block of the diagram and the source unchanged.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
scenarios:
- id: S1
  title: The element under the pointer is outlined
- id: S2
  title: A click picks the element
- id: S3
  title: Comment writes the thread of the element
- id: S4
  title: Where nothing is offered
- id: S5
  title: A pick leaves the content as it is
- id: S6
  title: A block around the diagram
- id: S7
  title: A comment that cannot be written
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/diagramTarget.ts
- src/core/preview/styles/reviewCommentStyles.ts
- src/page/modules/diagramHit.ts
- src/page/modules/diagramPick.ts
- src/page/runtime.ts
tested_in_files:
- test/integration/realInput/diagramPick.ts
- test/page/diagramPickInChromium.test.ts
- test/page/diagramTextEditInChromium.test.ts
- test/page/diagramTypesInChromium.test.ts
- test/page/plantUmlDrawnByHostInChromium.test.ts
- test/page/plantUmlFileInChromium.test.ts
- test/page/plantUmlPickInChromium.test.ts
- test/session/commentWorkerHosts.test.ts
- test/session/diagramCreate.test.ts
- test/session/diagramFileComments.test.ts
- test/session/plantUmlComments.test.ts
- test/visual/diagramPickScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A reader picks an element of a diagram and comments it

### Normative behavior

When a reader clicks a box, an arrow or a group of a Mermaid or PlantUML box-and-arrow diagram in reading mode, Markdown OKF Studio SHALL offer a comment on that element and save it as a thread that names the element, its markers around the block of the diagram and the source unchanged.

### Scenario S1 (nominal): The element under the pointer is outlined

- GIVEN a Mermaid box-and-arrow diagram (`flowchart`, `graph`, `flowchart-elk`, `sequenceDiagram`, `classDiagram`, `classDiagram-v2`, `stateDiagram`, `stateDiagram-v2` or `erDiagram`), written in the document (a fence or a `{mermaid}` directive with its source) or kept in a `.mmd` file (a `{mermaid}` directive with a path, an image link alone in its paragraph, the picture of a figure or an image), or a PlantUML sequence, class, state, component, use case or deployment diagram written in the document (a fence, a `{plantuml}` or a `{uml}` directive with its source) or kept in a `.puml` file (a `{plantuml}` or `{uml}` directive with a path, an image link alone in its paragraph, the picture of a figure or an image), drawn in reading mode
- WHEN the pointer is on a box, on a group, or on an arrow (within 6 CSS pixels of its path as shown, or on its label)
- THEN that element gets a dotted outline, a box and a group around their area and an arrow along its path, at every zoom
- AND a box wins over an arrow, an arrow over a group, and the innermost group over the one around it
- AND either drawing of a sequence participant picks that participant, and a member of a class or an attribute of an entity picks the class or the entity
- AND a subgraph written without an id is outlined like any other
- AND an element that already has a thread gets no outline

### Scenario S2 (nominal): A click picks the element

- GIVEN an element without a thread under the pointer
- WHEN the reader clicks it (no move beyond the 3 pixels of a drag, no Shift key)
- THEN the outline stays and a **Comment** button shows beside the element
- AND beside **Comment**, **Edit** and its hint show as SwRS-MDOKFSTUDIO-EDIT-142 S10 says
- AND the source line of the block is revealed, as by any click on it
- AND on a diagram of a file the file does not open (SwRS-MDOKFSTUDIO-DIAG-036)
- AND a click elsewhere, **Escape**, a text selection, a new drawing of the diagram, a new render or the edit mode takes the outline and the button away
- AND a drag or a Shift click picks nothing
- AND a double-click on a box or a labelled arrow whose text can be edited opens the field of SwRS-MDOKFSTUDIO-EDIT-142, and the outline and the button of its first click are gone

### Scenario S3 (nominal): Comment writes the thread of the element

- GIVEN a picked element
- WHEN the reader presses **Comment**, or Cmd/Ctrl+Alt+M, then writes a text and saves it
- THEN the box quotes the source text of the element, follows it on scroll, and the element keeps its outline until the box closes
- AND the save writes the markers around the whole top-level block and a thread block whose target names the element (SwRS-MDOKFSTUDIO-REVIEW-087)
- AND no byte of the diagram source changes and a diagram file is not written, and one undo removes the markers and the thread

### Scenario S4 (boundary): Where nothing is offered

| Case | Outline and **Comment** |
| --- | --- |
| edit mode, or a Studio that is read-only | none |
| comments hidden or turned off (`preview.showComments`) | none |
| a block editor open, blocks selected, a save in flight or a comment box already open | none |
| the field of a diagram text open (SwRS-MDOKFSTUDIO-EDIT-142), and the press that closes it | none |
| a Mermaid or PlantUML diagram of another type than those of S1, another diagram kind, a diagram that failed to draw, written in the document or kept in a file | none |
| a drawing of a PlantUML JAR without the element information | none |
| a diagram file that cannot be read | none |
| what is never an element (SwRS-MDOKFSTUDIO-REVIEW-088 S7 and S10), such as a note, an `alt` frame, a `[*]` point or the circle of an interface | none of its own |
| a diagram with more than 500 arrows | none |
| an element that cannot be tied to one element of the source | none |
| included content, the old side of a comparison card | none |

### Scenario S5 (boundary): A pick leaves the content as it is

- GIVEN an outlined or picked element
- WHEN the content is copied as Markdown or exported as HTML
- THEN neither holds the outline nor the button
- AND the places of the elements of a diagram the pointer never entered and no thread targets are not read

### Scenario S6 (boundary): A block around the diagram

| Block that holds the diagram | Written |
| --- | --- |
| a `mermaid` or `plantuml` fence, or a `{mermaid}` or `{plantuml}` directive with option lines | markers around it, rank 1 |
| a `{mermaid}`, `{plantuml}` or `{uml}` directive with a path, an image link alone in its paragraph or a figure that shows a `.mmd` or `.puml` file | markers around the block that names the file, the positions counted in the file |
| a list item or a note that holds two diagrams, the second one picked | markers around the top-level block, rank 2 |
| a block that shows a diagram before the start marker it gets | the rank counts only the diagrams between the two markers |

### Scenario S7 (refusal): A comment that cannot be written

| State at the save | Outcome |
| --- | --- |
| the element does not stand at the sent positions, in a diagram of the block, written there or read from a file it names that can be read | nothing is written, the text is kept, "The document changed and this passage can no longer be found for sure. Your text is kept." |
| a Markdown edit of a block is open | nothing is written, the text is kept, "Save or cancel the open Markdown edit before changing a thread." |

### Verification notes

- Method: test. `test/page/diagramPickInChromium.test.ts` (S1 to S5), `test/page/diagramTypesInChromium.test.ts` (S1, S2, S4), `test/page/plantUmlPickInChromium.test.ts`, `test/page/plantUmlFileInChromium.test.ts` and `test/page/plantUmlDrawnByHostInChromium.test.ts` (S1, S2, S4, S5), `test/session/plantUmlComments.test.ts` (S3, S7), `test/session/diagramCreate.test.ts` and `test/session/diagramFileComments.test.ts` (S3, S4, S6, S7),
  `test/visual/diagramPickScenarios.ts` (S1, S2) and `test/integration/realInput/diagramPick.ts` (S3, in VS Code).
- Criteria: The outline is within 1.5 CSS pixels of the drawn element, the save writes the markers and the target and
  no other change, each case of S4 shows no outline and no button, and each refusal leaves the document byte for byte.
- Detail: There is no keyboard way to pick an element.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-087, SwRS-MDOKFSTUDIO-REVIEW-089 and SwRS-MDOKFSTUDIO-REVIEW-090: the target and how it is shown.
- SwRS-MDOKFSTUDIO-REVIEW-010: a click on an element that has a thread.
- SwRS-MDOKFSTUDIO-REVIEW-084 and SwRS-MDOKFSTUDIO-REVIEW-085: the document changes while the box is open.
- SwRS-MDOKFSTUDIO-REVIEW-092: moving a thread to a picked element.
- SwRS-MDOKFSTUDIO-EDIT-142: the double-click that edits the text of an element.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
