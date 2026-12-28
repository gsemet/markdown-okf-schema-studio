---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-002
uuid: 8753fd04-8b2e-4a31-82ad-d1e6a64addf5
title: "Mermaid colours follow the preview theme"
description: "When the page draws a Mermaid diagram, Markdown OKF Studio SHALL take
  its colours from the preview theme, use a built-in fallback for a missing or unusable
  colour, and draw it again when the theme colours change."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
scenarios:
- id: S1
  title: Colours come from the theme variables
- id: S2
  title: The theme changes
- id: S3
  title: The theme colours stay the same
- id: S4
  title: Built-in fallbacks
- id: S5
  title: Edge labels stay readable
- id: S6
  title: Palette diagrams take the chart palette
- id: S7
  title: A Sankey is repainted with the palette
- id: S8
  title: Node text, edge labels, borders and shadows are clean in every theme
- id: S9
  title: Gantt task labels read on their bars
- id: S10
  title: A mindmap node has no rule under it
- id: S11
  title: The optional circle of an entity relationship is filled as the entities are
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/page/modules/chartTheme.ts
- src/page/modules/mermaidPreview.ts
- src/page/modules/mermaidTheme.ts
- src/page/modules/motion.ts
tested_in_files:
- test/core/preview/themeTokens.test.ts
- test/page/chartCsp.test.ts
- test/page/mermaidCompact.test.ts
- test/page/mermaidForcedColours.test.ts
- test/page/mermaidUpgradeParity.test.ts
- test/page/modules/chartTheme.test.ts
- test/page/modules/diagReq.pageDiagrams.requirements.test.ts
- test/page/modules/mermaidPreviewEntry.test.ts
- test/page/modules/mermaidTheme.test.ts
- test/visual/capture_chart_theme.py
- test/visual/chartThemeScenarios.ts
- test/visual/diagramCompactScenarios.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Mermaid colours follow the preview theme

### Normative behavior

When the page draws a Mermaid diagram, Markdown OKF Studio SHALL take its colours from the preview theme, use a built-in fallback for a missing or unusable colour, and draw it again when the theme colours change.

### Scenario S1 (nominal): Colours come from the theme variables

| Part of the picture | Source | Checked |
| --- | --- | --- |
| Node fill | --studio-textCodeBlock-background | in the drawn picture (the node fill of the visual fixture) |
| Diagram background | transparent | in the drawn picture |
| Text and line colours | --studio-editor-foreground | as the value given to Mermaid |
| Border colour | --sphinx-preview-border | as the value given to Mermaid |
| Secondary and tertiary colours | --studio-textBlockQuote-background and --studio-editor-background | as the value given to Mermaid |
| Edge label background | the page background (the body background colour; in forced colours, --studio-editor-background), as `edgeLabelBackground` | as the value given to Mermaid, and in the drawn picture |
| Node shadow | --studio-widget-shadow (fallback rgba(0, 0, 0, 0.2)), as `dropShadow`: one pixel down, one of blur | as the value given to Mermaid, and in the drawn picture |

- GIVEN a dark preview theme that defines those variables
- WHEN the page draws a Mermaid diagram
- THEN each part takes its value from the variable in the table: the drawn node fill equals --studio-textCodeBlock-background and the picture background is transparent, and the other colours are the values given to Mermaid (the Mermaid base theme uses the secondary and tertiary colours only for clusters and for the derived edge-label background, which the visual fixture does not draw as such, and its nodes carry their own border)

### Scenario S2 (nominal): The theme changes

- GIVEN a drawn Mermaid diagram on a dark preview
- WHEN the data-sphinx-preview-theme-mode, data-sphinx-preview-theme, class or style attribute of the html element, or the class or style attribute of the body element, changes and the theme mode becomes white
- THEN the page checks every Mermaid diagram, draws again each one whose theme colours differ from those it was drawn with, and keeps its node labels

### Scenario S3 (boundary): The theme colours stay the same

- GIVEN a drawn Mermaid diagram
- WHEN an observed attribute changes and leaves the theme colours as they were
- THEN the diagram is not drawn again and keeps its picture

### Scenario S4 (boundary): Built-in fallbacks

The built-in fallbacks are #f0f0f0, #1f1f1f, #808080 and #ffffff, and, for the palette diagrams, the chart colours below. The font is not a theme value; SwRS-MDOKFSTUDIO-DIAG-001 pins it.

