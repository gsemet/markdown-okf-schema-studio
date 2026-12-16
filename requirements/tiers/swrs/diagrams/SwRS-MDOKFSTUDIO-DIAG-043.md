---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-043
uuid: adf4ac97-7907-4222-be04-e59e4ad826c5
title: "A standalone page draws each diagram kind from its own inlined engine"
description: "When a standalone page holds a diagram of a kind that Markdown OKF Studio
  draws in the page, Markdown OKF Studio SHALL put the engine of that kind, and of
  no other, into the page as one inline script that draws in a sandboxed frame without
  an origin."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
- StRS-MDOKFSTUDIO-DIAG-002
- StRS-MDOKFSTUDIO-DIAG-005
- StRS-MDOKFSTUDIO-DIAG-006
- StRS-MDOKFSTUDIO-DIAG-008
scenarios:
- id: S1
  title: Each engine draws in the sandboxed frame, in light and dark
- id: S2
  title: Only the engines the document needs are put in the page
- id: S3
  title: An engine the host does not have
- id: S4
  title: draw.io finds a storage where the browser's one throws
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/drawioPrologue.ts
- src/session/webviewScripts.ts
tested_in_files:
- test/embed/loading.test.ts
- test/embed/rendering.test.ts
- test/page/modules/drawioPrologue.test.ts
- test/page/standaloneEnginesInChromium.test.ts
- test/page/standaloneFrameInChromium.test.ts
- test/session/standalonePage.test.ts
default_owner_email: gaetan@xeberon.net
---

## A standalone page draws each diagram kind from its own inlined engine

### Normative behavior

When a standalone page holds a diagram of a kind that Markdown OKF Studio draws in the page, Markdown OKF Studio SHALL put the engine of that kind, and of no other, into the page as one inline script that draws in a sandboxed frame without an origin.

### Scenario S1 (nominal): Each engine draws in the sandboxed frame, in light and dark

- GIVEN a standalone page whose document holds one diagram, in a frame with `sandbox="allow-scripts"` only
- WHEN the page loads with the built asset of its kind
- THEN the diagram is drawn, with no request and no violation of the policy that the same page does not report in VS Code (the style attributes Mermaid and PlantUML set while they draw)

| Kind | Asset |
| --- | --- |
| Mermaid | `mermaid` (one classic script, no split modules) |
| built-in PlantUML | `plantuml` |
| Vega and Vega-Lite | `vega` |
| Excalidraw | `excalidraw` |
| draw.io | `drawio` |

### Scenario S2 (boundary): Only the engines the document needs are put in the page

- GIVEN a document with no diagram of a kind
- WHEN its standalone page is built
- THEN the page holds no placeholder and no element of that kind's engine

### Scenario S3 (boundary): An engine the host does not have

- GIVEN a document with a diagram whose asset the host lacks
- WHEN the assembled page loads
- THEN the page does what it does today when the engine is missing: an Excalidraw or draw.io figure says that the renderer is not available and keeps its source; a Mermaid, PlantUML or Vega figure keeps its source

### Scenario S4 (boundary): draw.io finds a storage where the browser's one throws

- GIVEN the draw.io engine in a page where reading `localStorage` or `indexedDB` throws
- WHEN the engine loads
- THEN it finds a storage kept in memory and no database, and the page has the browser's own lookups again once the engine has loaded
- AND where reading them does not throw, as in the VS Code webview, the page keeps the real ones and the bundle adds no name to the window for it

### Verification notes

- Method: test/page/standaloneEnginesInChromium.test.ts (one document per engine, each built engine asset in a sandboxed `srcdoc` frame in headless Chromium, the picture in pixels, light and dark)
- Method: test/session/standalonePage.test.ts (which placeholders a page holds)
- Method: test/page/modules/drawioPrologue.test.ts (the storage stand-in)
- Criteria: no request in any run, and no violation but the style ones of Mermaid and PlantUML, which a VS Code page logs as well and which only the tests of those two engines allow. The vendored viewer was observed to load and draw a labelled shape with no stand-in in Chromium 2026-12; the stand-in covers the paths that read the storage.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
  - [StRS-MDOKFSTUDIO-DIAG-002](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-002.md): A writer reads PlantUML diagrams without any setup
  - [StRS-MDOKFSTUDIO-DIAG-005](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-005.md): A writer reads charts and drawings in the page
  - [StRS-MDOKFSTUDIO-DIAG-006](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-006.md): A writer reads an Excalidraw drawing in the page
  - [StRS-MDOKFSTUDIO-DIAG-008](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-008.md): A writer reads a draw.io diagram in the page
<!-- okf:links:end -->
