---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-029
uuid: 5090f842-b799-4b85-acc3-d358d1e635cc
title: "An excalidraw fence or a body directive is drawn as a figure"
description: "When a document holds an excalidraw code block, or an excalidraw directive
  with the scene in its body, Markdown OKF Studio SHALL render a diagram figure that
  holds the scene source, to be drawn in the page."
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
  title: A fence and a body directive become a drawing figure
- id: S2
  title: Inside an admonition or a raw details block
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFigures.ts
tested_in_files:
- test/core/render/excalidrawForms.test.ts
- test/page/excalidrawPage.test.ts
- test/visual/excalidrawScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## An excalidraw fence or a body directive is drawn as a figure

### Normative behavior

When a document holds an excalidraw code block, or an excalidraw directive with the scene in its body, Markdown OKF Studio SHALL render a diagram figure that holds the scene source, to be drawn in the page.

### Scenario S1 (nominal): A fence and a body directive become a drawing figure

| Source | Outcome |
| --- | --- |
| a code block with the language excalidraw | a figure `myst-diagram-figure myst-excalidraw-figure` holding a `div.myst-diagram` with `data-diagram-kind="excalidraw"`, the scene text as its content, and the line range of the block |
| `{excalidraw}` with the scene in its body | the same figure; the leading option lines of the body (`:alt:`, `:width:`, `:align:`, `:caption:`, `:label:`, `:name:`) are options, not scene text |
| `{excalidraw}` with a path and a body | the body is drawn and the path is ignored |

In every case the figure also holds a `details.myst-diagram-source` source panel (summary "Diagram source", language json) that stays hidden until the drawing fails, and the host HTML holds no `data-render-state`: the page draws the figure.

### Scenario S2 (boundary): Inside an admonition or a raw details block

- GIVEN an excalidraw fence or a `{excalidraw}` body inside `{versionadded}`, or inside a raw HTML `details` block of one or several blocks
- WHEN the document is rendered
- THEN the drawing figure is produced there as in the body of the page

### Verification notes

- Method: test/core/render/excalidrawForms.test.ts (the three forms, the markup, the nested cases)
- Criteria: the figure markup of the table, with the scene text unchanged in the diagram element and in the source panel.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-033: a diagram read from a file
- SwRS-MDOKFSTUDIO-DIAG-034: the options of a diagram figure

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-006](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-006.md): A writer reads an Excalidraw drawing in the page
<!-- okf:links:end -->
