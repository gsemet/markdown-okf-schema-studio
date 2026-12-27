---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-003
uuid: 895ffe95-2339-420d-bd1a-380f4f3740d5
title: "Diagrams are drawn once per source and theme, late results dropped"
description: "When the page needs a Mermaid diagram, a PlantUML diagram or a chart,
  Markdown OKF Studio SHALL draw only what changed or was never drawn, show an earlier
  drawing of the same source and theme without running the engine again, and drop
  a late PlantUML or chart result whose key the node no longer has."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
relates_to:
- SwRS-MDOKFSTUDIO-DIAG-047
scenarios:
- id: S1
  title: Unchanged diagram after a node replacement
- id: S2
  title: Changed source or theme
- id: S3
  title: A content patch draws only new diagrams
- id: S4
  title: Draw passes run one at a time
- id: S5
  title: A late picture for a replaced key is not shown
- id: S6
  title: A late error for a replaced key is not shown
- id: S8
  title: Diagrams near the viewport are drawn first
- id: S9
  title: A failed preparation does not repeat
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/plantUmlRenderer.ts
- src/page/modules/chartViewCache.ts
- src/page/modules/diagramQueue.ts
- src/page/modules/mermaidCache.ts
- src/page/modules/mermaidPreview.ts
tested_in_files:
- test/integration/realInput/renderPatching.ts
- test/page/chartCsp.test.ts
- test/page/modules/diagReq.pageDiagrams.requirements.test.ts
- test/page/modules/diagramQueue.test.ts
- test/page/modules/mermaidCache.test.ts
- test/page/modules/mermaidPreviewEntry.test.ts
- test/page/modules/plantumlDiagram.test.ts
- test/page/modules/vegaPreview.test.ts
- test/page/rendererBridge.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Diagrams are drawn once per source and theme, late results dropped

### Normative behavior

When the page needs a Mermaid diagram, a PlantUML diagram or a chart, Markdown OKF Studio SHALL draw only what changed or was never drawn, show an earlier drawing of the same source and theme without running the engine again, and drop a late PlantUML or chart result whose key the node no longer has.

### Scenario S1 (nominal): Unchanged diagram after a node replacement

- GIVEN a Mermaid diagram already drawn, then a content update that replaces its node with the same source under the same theme
- WHEN the page draws the new node
- THEN the earlier picture is shown and Mermaid is not run; the page keeps the 64 most recent Mermaid drawings, by source and theme colours

### Scenario S2 (boundary): Changed source or theme

- GIVEN a drawn diagram whose source or theme colours changed
- WHEN the page draws it
- THEN Mermaid runs again; the theme colours of the key hold the chart palette, the diagram style sheet, the spacings of the diagram types and the display scale as well as the theme variables, and a theme attribute change that leaves the colours as they were draws nothing

### Scenario S3 (nominal): A content patch draws only new diagrams

| Patch | Outcome |
| --- | --- |
| Adds a Mermaid diagram while another is already drawn | The page applies the patch and signals the replaced content; the new diagram is drawn and the earlier one is not rebuilt |
| The keyed morph keeps a drawn diagram through the patch | The diagram keeps its render state and its picture |
| Adds a PlantUML diagram next to a drawn one (built-in engine) | Only the new diagram, which has no render state, is drawn; the others are left untouched |
| Replaces a PlantUML node with the same source and variant | The kept result is shown and the engine is not run |

The page draws the diagrams that have no render state and leaves the diagrams that have one untouched.

### Scenario S4 (boundary): Draw passes run one at a time

| Situation | Outcome |
| --- | --- |
| A content patch and a theme change are requested while a drawing is running | No drawing starts before the one in progress finishes; the requests are drawn in the order requested, except the diagrams near the viewport, which go first (S8) |
| A pass is requested before the Mermaid module has loaded | The pass starts after the load and not before |

### Scenario S5 (refusal): A late picture for a replaced key is not shown

| Situation | Outcome |
| --- | --- |
| A Mermaid diagram is being drawn for the dark theme and the theme changes to cream | The cream drawing starts only after the dark drawing ends (drawings run one at a time, so no Mermaid result arrives for a replaced key); the dark drawing is stored in the cache and shown, then the cream drawing replaces it |
| A Mermaid drawing finishes while its key is still the node's key | It is shown |
| A PlantUML diagram is drawn, a theme switch starts a second render of the element, and the first finishes after the second | Only the second render's picture is shown; the first result is dropped and the element is unchanged |
| A chart is being drawn and the theme changes | The newer drawing starts only after it ends (drawings run one at a time, so no chart result arrives for a replaced key); the earlier drawing is stored in the cache and shown, then the newer one replaces it |

### Scenario S6 (refusal): A late error for a replaced key is not shown

| Situation | Outcome |
| --- | --- |
| A PlantUML drawing fails after a newer render took the element | No error message is shown for the replaced key |
| A Mermaid drawing fails for the node's current key | The error message is shown and the state is error |

### Scenario S8 (nominal): Diagrams near the viewport are drawn first

