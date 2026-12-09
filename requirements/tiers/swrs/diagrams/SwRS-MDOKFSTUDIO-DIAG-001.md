---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-001
uuid: d61c8d15-c492-4c29-a582-3c61cd95f0e8
title: "Mermaid fences become inert diagram pictures"
description: "When a document contains a mermaid fence or a {mermaid} directive, the
  extension SHALL render a figure whose diagram element is labelled \"Mermaid diagram\"\
  \ and holds the diagram text, with the same text in a collapsed \"Diagram source\"\
  \ disclosure shown, in the preview and the HTML export, only when the render state
  is `error` or `unavailable`, and have the page draw it as one inert picture that
  fits the content column, shown with text that reads at 14px and compact spacings
  unless the diagram sets its own size."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-129
scenarios:
- id: S1
  title: Fence and directive
- id: S2
  title: Empty diagram
- id: S3
  title: Valid flowchart is drawn as a picture
- id: S4
  title: Labels fit their boxes in the picture
- id: S5
  title: Line-break tags in the SVG
- id: S6
  title: Picture width against the content column
- id: S7
  title: A diagram under edit is hidden
- id: S8
  title: A diagram is compact by default
- id: S9
  title: A size the author sets wins
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/page-bundle.mjs
- src/core/export/exportStyles.ts
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/core/preview/styles/editModeStyles.markers.ts
- src/core/render/mermaidFont.ts
- src/page/modules/findIndex.ts
- src/page/modules/mermaidAuthorSize.ts
- src/page/modules/mermaidDisplaySize.ts
- src/page/modules/mermaidPreview.ts
- src/session/webview.ts
tested_in_files:
- test/build/bundleSplit.test.ts
- test/core/preview/previewStyles.test.ts
- test/core/render/mystFeatures.test.ts
- test/page/diagReq.diagramEdit.requirements.test.ts
- test/page/diagramFileExport.test.ts
- test/page/mermaidCompact.test.ts
- test/page/mermaidLabelFit.test.ts
- test/page/modules/chartError.test.ts
- test/page/modules/findIndex.test.ts
- test/page/modules/mermaidAuthorSize.test.ts
- test/page/modules/mermaidDisplaySize.test.ts
- test/page/modules/mermaidPreviewEntry.test.ts
- test/visual/capture_export_html.py
- test/visual/diagramCompactScenarios.ts
- test/visual/scenarioAssertions.ts
- test/visual/scenarioDefinitions1.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-DIAG-002
- SwRS-MDOKFSTUDIO-DIAG-003
- SwRS-MDOKFSTUDIO-DIAG-004
- SwRS-MDOKFSTUDIO-DIAG-022
---

## Mermaid fences become inert diagram pictures

### Normative behavior

When a document contains a mermaid fence or a {mermaid} directive, the extension SHALL render a figure whose diagram element is labelled "Mermaid diagram" and holds the diagram text, with the same text in a collapsed "Diagram source" disclosure shown, in the preview and the HTML export, only when the render state is `error` or `unavailable`, and have the page draw it as one inert picture that fits the content column, shown with text that reads at 14px and compact spacings unless the diagram sets its own size.

### Scenario S1 (nominal): Fence and directive

- GIVEN a document with a mermaid fence and a {mermaid} directive, each holding a flowchart
- WHEN the preview is rendered
- THEN two Mermaid figures appear, each with a diagram element labelled "Mermaid diagram" holding the flowchart text and a collapsed details element whose summary reads "Diagram source" and whose code block holds the same text
- AND that details element is shown, in the preview and the HTML export, only when the render state of its diagram element is `error` or `unavailable`, so a figure that is drawn or still drawing shows none

### Scenario S2 (boundary): Empty diagram

- GIVEN a mermaid fence with no text
- WHEN the preview is rendered
- THEN a figure with an empty diagram element is still produced, the page draws nothing in it and shows no message

### Scenario S3 (nominal): Valid flowchart is drawn as a picture

- GIVEN a valid Mermaid flowchart
- WHEN the page draws the diagram
- THEN the diagram element holds one image of class myst-mermaid-image with alt text "Mermaid diagram" and a src starting with data:image/svg+xml;charset=utf-8 (an SVG drawn at the strict security level), the diagram text is replaced, and data-render-state is rendered

### Scenario S4 (nominal): Labels fit their boxes in the picture

