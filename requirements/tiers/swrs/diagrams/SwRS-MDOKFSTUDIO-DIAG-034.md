---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-034
uuid: 0352521b-0fbe-4dc8-8f20-a28fba050122
title: "A diagram has the shared options and the options of its kind"
description: "When a diagram directive, a figure or an image directive carries a shared
  option or an option of its kind, Markdown OKF Studio SHALL apply it to the figure
  of the diagram."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-007
scenarios:
- id: S1
  title: The shared options
- id: S2
  title: Options the directive cannot use
- id: S3
  title: A floating figure takes the width
- id: S4
  title: The alternative and the width reach the drawn picture
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFigures.ts
- src/page/modules/figureSizes.ts
- src/page/modules/mermaidPreview.ts
- src/page/modules/plantumlDiagram.ts
- src/page/modules/vegaPreview.ts
tested_in_files:
- test/core/render/diagramFigures.test.ts
- test/core/render/diagramFileJar.test.ts
- test/core/render/diagramKindsShipped.test.ts
- test/core/render/drawioForms.test.ts
- test/core/render/excalidrawForms.test.ts
- test/core/render/plantUmlRenderer.test.ts
- test/page/chartCsp.test.ts
- test/page/diagramFileExport.test.ts
- test/page/drawioPage.test.ts
- test/page/excalidrawPage.test.ts
- test/page/modules/diagramRuntime.test.ts
- test/page/modules/mermaidPreviewEntry.test.ts
- test/page/modules/plantumlDiagram.test.ts
- test/visual/diagramFileScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A diagram has the shared options and the options of its kind

### Normative behavior

When a diagram directive, a figure or an image directive carries a shared option or an option of its kind, Markdown OKF Studio SHALL apply it to the figure of the diagram.

### Scenario S1 (nominal): The shared options

| Kind | Options |
| --- | --- |
| every kind | `:alt:` (the picture's alternative text, `data-diagram-alt`), `:width:` (`data-okf-width` on the diagram element), `:align:` (left, center or right: class `align-<value>`), `:caption:` (a numbered caption), `:label:` with alias `:name:` (an identifier `{ref}` and `{numref}` resolve) |
| Mermaid, PlantUML, Vega-Lite, Vega | no option of their own; the shared options apply to a directive with a file and to a directive with a body |
| Excalidraw | no option of its own |
| draw.io | `:page:` (the page of the file to draw, by name or by number; see SwRS-MDOKFSTUDIO-DIAG-040), kept as written on the diagram element (`data-diagram-options`); only on the `{drawio}` directive |

### Scenario S2 (boundary): Options the directive cannot use

| Option | Outcome |
| --- | --- |
| an unknown name | warning "The {name} directive has no :option: option; it is ignored." |
| `:align:` other than left, center or right | warning, ignored |
| `:label:` and `:name:` together | `:label:` wins, with a warning |
| `:page:` on a `{figure}` or an `{image}` of a draw.io file | not an option of those directives: the first page is drawn |
| an unknown option of `{drawio}` | the warning of the first row |
| an option of a kind that has no list of values (`:page:`) written with no value | warning `does not allow "" for :page:`, ignored; the parser reads a bare option as `true`, so `:page: true` is the same case (a page named `true` is picked by its number) |

### Scenario S3 (nominal): A floating figure takes the width

- GIVEN a figure with `:align: right` (or left) and `:width: 40%`
- WHEN the drawing is shown
- THEN the figure floats at that width and the drawn picture fills the figure, for an `img` and for an inline `svg`

### Scenario S4 (nominal): The alternative and the width reach the drawn picture

| Kind | Alternative text (`:alt:`, else the default) | Width |
| --- | --- | --- |
| Mermaid | the `alt` of the drawn `img`; default "Mermaid diagram" | `data-okf-width` of the diagram becomes the `width` style of the `img` |
| PlantUML, built-in engine | the `alt` of the drawn `img`; default "PlantUML diagram" | same |
| PlantUML, JAR | the `alt` of the injected `img` (default "PlantUML diagram") and the width of the diagram | same |
| Vega-Lite, Vega | `role="img"` and the `aria-label` of the drawn `svg`; default "Chart diagram" | the `width` style of the `svg` |

The alternative and the width are written again when the diagram is drawn again (a theme change, a new text).

### Verification notes

- Method: test/core/render/diagramKindsShipped.test.ts (the shared options on the four kinds, with a file and with a body), test/page/modules/mermaidPreviewEntry.test.ts, test/page/modules/plantumlDiagram.test.ts (the picture of each kind takes the alternative and the width), test/page/chartCsp.test.ts (a chart in Chromium: label, role and width), test/core/render/plantUmlRenderer.test.ts (the injected image of the JAR), test/core/render/excalidrawForms.test.ts, test/core/render/drawioForms.test.ts (the draw.io rows: the options as written, `:page:` kept, none on a figure or an image), test/core/render/diagramFigures.test.ts (options), test/page/excalidrawPage.test.ts (a floated figure takes its width), test/page/modules/diagramRuntime.test.ts (the width of a floating figure, the cache key follows the options)
- Criteria: each option reaches the markup of the table; the drawn element is as wide as the floating figure's content.
- Detail: the shared options are alt, width, align, caption, label and name.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-033: the forms that carry the options
- SwRS-MDOKFSTUDIO-DIAG-042: the same diagram elements when the text is written in the page

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-007](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-007.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