| Situation | Outcome |
| --- | --- |
| A document with many diagrams is opened | The first paint is not held by the diagrams; those inside or near the viewport are drawn first, the others in turn in time slices that leave scrolling and input responsive |
| The reader scrolls to a diagram still waiting | It moves to the front of the queue |
| The page is exported or printed | Every waiting diagram is drawn at once before the snapshot |
| The writer edits a diagram near the viewport while other diagrams wait | It is drawn before the waiting diagrams that are not near the viewport, once the drawing in progress ends |

### Scenario S9 (refusal): A failed preparation does not repeat

- GIVEN diagrams waiting to be drawn
- WHEN reading the theme or loading the engine before a drawing fails
- THEN the waiting requests are dropped, the failure is reported once, the page stays responsive, and a later request is tried again

### Verification notes

- Method: test/page/modules/mermaidCache.test.ts (unchanged diagram after a node replacement, changed source or theme: same source and theme give no second run, a different source or theme gives a new run)
- Method: test/page/modules/mermaidCache.test.ts `the spacings of the diagram types are part of the key: a new spacing draws again` (changed source or theme: another spacing gives another key)
- Method: test/page/modules/chartViewCache.test.ts (the keep, reuse and render plans, an attached view never reused, 16 views, the least recently used one evicted, finalize only when detached)
- Method: test/page/chartCsp.test.ts (two identical charts get two views, the return to a theme shows the same svg element)
- Method: test/page/rendererBridge.test.ts (page events reach the diagram renderers: a content patch draws only new diagrams)
- Method: real VS Code scenario RI-T34 in test/integration/realInput/renderPatching.ts (a Mermaid diagram is drawn again in the same frame)
- Method: test/page/modules/plantumlDiagram.test.ts (a PlantUML patch draws only new diagrams, a superseded render does not overwrite a newer one)
- Method: test/page/modules/mermaidPreviewEntry.test.ts `Mermaid draw passes run one at a time, in the order they were requested` (draw passes one at a time)
- Method: test/page/modules/mermaidPreviewEntry.test.ts `a Mermaid theme change during a drawing is drawn after that drawing ends` (a later theme is drawn only after the running pass ends)
- Method: test/page/modules/vegaPreview.test.ts `a theme change during a chart drawing is drawn after it, and the earlier drawing is kept` (a chart and a theme change while it is drawn)
- Method: test/page/modules/mermaidPreviewEntry.test.ts `a failed Mermaid drawing shows one error for the current key and sets the error state` (a late error, the row of the current key)
- Method: test/page/modules/diagReq.pageDiagrams.requirements.test.ts `a PlantUML drawing that fails after a newer render took the element shows no error` (a late error, the PlantUML row of the replaced key: no error message and no error state, then the newer picture is shown)
- Method: test/page/modules/diagReq.pageDiagrams.requirements.test.ts `a theme attribute change that leaves the Mermaid colours as they were draws nothing` (changed source or theme: an attribute change with the same colours draws nothing)
- Method: test/page/modules/diagramQueue.test.ts `diagramQueue draws an edited visible diagram queued as an array before the offscreen diagrams that waited`, `diagramQueue observes the diagrams of a request given as a function before the older request ends, then draws the visible one next` and `diagramQueue draws first the visible diagram of the most recent request when two requests have one` (S8: the diagram near the viewport of the most recent request goes next, a request given as a function is observed while older ones wait)
- Method: test/page/modules/diagramQueue.test.ts `diagramQueue runs beforeTurn again before it draws a visible diagram of a request queued after a theme change`, `diagramQueue keeps a diagram observed and visible until the last request holding it has drawn it`, `diagramQueue skips a diagram detached before its turn and stops observing it` and `diagramQueue lets beforeTurn enqueue a request that is drawn by the same drain` (S8: the preparation before a drawing, a diagram held by two requests, a detached diagram)
- Method: test/page/modules/diagramQueue.test.ts `diagramQueue drops the waiting requests when beforeTurn throws, reports once, and draws a later request` and `diagramQueue drops the waiting requests when beforeTurn rejects, with no unhandled rejection` (S9: one call, one report, timers still run, a later request draws)
- Criteria: Same source and theme give no second run; a different source or theme gives a new run; only diagrams without a render state are drawn after a patch; drawings never overlap; the diagrams near the viewport are drawn before the others, the most recent request first; a failed preparation drops the waiting requests and is reported once; a later Mermaid theme is drawn only after the running drawing ends; for PlantUML and charts only the current key's result reaches the node.
- Detail: a chart keeps at most 16 detached views and finalizes an evicted or replaced view only when it is detached; a chart shows an earlier detached view of the same source and theme, never one that is on the page. The JAR pipeline reuse is SwRS-MDOKFSTUDIO-DIAG-047.

### Known issues

- Known issue: The plan actions keep, reuse and render are wired in mermaidPreview.ts, which has no unit test.
- Known issue: The listener in mermaidPreview.ts that draws after a content patch is covered only by the real VS Code scenario.
- Known issue: Diagrams inside one pass are started together and document order only fixes their element ids.
- Known issue: A function given to the queue that throws when it is read makes the queue try again without end; only a failing preparation before a drawing is dropped (S9).

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-047: the JAR pipeline reuses an earlier render

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
- Relates to:
  - [SwRS-MDOKFSTUDIO-DIAG-047](SwRS-MDOKFSTUDIO-DIAG-047.md): The JAR pipeline reuses the picture of an identical earlier render
<!-- okf:links:end -->
