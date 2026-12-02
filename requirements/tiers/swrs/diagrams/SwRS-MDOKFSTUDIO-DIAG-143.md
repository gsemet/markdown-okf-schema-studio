---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-143
uuid: d3d51c4e-54f1-4925-902a-3a4159131bce
title: Mermaid, PlantUML and chart diagrams share one figure markup
description: When a document holds a Mermaid, PlantUML, Vega-Lite or Vega
  diagram written as a fence, as a directive with a body or inside a block that
  is not part of the document's tree, the extension SHALL render it with the
  figure markup, the kind markers and the source panel that every diagram kind
  shares.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-017
scenarios:
- id: S1
  title: A fence or a directive with a body
- id: S2
  title: A block that is not part of the document's tree
- id: S3
  title: The {mermaid} directive is the extension's
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFigures.ts
tested_in_files:
- test/core/render/diagramKindsNested.test.ts
- test/core/render/diagramKindsShipped.test.ts
default_owner_email: gaetan@xeberon.net
---

## Mermaid, PlantUML and chart diagrams share one figure markup

### Normative behavior

When a document holds a Mermaid, PlantUML, Vega-Lite or Vega diagram written as a fence, as a directive with a body or inside a block that is not part of the document's tree, the extension SHALL render it with the figure markup, the kind markers and the source panel that every diagram kind shares.

### Scenario S1 (nominal): A fence or a directive with a body

| Kind | Written as | Class of the figure and of the diagram | Marker | Label of the diagram | Source summary |
| --- | --- | --- | --- | --- | --- |
| Mermaid | `mermaid` fence, `{mermaid}` with a body | `myst-mermaid-figure`, `myst-mermaid-diagram` | `data-diagram-kind="mermaid"` | "Mermaid diagram" | "Diagram source" |
| PlantUML | `plantuml` fence, `{plantuml}` or `{uml}` with a body | `myst-plantuml-figure`, `myst-plantuml-diagram` | `data-diagram-kind="plantuml"` | "PlantUML diagram" | "Diagram source" |
| Vega-Lite | `vega-lite` fence, `{vega-lite}` with a body | `myst-vega-figure`, `myst-vega-diagram` | `data-diagram-kind="vega-lite"` and `data-myst-chart-kind` | "Chart diagram" | "Chart source" |
| Vega | `vega` fence, `{vega}` with a body | `myst-vega-figure`, `myst-vega-diagram` | `data-diagram-kind="vega"` and `data-myst-chart-kind` | "Chart diagram" | "Chart source" |

Every figure has the classes `myst-diagram-figure` and the kind's class; its diagram element has the classes `myst-diagram` and the kind's class, holds the text of the diagram, and is followed by a source panel `details.myst-diagram-source` with the kind's class. A diagram written in the page has no link and no `data-diagram-file`. The shared options of SwRS-MDOKFSTUDIO-DIAG-135 reach the diagram element.

### Scenario S2 (boundary): A block that is not part of the document's tree

- GIVEN a Mermaid, PlantUML or chart diagram written, as a fence or as a directive with a body, inside a `{versionadded}` or `{deprecated}` admonition or a raw HTML `details` block
- WHEN the document is rendered
- THEN each diagram has the same figure markup as in the table of scenario S1, for every kind

### Scenario S3 (boundary): The `{mermaid}` directive is the extension's

- GIVEN a `{mermaid}` directive with a path and options and no body, in the document, in a document brought in by `{include}` and inside an admonition
- WHEN the document is rendered
- THEN the render reports no diagnostic of the Markdown parser, and each figure takes its `:label:` as its identifier

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-134: the same figures when the text comes from a file
- SwRS-MDOKFSTUDIO-DIAG-138: the same figure for a drawio fence or a directive with a body
- SwRS-MDOKFSTUDIO-DIAG-135: the options of the figure
- SwRS-MDOKFSTUDIO-DIAG-129: the script of each engine

### Verification notes

- Method: test/core/render/diagramKindsShipped.test.ts (the fences and the directives with a body for the four kinds, the blocks outside the tree, the `{mermaid}` parse sites)
- Criteria: the classes, the kind marker, the label, the source summary and the absence of a file link of the table; no parser diagnostic for `{mermaid}`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-017](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-017.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
