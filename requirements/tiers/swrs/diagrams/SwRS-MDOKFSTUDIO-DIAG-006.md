---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-006
uuid: bdfc584b-8f53-4c21-8332-d4f0f4ec58cf
title: "PlantUML fences become centred inert pictures from the built-in engine"
description: "When a document contains a plantuml fence, or a plantuml or uml directive
  with a body, Markdown OKF Studio SHALL draw it with the built-in engine as one inert
  centred picture in the light or dark variant of the preview, with its text in a
  source disclosure shown only when the diagram fails to render."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-002
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-028
- SwRS-MDOKFSTUDIO-DIAG-003
scenarios:
- id: S1
  title: Three forms
- id: S2
  title: Text kept as written
- id: S3
  title: The JAR pipeline loads no built-in engine script
- id: S4
  title: A valid diagram is drawn as a picture
- id: S5
  title: SVG with a script
- id: S6
  title: Light or dark rendering follows the preview
- id: S7
  title: Picture width, centring and source disclosure style
- id: S8
  title: The type of a drawing does not depend on the diagrams drawn before it
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/exportStyles.ts
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/page/modules/findIndex.ts
- src/page/modules/motion.ts
- src/page/modules/plantumlDiagram.ts
- src/page/modules/plantumlPreview.ts
- src/session/webview.ts
tested_in_files:
- test/core/preview/diagReq.styles.requirements.test.ts
- test/core/render/diagramKindsShipped.test.ts
- test/core/render/mystFeatures.test.ts
- test/page/modules/chartError.test.ts
- test/page/modules/findIndex.test.ts
- test/page/modules/plantumlDiagram.test.ts
- test/page/modules/plantumlPreview.test.ts
- test/page/plantUmlTiesInChromium.test.ts
- test/session/diagReq.webview.requirements.test.ts
- test/visual/scenarioAssertions.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## PlantUML fences become centred inert pictures from the built-in engine

### Normative behavior

When a document contains a plantuml fence, or a plantuml or uml directive with a body, Markdown OKF Studio SHALL draw it with the built-in engine as one inert centred picture in the light or dark variant of the preview, with its text in a source disclosure shown only when the diagram fails to render.

### Scenario S1 (nominal): Three forms

- GIVEN a plantuml fence, a {plantuml} directive and a {uml} directive, each with a body
- WHEN the preview is rendered
- THEN three PlantUML figures appear, each with a diagram element labelled "PlantUML diagram" holding the text and a collapsed "Diagram source" disclosure with the same text
- AND each disclosure is shown, in the preview and the HTML export, only when the render state of its diagram element is `error` or `unavailable`, so a figure that is drawn or still drawing shows none

### Scenario S2 (boundary): Text kept as written

- GIVEN a body without an @startuml line
- WHEN the preview is rendered
- THEN the diagram text is exactly the body; the extension adds no wrapper

### Scenario S3 (boundary): The JAR pipeline loads no built-in engine script

- GIVEN the JAR pipeline and content with a PlantUML figure
- WHEN the page is built
- THEN the page holds no built-in engine script (the script of the built-in engine follows SwRS-MDOKFSTUDIO-DIAG-028)

### Scenario S4 (nominal): A valid diagram is drawn as a picture