| Chart colour | Light theme | Dark theme | Used for |
| --- | --- | --- | --- |
| Accent (--studio-textLink-foreground not defined) | #2f6db5 | #6aa7e8 | the first palette colour (cScale0) |
| Background (the page background cannot be read, or is transparent) | #ffffff | #1e1e1e | the background candidate of a label colour |
| Foreground (--studio-editor-foreground not defined) | #1f1f1f | #e6e6e6 | the text of treemap labels and a label candidate |

The two palettes of eight colours (light and dark) are fixed colours, not fallbacks: S6 lists how they are used. A transparent page background counts as light, so it gives #ffffff.

| Variable state | Outcome |
| --- | --- |
| --studio-editor-foreground is not defined by the preview | The text and line colour is the fallback #1f1f1f |
| --studio-textCodeBlock-background has the value Canvas in any letter case (a CSS system colour keyword) | The node colour is the fallback #f0f0f0 instead of the keyword |
| A variable is empty | Its built-in fallback is used |

### Scenario S5 (nominal): Edge labels stay readable

| Theme | Outcome |
| --- | --- |
| Dark theme, a map whose edges carry labels | The picture holds as many edge labels as the source defines and each has a text contrast of at least 4.5:1 against its background |
| Fallback theme (a preview that gives no host colour variables), same map | The labels are kept and each has a contrast of at least 4.5:1 |

### Scenario S6 (nominal): Palette diagrams take the chart palette

- GIVEN a preview whose theme defines the chart colours, and a treemap, a mindmap, a timeline, a kanban board and a radar chart
- WHEN the page draws them
- THEN the twelve scale colours of each take the eight colours of the chart palette in order and repeat from the ninth, the first being the accent of the theme, and each label colour is the one of white, the foreground and the editor background that has the highest contrast on its palette colour, at least 4.5:1 with the default VS Code colours; the text of a treemap is in the foreground, over section and leaf tints of 0.25 and 0.2; a `classDef` or `style` fill, an opacity and a label `color` set by the author still win, and the labels of an author's section and leaf keep their colour

### Scenario S7 (nominal): A Sankey is repainted with the palette

- GIVEN a Sankey diagram drawn with the default colours of Mermaid, and another whose author sets its own `nodeColors`
- WHEN the page draws them
- THEN each node, gradient stop and link that has one of the ten default colours of Mermaid takes the palette colour of the same index (the tenth and ninth fold onto the eight colours), a link is no longer multiplied with the page, and a colour that is not one of the ten, such as an author's `nodeColors` entry, is kept

### Scenario S8 (nominal): Node text, edge labels, borders and shadows are clean in every theme

| Part of the picture | Outcome |
| --- | --- |
| Node text | centred in its shape, within 2px, horizontally and vertically (an SVG text that Mermaid places from the measure of the pinned font) |
| Edge label | drawn whole on the page background (opacity 1, the colour of the page), covering the text and the line under it, with no frame offset from the text |
| Borders | at most 1px on nodes and clusters |
| Entity attribute rows | the text of every row, odd and even, reaches 4.5:1 on its row |
| Shadow | lighter than Mermaid's (an offset of at most 1px and a blur of at most 1px, in a translucent colour), never removed |
| Author styles | an author's `classDef`, `style` and `linkStyle` still win: Studio adds no style sheet to the picture |
| Forced colours | with a light, dark, cream or high contrast preview and either scheme, the picture is the one drawn without them, on the preview theme's --studio-editor-background |

- GIVEN a flowchart and a state diagram whose edges carry labels and an entity with attributes, in the light, dark, cream and high contrast previews, with and without forced colours
- WHEN the page draws them
- THEN each part of the picture is as the table says

### Scenario S9 (nominal): Gantt task labels read on their bars

- GIVEN a Gantt chart with plain, done, active, critical, done critical and active critical tasks, in the light, dark, cream and high contrast previews
- WHEN the page draws it
- THEN the label of each task on its bar has a contrast of at least 4.5:1 against the bar
- AND in a dark theme the done, active and critical bars are tints of the foreground (done, active) or of red (critical) over the page background, so that the foreground reads on them

### Scenario S10 (nominal): A mindmap node has no rule under it

- GIVEN a mindmap with a root and nodes on several branches
- WHEN the page draws it
- THEN no visible line is drawn under a node, which Mermaid 13 does in a colour other than the node's

### Scenario S11 (nominal): The optional circle of an entity relationship is filled as the entities are

- GIVEN an entity diagram with optional relationships, in the light, dark, cream and high contrast previews
- WHEN the page draws it
- THEN the circle of each optional end takes the fill of the entities (--studio-textCodeBlock-background), not white

### Verification notes