- GIVEN a flowchart with node labels ("Review telemetry", "Hold and inspect") and edge labels ("Yes", "No"), drawn with Mermaid's HTML labels
- WHEN the page draws the diagram and shows it as an SVG image
- THEN Mermaid measures the labels inside an element of class myst-mermaid-measure that the page style sheet gives a pinned system font stack and the size `MERMAID_FONT_SIZE` (20px, the size the image is drawn at), with no inherited page style and no paragraph margin (the image gives a label paragraph none, so a margin measured here would put the text off the middle of its box), and that is removed once the diagram is drawn
- AND the Mermaid configuration and theme variables carry the same font family and size, so the image draws each label with the metrics it was measured with
- AND in the image, the text of every label fits its label box and, for a node, its shape: no label loses its last characters

### Scenario S5 (boundary): Line-break tags in the SVG

- GIVEN Mermaid output whose SVG contains HTML line-break tags written without a closing slash
- WHEN the page builds the image source
- THEN the data URI holds the self-closing form of each line-break tag so the SVG loads as an image

### Scenario S6 (boundary): Picture width against the content column

| Picture | Outcome |
| --- | --- |
| Natural width exceeds the content column | Displayed at the column width with its height scaled in proportion (max-width 100 percent, height auto) |
| Narrower than the content column | Keeps its natural size, is not enlarged and is centred |

### Scenario S7 (nominal): A diagram under edit is hidden

| Event | Outcome |
| --- | --- |
| A block editor opens on the diagram block of a Mermaid figure in edit mode | The figure carries data-sphinx-preview-editing true and is not displayed (display none), with the editor placed right after it |
| The editor closes | The attribute is removed and the diagram is displayed again |

### Scenario S8 (nominal): A diagram is compact by default

| Part | Outcome |
| --- | --- |
| Label size | drawn at 20px (`MERMAID_FONT_SIZE`, the one source of the measure element, the Mermaid configuration and the theme variables) and shown scaled down by `MERMAID_DISPLAY_SCALE` (0.7, one constant, the width and height of the image), so the text reads at 14px, never under 12px |
| Spacings | one constant of the page (`COMPACT_SPACINGS`), per diagram type, of at most 60 percent (rounded up) of Mermaid's defaults: flowchart, state and class node and rank spacing (30 for 50), flowchart padding and diagram padding, entity-relationship spacing and padding, sequence actor and box margins |
| Shown size | at least 20 percent smaller than before this change in width and in height, for a flowchart and a state diagram drawn with the same text; a picture is never enlarged by the scale and a wide one is still capped to the content column (S6) |
| Shown width | `:width:` sets the width the picture is shown at and nothing else (no display scale then): Mermaid gets the same configuration with and without it, so the drawing and its natural size are the same |

- GIVEN a flowchart and a state diagram with no init directive, front matter size or spacing of their own
- WHEN the page draws them
- THEN Mermaid is initialized with the 20px label size and those spacings, the labels are drawn at 20px and fit their boxes, and the image is shown at 0.7 of its drawn size, so its text reads at 14px and the picture is at least 20 percent smaller than the one of the 16px drawing with Mermaid's own spacings
- AND the spacings and the display scale are part of the key of the drawing, so a diagram drawn with other values is drawn again

### Scenario S9 (boundary): A size the author sets wins

- GIVEN a diagram whose own `%%{init}%%` directive or front matter `config:` sets `themeVariables.fontSize` (for example 28px), or any spacing
- WHEN the page draws it
- THEN Mermaid merges the author's values over the page's, so each value the author sets wins and the others keep the compact ones, and the labels are measured at the author's font size (the measure element takes it as its own size) so none is cut, and the picture is shown as drawn, with no display scale (the author's size is the size the reader sees)

### Known issues

