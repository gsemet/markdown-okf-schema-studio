---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-037
uuid: 9001278e-2a54-4f09-aaf0-6433bb809948
title: "A drawio fence or a body directive is drawn as a figure"
description: "When a document holds a drawio code block or a drawio directive with
  the diagram in its body, Markdown OKF Studio SHALL render a diagram figure that
  holds the draw.io source, to be drawn in the page."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-008
scenarios:
- id: S1
  title: A fence or a body is a figure that holds the XML
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/render/diagramFigures.ts
tested_in_files:
- test/core/render/drawioForms.test.ts
- test/visual/drawioScenarios.ts
---

## A drawio fence or a body directive is drawn as a figure

### Normative behavior

When a document holds a drawio code block or a drawio directive with the diagram in its body, Markdown OKF Studio SHALL render a diagram figure that holds the draw.io source, to be drawn in the page.

### Scenario S1 (nominal): A fence or a body is a figure that holds the XML

| Written as | Outcome |
| --- | --- |
| a `drawio` code block | the figure of SwRS-MDOKFSTUDIO-DIAG-029 with the class `myst-drawio-figure`, a diagram element `myst-drawio-diagram` (`data-diagram-kind="drawio"`, `aria-label` "draw.io diagram") that holds the XML as text, and a source panel with the language `xml`; no option, so the first page shows |
| a `{drawio}` directive with a body | the same figure |
| a `{drawio}` directive with a path | the figure of SwRS-MDOKFSTUDIO-DIAG-033 |

The figure carries the lines of the block (`data-line`, `data-end-line`), and the host never writes its render state.

### Verification notes

- Method: test/core/render/drawioForms.test.ts (a fence and a directive with a body or a path, rendered by the real render pipeline)
- Criteria: the markup of the table; no warning for a well-formed block.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-033: the forms that name a file
- SwRS-MDOKFSTUDIO-DIAG-028: the script of the engine follows the figure

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-008](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-008.md): A writer reads a draw.io diagram in the page
<!-- okf:links:end -->