- Method: test/core/preview/themeTokens.test.ts (colours come from the theme variables: every token the Mermaid theme reads is in the token map)
- Method: test/visual/scenarioDefinitions1.ts (diagrams v01: node fills equal the code block background in dark, white, cream and the original mode, and the theme switch check keeps the label count; v03: theme fallback draws a loaded picture; v01 to v03: edge label count against the source and contrast ratio)
- Method: test/page/modules/diagReq.pageDiagrams.requirements.test.ts `the Mermaid border, secondary and tertiary colours come from their theme variables, with fixed fallbacks` (the theme values given to Mermaid: border, secondary and tertiary colours from their variables; with empty variables or the keyword CANVAS, the fallbacks #f0f0f0, #1f1f1f, #808080 and #ffffff)
- Method: test/page/modules/mermaidPreviewEntry.test.ts `after the toolbar's theme switch Mermaid draws again with the new page colours` (the theme changes, by the toolbar button with animations on)
- Method: test/page/modules/diagReq.pageDiagrams.requirements.test.ts `a theme attribute change that leaves the Mermaid colours as they were draws nothing` (the theme colours stay the same: Mermaid is neither run nor initialised again and the same picture stays)
- Method: test/page/modules/chartTheme.test.ts (the contrast ratio, the background fallbacks, the label colour on each palette colour of both themes at least 4.5:1)
- Method: test/page/mermaidCompact.test.ts (headless Chromium: the text of every node within 2px of the middle of its shape, an edge label drawn on the page background with no offset frame, borders at most 1px, a drop shadow of at most 1px, in the light and dark themes, for a state diagram and a flowchart)
- Method: test/page/mermaidCompact.test.ts (headless Chromium: the contrast of every attribute text of an entity on its row, in the light and dark themes)
- Method: test/page/mermaidForcedColours.test.ts (headless Chromium: a light, a dark, a cream and a black high contrast preview, each in light and dark forced colours: the entity and the flowchart are the pictures drawn without forced colours, the preview background is behind them and on the edge labels, and every attribute row reaches 4.5:1)
- Method: test/visual/diagramCompactScenarios.ts (visual scenarios diagrams v39 to v42: the diagrams in light, dark, cream and high contrast)
- Method: test/page/mermaidUpgradeParity.test.ts (headless Chromium, on the drawn picture: the contrast of every Gantt task label in five previews, no visible line in a mindmap, the fill of the optional circles of an entity diagram)
- Method: test/page/modules/mermaidTheme.test.ts (the Sankey repaint by index of the ten colours, the author's colours kept, no multiplied link, the theme variables of a treemap: the two tints and every label colour in the foreground)
- Method: test/page/chartCsp.test.ts (in a real page: the treemap default labels in the foreground and an author's `classDef` fill and colour kept, a Sankey painted with the first five palette colours and no default colour of Mermaid or multiplied link, and no policy violation)
- Criteria: Node fills follow --studio-textCodeBlock-background in every checked theme mode; node fills follow the theme after each switch and the label count is unchanged; the picture loads and is readable with no host colour variable; label count equals the source and every ratio is at least 4.5; the border, secondary and tertiary colours given to Mermaid equal their variables or their fallbacks; an attribute change with unchanged colours draws nothing; each palette label reaches 4.5:1 and the treemap labels are in the foreground; a default Sankey carries only palette colours and an author's colour is kept; every Gantt task label on a bar reaches 4.5:1; a mindmap shows no line under a node; an optional circle has the entities' fill.

### Known issues

- Known issue: The redraw evidence covers dark, white and cream; the light mode relies on the same observer.
- Known issue: The fallback colours are fixed colours of a light palette.
- Known issue: Edge label readability is checked by the visual campaign only; no unit test.
- Known issue: The fallback ramp end of a chart (#eef3fa light, #262c35 dark) is used only when the theme's background or accent is unreadable or fully transparent; otherwise the low end is the background mixed with 10 % of the accent, so a white page with the fallback accent gives #eaf0f8 and a #1e1e1e page gives #262c32.
- Known issue: A Sankey colour set by the author that is exactly one of the ten default colours of Mermaid is repainted like a default colour.
- Known issue: A Sankey with more than eight nodes repeats palette colours unevenly: node 9 takes the colour of node 1 and node 10 that of node 2, and from node 11 on Mermaid's own cycle repeats, so node 11 again takes the colour of node 1.
- Known issue: In forced colours (Windows high contrast) a diagram keeps the colours of the preview theme, not the system's: the browser repaints no part of it, its labels being SVG text in an image. Checked with the forced colours emulation of Chromium only.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
<!-- okf:links:end -->