- GIVEN a valid PlantUML sequence diagram
- WHEN the page draws it with the built-in engine
- THEN the diagram element holds one image of class myst-plantuml-image with alt text "PlantUML diagram" (the writer's `:alt:` when there is one), a data:image/svg+xml source and data-render-state rendered; the source disclosure is present and not shown

### Scenario S5 (refusal): SVG with a script

- GIVEN engine output that contains a script element and a link
- WHEN the page shows it
- THEN the output is an image, so the script does not run and the link cannot be followed

### Scenario S6 (nominal): Light or dark rendering follows the preview

| Preview background | Outcome |
| --- | --- |
| Computed background with a luminance below 0.18 | The page asks the built-in engine for the dark rendering |
| Computed background fully transparent | The light rendering is used |
| Any other background | The light rendering is used |
| Theme change from a dark to a light background | Every diagram is drawn again with the light rendering |
| Theme change that keeps the background dark | No diagram is drawn again |

### Scenario S7 (boundary): Picture width, centring and source disclosure style

| Case | Outcome |
| --- | --- |
| PlantUML picture wider than the content column | Displayed at the column width with height auto, never set to a fixed width |
| PlantUML picture narrower than the column | Keeps its natural size and is centred (a block with margin-inline auto) |
| PlantUML picture as wide as the column | Fills the column |
| Shown source disclosure of a PlantUML figure (render state error or unavailable) | The summary uses the description colour, a pointer cursor and font size 0.9em, and the details has a top margin |
| Shown source disclosure of a Mermaid figure (same states) | Uses the same rules |
| Shown source disclosure of a diagram read from a file (the diagram sits inside the link `a.myst-diagram-file`, the panel beside the link) | Shown in the same states, with the same rules |

### Scenario S8 (boundary): The type of a drawing does not depend on the diagrams drawn before it

- GIVEN a diagram of 10 lines or more that the engine reads as two types, drawn with the built-in engine after a diagram of the other type
- WHEN the page draws it
- THEN its drawing is of the type it has when it is the only diagram of the page

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (three forms: rendered HTML structure)
- Method: test/core/render/diagramKindsShipped.test.ts (a body without @startuml is kept as written)
- Method: test/session/diagReq.webview.requirements.test.ts (the built-in PlantUML script is absent with the JAR pipeline)
- Method: test/page/modules/plantumlDiagram.test.ts (valid diagram drawn as a picture with a fake engine, light or dark rendering: luminance below 0.18 selects dark, transparent selects light)
- Method: test/page/modules/plantumlPreview.test.ts `after the toolbar's theme switch PlantUML draws the other variant once the colours have faded` (the toolbar button with animations on: nothing is drawn while the page colours fade, then the other variant is drawn)
- Method: test/visual/scenarioDefinitions2.ts (visual scenarios diagrams v10 and v11: picture drawn, SVG with a script, the variant change redraws all diagrams)
- Method: test/core/preview/diagReq.styles.requirements.test.ts (a PlantUML picture is scaled down to the column and never set to a fixed width; a PlantUML picture is a block centred with automatic inline margins; the PlantUML source disclosure has the rules of the Mermaid one)
- Method: test/page/modules/chartError.test.ts `the preview sheet hides the three source panels and shows them for a failed figure; the export sheet adds no rule` (the style rules that hide the "Diagram source" disclosure and show it in the error or unavailable state)
- Method: test/page/modules/findIndex.test.ts `the source panel of a drawn or drawing figure is hidden and not searched` and `the source panel of a failed figure is searched, and only that one` (the find bar follows the same states)
- Method: test/visual/scenarioAssertions.ts `PLANTUML_UNSUPPORTED_ASSERTIONS` (visual scenario diagrams v12: the disclosure of a refused diagram is shown, closed)
- Method: test/page/modules/plantumlDiagram.test.ts `CR 763 C7` (a fake engine: before each run a small drawing of another type is run and dropped, and its failure does not stop the drawing) and test/page/plantUmlTiesInChromium.test.ts `CR 763 C6` (the shipped engine).
- Criteria: Every form gives the same figure structure, the text is unchanged and the disclosure shows only under a figure in the error or unavailable state; a data-URI image with the rendered state replaces the text; luminance below 0.18 selects dark; max-width 100 percent, height auto, centred, and the rules of a shown disclosure equal the Mermaid ones.
- Detail: the diagram element is labelled "PlantUML diagram" and holds the text for the engine; the source disclosure summary reads "Diagram source" and is shown only in the render states error and unavailable. The engine first tries the type it drew last on a diagram of 10 lines or more, so before each run it draws a small `@startjson` diagram, a type no `@startuml` diagram takes, whose result is dropped; that drawing asks the host for no file.

### Known issues

- Known issue: A PlantUML diagram with empty text is skipped by the engine and left blank, with no message (no test covers it).
- Known issue: The engine runs under the unchanged Content Security Policy (no eval, no worker, no WebAssembly, no network); docs/preview-lifecycle.md notes harmless style-src-attr violations in the console.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-002](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-002.md): A writer reads PlantUML diagrams without any setup
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-028](SwRS-MDOKFSTUDIO-DIAG-028.md): A diagram engine script loads only when the page holds its figure
  - [SwRS-MDOKFSTUDIO-DIAG-003](SwRS-MDOKFSTUDIO-DIAG-003.md): Diagrams are drawn once per source and theme, late results dropped
<!-- okf:links:end -->
