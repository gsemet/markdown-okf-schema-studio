---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-019
uuid: e1a45a25-7904-44bd-9d76-e7de85bbf489
title: "JAR results replace the diagrams of the current render in order"
description: "When the JAR pipeline finishes the diagrams of the current render, Markdown
  OKF Studio SHALL match each result to its diagram in document order and replace
  the content of the diagram with its picture, or with an error message and state."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-003
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: Results follow the document order
- id: S2
  title: A result replaces the content of its diagram
- id: S3
  title: A working installation draws a loaded picture in both themes
- id: S4
  title: One failing diagram does not affect the others
- id: S5
  title: Results reach the page in place or as a full page
- id: S6
  title: Results of an older render stage are dropped
- id: S7
  title: Results wait for an open block edit
- id: S8
  title: The page gets the line numbers in doubt and no included text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/plantUmlDoubt.ts
- src/core/render/plantUmlRenderer.ts
- src/session/features/plantUml.ts
tested_in_files:
- test/core/comments/plantUmlGaps.test.ts
- test/core/export/htmlExport.test.ts
- test/core/preview/contentPatch.test.ts
- test/core/render/diagReq.jar.requirements.test.ts
- test/core/render/diagramFileJar.test.ts
- test/core/render/plantUmlDoubtedRows.test.ts
- test/core/render/plantUmlRenderer.test.ts
- test/core/state/editLock.test.ts
- test/session/diagReq.plantuml.requirements.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## JAR results replace the diagrams of the current render in order

### Normative behavior

When the JAR pipeline finishes the diagrams of the current render, Markdown OKF Studio SHALL match each result to its diagram in document order and replace the content of the diagram with its picture, or with an error message and state.

### Scenario S1 (nominal): Results follow the document order
- GIVEN three diagrams that finish in another order
- WHEN the results are collected
- THEN result i belongs to diagram i and carries its source line
- AND a document with one diagram matches that one result to that diagram with its line

### Scenario S2 (nominal): A result replaces the content of its diagram
- GIVEN a successful result and a failed result
- WHEN they are injected
- THEN the diagram element of the successful result holds the image of alt text "PlantUML diagram" and data-render-state rendered
- AND the diagram element of the failed result holds the paragraph of the classes myst-plantuml-error and myst-diagram-error with the message and the failure's state (error or unavailable)

- GIVEN a diagram element with `data-diagram-alt` and `data-okf-width` (the options `:alt:` and `:width:` of the directive or the image link)
- WHEN its result is injected
- THEN the image takes that text as its alt text and carries `data-okf-width`, as the page of the built-in engine does (SwRS-MDOKFSTUDIO-DIAG-034 S4)

### Scenario S3 (nominal): A working installation draws a loaded picture in both themes
- GIVEN a working JAR or plantuml command and a PlantUML diagram
- WHEN the preview is shown in a light theme and then in a dark theme
- THEN a loaded picture without an error appears in each, and the source disclosure is kept in the markup and not shown
- AND the pipeline asks for no dark variant

### Scenario S4 (boundary): One failing diagram does not affect the others
| Input | Outcome |
| --- | --- |
| one failing diagram among three | the other two are pictures and the failing one shows its message |
| three failing diagrams | each shows its own message |

### Scenario S5 (boundary): Results reach the page in place or as a full page
| Input | Outcome |
| --- | --- |
| incremental updates on, a page ready for the render stage, status lines that fit a patch and a plannable content patch | the page receives a content patch and keeps its state; the page is not reloaded |
| incremental updates on, a ready page, status lines that do not fit a patch | the whole page HTML is set |
| incremental updates off, a page not ready for the stage, or no plannable content patch | the whole page HTML is set |
| the injected page equals the current one and there are no warnings | nothing is done |

### Scenario S6 (refusal): Results of an older render stage are dropped
- GIVEN a render superseded while its diagrams were drawing
- WHEN the old results arrive
- THEN they are not applied
- AND the results of the current render, when they arrive, are applied

### Scenario S7 (nominal): Results wait for an open block edit
- GIVEN an open block editor and arriving JAR results (see SwRS-MDOKFSTUDIO-EDIT-009)
- WHEN the results are ready
- THEN they are held and the editor stays open
- AND when the edit ends the held results are applied, the latest one winning

### Scenario S8 (refusal): The page gets the line numbers in doubt and no included text
- GIVEN a diagram that includes a file of the workspace, drawn by a JAR or a command
- WHEN its result is injected
- THEN when the host read every included text, its diagram element carries the numbers of the lines in doubt (SwRS-MDOKFSTUDIO-REVIEW-089 S6) and no text, name or path of an included file
- AND when one include read no file (the standard library, a URL, a missing file, an archive), or the diagram has no include, the element carries no such numbers
- AND the HTML export holds none of them

### Verification notes
- Method: test/core/render/diagReq.jar.requirements.test.ts `JAR results come back in document order with the source line of their diagram` and `one failing JAR diagram leaves the pictures of the other diagrams intact` (order, single failure, all fail).
- Method: test/core/render/plantUmlRenderer.test.ts (renders PlantUML through the configured external JAR and injects an image; image or message plus state).
- Method: test/core/preview/contentPatch.test.ts (injecting PlantUML diagrams into a page keeps its shell key, so the diagrams can be patched in; patch or full HTML according to readiness).
- Method: test/session/diagReq.plantuml.requirements.test.ts `JAR results of a render that is no longer the current one are dropped` (older render stage).
- Method: test/core/state/editLock.test.ts (deferred plantuml work, latest wins; open editor and editor closed).
- Method: test/visual/scenarioDefinitions1.ts, visual scenarios diagrams v04 and v05 (light and dark loaded picture).
- Method: test/core/render/plantUmlDoubtedRows.test.ts (the numbers, and nothing of an included file; no numbers without an include or when one read no file), test/core/comments/plantUmlGaps.test.ts `CR 763 C4` (numbers only) and test/core/export/htmlExport.test.ts `CR 763 C4` (not exported).
- Criteria: Document order is preserved, failures are isolated, only the current stage is updated, an image or a message plus state is shown, and work is deferred while editing.
- Detail: the image takes the alt text of the diagram (default "PlantUML diagram"), its width and a data URI of the SVG, with the state rendered; an error is a paragraph of the classes myst-plantuml-error and myst-diagram-error with the state error or unavailable. The numbers of S8 are the attribute `data-plantuml-doubted-rows`: `ROW` for a line in doubt as a whole, `ROW.PLACE` for one of the names the diagram writes on that line, `PLACE` being its place among those names, sorted; the lines are counted as the engine counts them. A line number alone would put in doubt every element of a line, where an included text names one of them only.

### Known issues
- Known issue: When the injected page equals the current one and there are no warnings, nothing is done.
- Known issue: Environment dependent: the visual scenarios of the working installation fail when plantuml is not on the PATH and are not routed through useJar.
- Known issue: The JAR and PATH pipeline draws the same SVG in the light and dark preview; only the built-in engine asks PlantUML for a dark variant.

### Related requirements
- SwRS-MDOKFSTUDIO-DIAG-016: how the JAR pipeline runs one process per diagram.
- SwRS-MDOKFSTUDIO-DIAG-017: the messages a failed diagram shows and the warning each failure adds.
- SwRS-MDOKFSTUDIO-DIAG-018: the bounds of a JAR render.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-003](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-003.md): A writer renders PlantUML with an own JAR or command, safely bounded
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
<!-- okf:links:end -->