- Known issue: The default layout of Mermaid 12.4 (elk) ignores `nodeSpacing` and `rankSpacing` and its default look sizes the nodes itself: the spacings of S8 take effect for the layouts that read them (a diagram that sets `layout: dagre`), for entity-relationship padding and sequence margins; a flowchart or a state diagram is made smaller by drawing it larger and showing it scaled down. The scale also shrinks the spacings, the borders and the shadow by the same factor (a 1px border is shown at 0.7px).
- Known issue: The page skips a Mermaid diagram whose text is empty and leaves it blank, with no diagnostic (no test covers it).
- Known issue: No test asserts that the Content Security Policy lets the Mermaid bundle run; only a real VS Code run would show such a regression.
- Known issue: Scripts and links inside the SVG are inert because the picture is an image with a data URI and Mermaid runs at the strict security level; this is not documented.
- Known issue: mermaidPreview.ts has no unit test.
- Known issue: There is no minimum scale and no zoom: a very wide diagram is scaled until its labels become small. The unit test locks the containment, not a minimum label size.
- Known issue: There is no live preview of the diagram while it is edited (absent from docs/known-limitations.md).
- Known issue: A theme change still redraws a hidden Mermaid diagram because the theme observer draws every diagram.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-129: the renderer script loads only when the page holds a Mermaid figure, and loads the diagram types it needs
- SwRS-MDOKFSTUDIO-DIAG-009: a diagram is drawn once per source and theme

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (fence and directive, empty diagram: rendered HTML structure)
- Method: test/visual/scenarioDefinitions1.ts (visual scenarios diagrams v01 to v03: fence and directive, loaded picture, picture not enlarged)
- Method: test/core/preview/previewStyles.test.ts (picture width against the content column)
- Method: test/page/diagReq.diagramEdit.requirements.test.ts (a diagram block is hidden while its editor is open and shown again when it closes)
- Method: line-break tags and the drawn picture have no unit test of the browser entry point mermaidPreview.ts (untested apart from the visual scenarios)
- Method: test/page/modules/chartError.test.ts `the preview sheet hides the three source panels and shows them for a failed figure; the export sheet adds no rule` (the style rules that hide the "Diagram source" disclosure and show it in the error or unavailable state)
- Method: test/page/modules/findIndex.test.ts `the source panel of a drawn or drawing figure is hidden and not searched` and `the source panel of a failed figure is searched, and only that one` (the find bar follows the same states)
- Method: test/visual/scenarioAssertions.ts `MERMAID_ERROR_ASSERTIONS` (visual scenarios diagrams v08 and v09: the disclosure of a failed diagram is shown, closed)
- Method: test/visual/capture_export_html.py `check_export_fixture` (the HTML export keeps the source of a drawn diagram in a closed disclosure and does not display it)
- Criteria: Both syntaxes give the same figure structure; an empty fence gives an empty diagram element; a loaded image replaces the text and carries the rendered state; the "Diagram source" disclosure is shown, in the preview and the HTML export, only in the error or unavailable state; the stylesheet contains the containment rules and the picture is never larger than its natural size; the block is hidden only while its editor is open.
- Method: test/page/mermaidLabelFit.test.ts (headless Chromium: the shown SVG opened as a document of its own, every label's text inside its box; the in-page measure of the real-window check agrees with it)
- Method: test/page/modules/mermaidPreviewEntry.test.ts (Mermaid measures in the styled measure element, removed after the drawing)
- Method: test/page/mermaidCompact.test.ts (headless Chromium: a state diagram and a flowchart are smaller than on main at commit 970f3d09, with labels drawn at 20px and read at 14px, shown at least 20 percent smaller than on main, none cut; one with an init font size of 28px is drawn and shown at 28px; `:width:` changes the shown width only)
- Method: test/page/modules/mermaidPreviewEntry.test.ts (the 20px size and the spacings given to Mermaid, each at most 60 percent of its default read from the installed package; the image shown at the display scale, not scaled again with a width or an own size; the author's font size set on the measure element)
- Method: test/page/modules/mermaidDisplaySize.test.ts (the size of a drawing from its viewBox, times the scale)
- Method: test/page/modules/mermaidAuthorSize.test.ts (the font size an init directive or front matter sets)
- Method: test/core/preview/previewStyles.test.ts (the measure element has the pinned size and no paragraph margin; the effective size is at least 12px)
- Method: test/visual/diagramCompactScenarios.ts (visual scenarios diagrams v39 to v42: the same diagrams in light, dark, cream and high contrast)
- Method: test/integration/realInput/previewWindow.ts (real VS Code window: every label of the demo flowchart fits its box as the image draws it)

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-129](SwRS-MDOKFSTUDIO-DIAG-129.md): A diagram renderer script loads only when the page holds a figure of its engine
- Supersedes:
  - [SwRS-MDOKFSTUDIO-DIAG-002](SwRS-MDOKFSTUDIO-DIAG-002.md): The Mermaid renderer loads only when a Mermaid figure exists
  - [SwRS-MDOKFSTUDIO-DIAG-003](SwRS-MDOKFSTUDIO-DIAG-003.md): Mermaid diagrams are drawn as inert pictures
  - [SwRS-MDOKFSTUDIO-DIAG-004](SwRS-MDOKFSTUDIO-DIAG-004.md): Mermaid pictures keep their natural size within the content width
  - [SwRS-MDOKFSTUDIO-DIAG-022](SwRS-MDOKFSTUDIO-DIAG-022.md): A diagram under edit is hidden
<!-- okf:links:end -->
