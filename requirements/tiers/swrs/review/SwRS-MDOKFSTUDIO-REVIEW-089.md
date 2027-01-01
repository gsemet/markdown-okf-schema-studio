---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-089
uuid: 698cbb2a-750b-4cef-8ce8-a4d321e770d5
title: A commented element of a diagram is highlighted and opens its thread
description: When the page shows a thread whose element is drawn, Markdown OKF
  Studio SHALL highlight the box, arrow or subgraph over the diagram and open
  the thread when the highlight is activated.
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
  title: The highlight stands over the drawn element
- id: S2
  title: The highlight opens the thread
- id: S3
  title: The highlight follows the page
- id: S4
  title: The drawing and the content stay as they are
- id: S5
  title: A PlantUML element is tied to one thing drawn
- id: S6
  title: A PlantUML box an include and the diagram both write
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/plantUmlDoubt.ts
- src/core/preview/styles/reviewCommentStyles.ts
- src/page/modules/commentPlan.ts
- src/page/modules/diagramElements.ts
- src/page/modules/diagramLayout.ts
- src/page/modules/diagramOverlay.ts
- src/page/modules/plantUmlTie.ts
tested_in_files:
- test/core/comments/plantUmlGaps.test.ts
- test/page/diagramElementsInChromium.test.ts
- test/page/diagramPickInChromium.test.ts
- test/page/diagramTypesInChromium.test.ts
- test/page/modules/commentDiagramTargets.test.ts
- test/page/modules/plantUmlTie.test.ts
- test/page/plantUmlDrawnByHostInChromium.test.ts
- test/page/plantUmlFileInChromium.test.ts
- test/page/plantUmlPickInChromium.test.ts
- test/page/plantUmlTieCost.test.ts
- test/page/plantUmlTiesInChromium.test.ts
- test/session/dependencyWatch.test.ts
- test/session/diagramFileComments.test.ts
- test/visual/diagramPickScenarios.ts
- test/walks/diagrams.test.ts
default_owner_email: gaetan@xeberon.net
---

## A commented element of a diagram is highlighted and opens its thread

### Normative behavior

When the page shows a thread whose element is drawn, Markdown OKF Studio SHALL highlight the box, arrow or subgraph over the diagram and open the thread when the highlight is activated.

### Scenario S1 (nominal): The highlight stands over the drawn element

- GIVEN threads on a box, an arrow and a group of a flowchart, sequence, class, state or ER diagram, written in the document or kept in a `.mmd` file, of a PlantUML diagram of SwRS-MDOKFSTUDIO-REVIEW-088 S9 written in the document or kept in a `.puml` file, and on a box of a diagram with `:width:`
- WHEN the page shows them, at 100%, zoomed out and zoomed in
- THEN each highlight stands within 1.5 CSS pixels of its element as the browser draws it: a frame around a box or a group, a wide stroke along an arrow and the fill of its label
- AND a participant of a sequence diagram, drawn above and below its lifeline, has its highlight on both drawings, and each opens the thread

### Scenario S2 (nominal): The highlight opens the thread

| Input | Outcome |
| --- | --- |
| a click on a highlight, in reading mode or in edit mode | the popover of its thread opens; in edit mode no block editor opens. In reading mode, a click on an element without a thread that lies over the highlight picks that element instead (SwRS-MDOKFSTUDIO-REVIEW-010) |
| Enter or Space on a focused highlight | the popover of its thread opens |
| a click on a highlight over a diagram of a file, in reading mode | the popover opens and the file does not; with Ctrl or Cmd the file opens (SwRS-MDOKFSTUDIO-DIAG-036) |
| a press on the diagram beside the highlights, in edit mode | the block editor opens, as without a thread |

### Scenario S3 (boundary): The highlight follows the page

| Given | Outcome |
| --- | --- |
| a new drawing (another theme, an edit of the source) | the highlights stand over the elements of the new drawing |
| a resolved thread | its highlight carries the resolved state, drawn as a dotted frame |
| two elements that overlap (a box in a subgraph) | the smaller one is on top |
| two threads on one element | one highlight for the first, a badge below the diagram for the second |
| comments hidden | no highlight shows |
| the old side of a comparison, or a diagram inside an element that is not the document's | no highlight |

