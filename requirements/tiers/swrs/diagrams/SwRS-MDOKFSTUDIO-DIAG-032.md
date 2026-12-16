---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-032
uuid: 99bdb5fe-8f43-4b4f-9205-3ff6dee397a1
title: "A broken Excalidraw scene shows the message and its source"
description: "When an Excalidraw scene cannot be drawn, Markdown OKF Studio SHALL
  show the reason in place of the drawing and show the source of the scene."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-006
scenarios:
- id: S1
  title: A scene that cannot be drawn shows its reason and source
- id: S2
  title: The engine is unavailable
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/diagramRuntime.ts
- src/page/modules/excalidrawScene.ts
tested_in_files:
- test/page/drawioPage.test.ts
- test/page/excalidrawExport.test.ts
- test/page/excalidrawPage.test.ts
- test/page/modules/excalidrawScene.test.ts
- test/visual/excalidrawScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A broken Excalidraw scene shows the message and its source

### Normative behavior

When an Excalidraw scene cannot be drawn, Markdown OKF Studio SHALL show the reason in place of the drawing and show the source of the scene.

### Scenario S1 (nominal): A scene that cannot be drawn shows its reason and source

| Scene | Message in place of the drawing |
| --- | --- |
| text that is not JSON | "Not an Excalidraw scene: the text is not valid JSON" with the parser's reason |
| JSON that is not an object | "Not an Excalidraw scene: the JSON is not an object." |
| `type` present and not "excalidraw" | "Not an Excalidraw scene" naming the type |
| no `elements` list | "Not an Excalidraw scene: there is no "elements" list." |
| no visible element | "The Excalidraw drawing is empty." |
| the engine throws | the error's message |

In each case the figure shows `div.myst-diagram-error` with the message and the source panel is shown.

### Scenario S2 (failure): The engine is unavailable

| Event | Outcome |
| --- | --- |
| the engine script fires its `error` event | each Excalidraw figure shows the unavailable display at once, with its source |
| the page has loaded and no Excalidraw drawer registered | the same, at once |

### Verification notes

- Method: test/page/modules/excalidrawScene.test.ts (the reading errors), test/page/excalidrawPage.test.ts (the display of each case in a real page, the unavailable drawer), test/page/modules/diagramRuntime.test.ts (the unavailable events)
- Method: test/visual (the diagrams scenario v25: a broken scene, cream)
- Criteria: the message and the source are visible; no timer is waited for.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-031: the redraw after a change

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-006](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-006.md): A writer reads an Excalidraw drawing in the page
<!-- okf:links:end -->
