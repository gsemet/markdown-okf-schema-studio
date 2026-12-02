---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-135
uuid: 0352521b-0fbe-4dc8-8f20-a28fba050122
title: A diagram has the shared options and the options of its kind
description: When a diagram directive, a figure or an image directive carries
  the options alt, width, align, caption, label or name, or an option of its
  kind, the extension SHALL apply them to the figure of the diagram.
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
  title: The shared options
- id: S2
  title: Options the directive cannot use
- id: S3
  title: A floating figure takes the width
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFigures.ts
- src/page/modules/diagramRuntime.ts
tested_in_files:
- test/core/render/diagramFigures.test.ts
- test/core/render/drawioForms.test.ts
- test/core/render/excalidrawForms.test.ts
- test/page/drawioPage.test.ts
- test/page/excalidrawPage.test.ts
- test/page/modules/diagramRuntime.test.ts
default_owner_email: gaetan@xeberon.net
---

## A diagram has the shared options and the options of its kind

### Normative behavior

When a diagram directive, a figure or an image directive carries the options alt, width, align, caption, label or name, or an option of its kind, the extension SHALL apply them to the figure of the diagram.

### Scenario S1 (nominal): The shared options

| Kind | Options |
| --- | --- |
| every kind | `:alt:` (the picture's alternative text, `data-diagram-alt`), `:width:` (`data-okf-width` on the diagram element), `:align:` (left, center or right: class `align-<value>`), `:caption:` (a numbered caption), `:label:` with alias `:name:` (an identifier `{ref}` and `{numref}` resolve) |
| Excalidraw | no option of its own |
| draw.io | `:page:` (the page of the file to draw, by name or by number; see SwRS-MDOKFSTUDIO-DIAG-141), kept as written on the diagram element (`data-diagram-options`); only on the `{drawio}` directive |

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

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-134: the forms that carry the options

### Verification notes

- Method: test/core/render/excalidrawForms.test.ts, test/core/render/drawioForms.test.ts (the draw.io rows: the options as written, `:page:` kept, none on a figure or an image), test/core/render/diagramFigures.test.ts (options), test/page/excalidrawPage.test.ts (a floated figure takes its width), test/page/modules/diagramRuntime.test.ts (the width of a floating figure, the cache key follows the options)
- Criteria: each option reaches the markup of the table; the drawn element is as wide as the floating figure's content.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-017](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-017.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