### Scenario S4 (boundary): The drawing and the content stay as they are

- GIVEN a page with threads on diagram elements, and the same page without diagram targets
- WHEN both are shown
- THEN the diagrams and the text of the content are the same, each targeted drawing is read once, and a page with no diagram target reads no drawing

### Scenario S5 (boundary): A PlantUML element is tied to one thing drawn

Each element of a PlantUML source is tied to one thing drawn, from the names and source lines the engine writes in its drawing; an element that cannot be tied to exactly one, or one that two drawn things fit, is neither highlighted nor offered.

| Element | Tied by |
| --- | --- |
| a box or a group | the same name and the line of its first mention; the line after the opening one when a note on several lines names a participant first |
| a message | the same line and ends, then the same label |
| another link | the same ends in either order, then the order of the links between them; none when the counts or a label differ |
| a link between two ends, when one of the links between them is written in a branch (between `!if`, `!ifdef` or `!ifndef` and its `!endif`) | as another link, and only the line the drawing writes on it. A drawing that writes no line on a link, as the built-in engine's, ties it as another link when no include, procedure call, loop, association class, variable or defined name can draw a link the lines do not write, else none |
| a `box` frame of a sequence | its order among the frames drawn, those without title or colour and those of a later page counted, and its title |
| any | none when the drawing is of another type than the one listed, or hides or removes the element (`hide <<x>>`, `remove <<x>>`) |

A drawing of the built-in engine says that the engine drew it. A drawing of a JAR or of the `plantuml` command is read the same way; one that holds no element information ties nothing. A JAR that counts the lines in another way can tie an element to its neighbour: nothing detects it.

In a `.puml` file the lines are those of the file, the blank lines at its top counted.

### Scenario S6 (boundary): A PlantUML box an include and the diagram both write

| The diagram, with an included file that holds `class Foo` | `Foo` |
| --- | --- |
| has the include first, then names or declares `Foo` | none: the include made it |
| has a macro, its own or the included file's, make `Foo`, then names it | none |
| declares or names `Foo`, then includes, the included `Foo` on another line number | the box |
| the same, the included file holding `Foo` on the same line number | none: the drawing does not say which text made it |

The table holds for every engine. The built-in engine's doubt is read from the included texts the page gave it; for a `.puml` file they are those read next to the file. The included texts of a JAR or of the `plantuml` command are read by the host, which gives the page the numbers of the lines in doubt and nothing else of them (SwRS-MDOKFSTUDIO-DIAG-019). An included text that is not at hand is a doubt: none. For a JAR or the command, when the host did not read every included text (the standard library, a URL, a missing file), no box and no group of the diagram is offered.

A message or a link written in a branch of a diagram with an include is in doubt the same way: none when an included text holds, on that line number, one of its ends, a computed word or a call of a macro.

### Verification notes

- Method: test. `test/page/plantUmlTiesInChromium.test.ts` (S5, S6), `test/core/comments/plantUmlGaps.test.ts` and `test/page/modules/plantUmlTie.test.ts` (S5, S6), `test/walks/diagrams.test.ts` (S6, with a real JAR; skipped without one), `test/page/plantUmlDrawnByHostInChromium.test.ts` (S1, S6), `test/page/plantUmlPickInChromium.test.ts` (S1, S2), `test/page/plantUmlFileInChromium.test.ts` (S1, S2, S5, S6), `test/page/diagramElementsInChromium.test.ts` (S1 to S4), `test/page/diagramTypesInChromium.test.ts` (S1), `test/page/modules/commentDiagramTargets.test.ts` (S3, the diagrams that are not the document's).
- Criteria: The highlights stand on their elements at each zoom and open their thread, and the content of the page is unchanged.
- Detail: The highlights are drawn in a layer after the content, as the frames of a picture are, so a copy and an export hold no highlight. The drawing is a picture whose elements cannot be reached: a copy of its SVG, without styles, scripts and picture addresses, is laid out once, hidden, to read where they stand.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-010: what opens a popover.
- SwRS-MDOKFSTUDIO-REVIEW-027: the Comments button and its setting hide the highlights.
- SwRS-MDOKFSTUDIO-REVIEW-088: the element of the thread.
- SwRS-MDOKFSTUDIO-REVIEW-090: a thread whose element is not drawn.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
