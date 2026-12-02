---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-023
uuid: bdfc584b-8f53-4c21-8332-d4f0f4ec58cf
title: "PlantUML fences become centred inert pictures drawn by the built-in engine"
description: "When a document contains a plantuml fence, or a {plantuml} or {uml}
  directive with a body, the extension SHALL render a figure whose diagram element
  is labelled \"PlantUML diagram\" and holds the diagram text for the engine, with
  the same text in a collapsed \"Diagram source\" disclosure shown, in the preview
  and the HTML export, only when the render state is `error` or `unavailable`, and
  have the built-in engine draw it as one inert centred picture in the light or dark
  variant of the preview."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-006
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-129
- SwRS-MDOKFSTUDIO-DIAG-009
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
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/exportStyles.ts
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/page/modules/findIndex.ts
- src/page/modules/plantumlDiagram.ts
- src/page/modules/plantumlPreview.ts
- src/session/webview.ts
tested_in_files:
- test/core/preview/diagReq.styles.requirements.test.ts
- test/core/render/mystFeatures.test.ts
- test/page/modules/chartError.test.ts
- test/page/modules/findIndex.test.ts
- test/page/modules/plantumlDiagram.test.ts
- test/session/diagReq.webview.requirements.test.ts
- test/visual/scenarioAssertions.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-DIAG-028
- SwRS-MDOKFSTUDIO-DIAG-029
- SwRS-MDOKFSTUDIO-DIAG-030
- SwRS-MDOKFSTUDIO-DIAG-081
- SwRS-MDOKFSTUDIO-DIAG-083
- SwRS-MDOKFSTUDIO-DIAG-115
- SwRS-MDOKFSTUDIO-DIAG-119
---

## PlantUML fences become centred inert pictures drawn by the built-in engine

### Normative behavior

When a document contains a plantuml fence, or a {plantuml} or {uml} directive with a body, the extension SHALL render a figure whose diagram element is labelled "PlantUML diagram" and holds the diagram text for the engine, with the same text in a collapsed "Diagram source" disclosure shown, in the preview and the HTML export, only when the render state is `error` or `unavailable`, and have the built-in engine draw it as one inert centred picture in the light or dark variant of the preview.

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
- THEN the page holds no built-in engine script (the script of the built-in engine follows SwRS-MDOKFSTUDIO-DIAG-129)

### Scenario S4 (nominal): A valid diagram is drawn as a picture

- GIVEN a valid PlantUML sequence diagram
- WHEN the page draws it with the built-in engine
- THEN the diagram element holds one image of class myst-plantuml-image with alt text "PlantUML diagram" (the writer's `:alt:` when there is one), a data:image/svg+xml source and data-render-state rendered; the source disclosure is present and not shown

### Scenario S5 (boundary): SVG with a script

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

### Known issues

- Known issue: A PlantUML diagram with empty text is skipped by the engine and left blank, with no message (no test covers it).
- Known issue: The engine runs under the unchanged Content Security Policy (no eval, no worker, no WebAssembly, no network); docs/preview-lifecycle.md notes harmless style-src-attr violations in the console.
- Known issue: The theme observer in plantumlPreview.ts has no unit test.

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (three forms, text kept as written: rendered HTML structure)
- Method: test/session/diagReq.webview.requirements.test.ts (the built-in PlantUML script is absent with the JAR pipeline)
- Method: test/page/modules/plantumlDiagram.test.ts (valid diagram drawn as a picture with a fake engine, light or dark rendering: luminance below 0.18 selects dark, transparent selects light)
- Method: test/visual/scenarioDefinitions2.ts (visual scenarios diagrams v10 and v11: picture drawn, SVG with a script, the variant change redraws all diagrams)
- Method: test/core/preview/diagReq.styles.requirements.test.ts (a PlantUML picture is scaled down to the column and never set to a fixed width; a PlantUML picture is a block centred with automatic inline margins; the PlantUML source disclosure has the rules of the Mermaid one)
- Method: test/page/modules/chartError.test.ts `the preview sheet hides the three source panels and shows them for a failed figure; the export sheet adds no rule` (the style rules that hide the "Diagram source" disclosure and show it in the error or unavailable state)
- Method: test/page/modules/findIndex.test.ts `the source panel of a drawn or drawing figure is hidden and not searched` and `the source panel of a failed figure is searched, and only that one` (the find bar follows the same states)
- Method: test/visual/scenarioAssertions.ts `PLANTUML_UNSUPPORTED_ASSERTIONS` (visual scenario diagrams v12: the disclosure of a refused diagram is shown, closed)
- Criteria: Every form gives the same figure structure, the text is unchanged and the disclosure shows only under a figure in the error or unavailable state; a data-URI image with the rendered state replaces the text; luminance below 0.18 selects dark; max-width 100 percent, height auto, centred, and the rules of a shown disclosure equal the Mermaid ones. The dark-to-light theme observer has no unit test.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-006](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-006.md): A writer reads PlantUML diagrams without any setup
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-129](SwRS-MDOKFSTUDIO-DIAG-129.md): A diagram renderer script loads only when the page holds a figure of its engine
  - [SwRS-MDOKFSTUDIO-DIAG-009](SwRS-MDOKFSTUDIO-DIAG-009.md): Diagrams are drawn once per source and theme and late results are dropped
- Supersedes:
  - [SwRS-MDOKFSTUDIO-DIAG-028](SwRS-MDOKFSTUDIO-DIAG-028.md): The built-in PlantUML script loads only when needed
  - [SwRS-MDOKFSTUDIO-DIAG-029](SwRS-MDOKFSTUDIO-DIAG-029.md): Built-in PlantUML diagrams are drawn as inert pictures
  - [SwRS-MDOKFSTUDIO-DIAG-030](SwRS-MDOKFSTUDIO-DIAG-030.md): Built-in diagrams follow the light or dark preview
  - [SwRS-MDOKFSTUDIO-DIAG-081](SwRS-MDOKFSTUDIO-DIAG-081.md): PlantUML pictures are contained in the content width
  - [SwRS-MDOKFSTUDIO-DIAG-083](SwRS-MDOKFSTUDIO-DIAG-083.md): The PlantUML source disclosure is styled like Mermaid's
  - [SwRS-MDOKFSTUDIO-DIAG-115](SwRS-MDOKFSTUDIO-DIAG-115.md): A theme switch between light and dark redraws built-in diagrams
  - [SwRS-MDOKFSTUDIO-DIAG-119](SwRS-MDOKFSTUDIO-DIAG-119.md): PlantUML pictures are centred
<!-- okf:links:end -->
