---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-045
uuid: 67a093b8-afbc-4900-a4c8-55aaeb5f7cce
title: "Mermaid diagrams are shown compact unless the author sets a size"
description: "When Mermaid draws a diagram, Markdown OKF Studio SHALL draw it with
  the compact label size and spacings and show it scaled down, unless the diagram
  sets its own size, whose values then win."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
relates_to:
- SwRS-MDOKFSTUDIO-DIAG-001
scenarios:
- id: S1
  title: A diagram is compact by default
- id: S2
  title: A size the author sets wins
- id: S3
  title: The texts of a sequence diagram keep their sizes and fit their boxes
- id: S4
  title: The relationship labels of an entity diagram keep their size
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mermaidFont.ts
- src/page/modules/mermaidAuthorSize.ts
- src/page/modules/mermaidDisplaySize.ts
- src/page/modules/mermaidPreview.ts
- src/page/modules/mermaidSequenceNotes.ts
- src/page/modules/mermaidSizing.ts
- src/page/modules/mermaidTheme.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/page/mermaidCompact.test.ts
- test/page/mermaidSequenceNotes.test.ts
- test/page/mermaidUpgradeParity.test.ts
- test/page/modules/mermaidAuthorSize.test.ts
- test/page/modules/mermaidDisplaySize.test.ts
- test/page/modules/mermaidPreviewEntry.test.ts
- test/visual/diagramCompactScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Mermaid diagrams are shown compact unless the author sets a size

### Normative behavior

When Mermaid draws a diagram, Markdown OKF Studio SHALL draw it with the compact label size and spacings and show it scaled down, unless the diagram sets its own size, whose values then win.

### Scenario S1 (nominal): A diagram is compact by default

| Part | Outcome |
| --- | --- |
| Label size | drawn at 20px (`MERMAID_FONT_SIZE`, the one source of the Mermaid configuration and the theme variables) and shown scaled down by `MERMAID_DISPLAY_SCALE` (0.7, one constant, the width and height of the image), so the text reads at 14px, never under 12px; the texts of a sequence diagram and the relationship labels of an entity diagram are drawn smaller (S3, S4) |
| Spacings | one constant of the page (`COMPACT_SPACINGS`), per diagram type, of at most 60 percent (rounded up) of Mermaid's defaults: flowchart, state and class node and rank spacing (30 for 50), flowchart padding and diagram padding, entity-relationship spacing and padding, sequence actor and box margins |
| Shown size | at least 20 percent smaller than before this change in width and in height, for a flowchart and a state diagram drawn with the same text; a picture is never enlarged by the scale and a wide one is still capped to the content column (scenario S6 of SwRS-MDOKFSTUDIO-DIAG-001) |
| Shown width | `:width:` sets the width the picture is shown at and nothing else (no display scale then): Mermaid gets the same configuration with and without it, so the drawing and its natural size are the same |

- GIVEN a flowchart and a state diagram with no init directive, front matter size or spacing of their own
- WHEN the page draws them
- THEN Mermaid is initialized with the 20px label size and those spacings, the labels are drawn at 20px and fit their boxes, and the image is shown at 0.7 of its drawn size, so its text reads at 14px and the picture is at least 20 percent smaller than the one of the 16px drawing with Mermaid's own spacings
- AND the spacings and the display scale are part of the key of the drawing, so a diagram drawn with other values is drawn again

### Scenario S2 (boundary): A size the author sets wins

- GIVEN a diagram whose own `%%{init}%%` directive or front matter `config:` sets `themeVariables.fontSize` (for example 28px), or any spacing
- WHEN the page draws it
- THEN Mermaid merges the author's values over the page's, so each value the author sets wins and the others keep the compact ones, and the labels are measured at the author's font size so none is cut, and the picture is shown as drawn, with no display scale (the author's size is the size the reader sees)

### Scenario S3 (nominal): The texts of a sequence diagram keep their sizes and fit their boxes

| Diagram | Actor, message, note and frame texts | Title |
| --- | --- | --- |
| No size of its own | 16px (`MERMAID_SEQUENCE_FONT_SIZE`, Mermaid's own sequence size), shown scaled down like every diagram | 20px |
| `themeVariables.fontSize` of 28px | 16px | 28px |
| Top-level `fontSize` of 28 | 28px | 20px |

- GIVEN sequence diagrams with actors, messages, loop and other frames, and notes to the left, to the right and over one or two actors, notes longer than the room Mermaid gives them, among them notes with formatting (bold, italic, underline, superscript, a formula), with several lines, with a note font weight, family or size of the author's, or aligned left, centre or right (`sequence.noteAlign`)
- WHEN the page draws them, in the light, dark, cream and high contrast previews
- THEN each text has the size of the table, and each lies inside its note box, actor box or frame and inside the picture
- AND a note box that its text reaches out of grows on the side or sides the text reaches, and the picture with it, with no text moved: each line stays at the side or middle its alignment says (a centred note grows about its middle, a left or right aligned one to its free side); a line is measured as drawn, run by run in its own font, and a formula by the paths that draw it

### Scenario S4 (boundary): The relationship labels of an entity diagram keep their size

- GIVEN an entity diagram whose relationships carry labels, with no size of its own or with `themeVariables.fontSize` of 28px, with or without the hand-drawn look
- WHEN the page draws it
- THEN each relationship label is seen at 14px (`MERMAID_RELATIONSHIP_FONT_SIZE`) of the drawing, inside its box, while the entities take the diagram's size

### Verification notes

- Method: test/page/mermaidCompact.test.ts (headless Chromium: a state diagram and a flowchart are smaller than on main at commit 970f3d09, with labels drawn at 20px and read at 14px, shown at least 20 percent smaller than on main, none cut; one with an init font size of 28px is drawn and shown at 28px; `:width:` changes the shown width only)
- Method: test/page/modules/mermaidPreviewEntry.test.ts (the 20px size and the spacings given to Mermaid, each at most 60 percent of its default read from the installed package; the image shown at the display scale, not scaled again with a width or an own size; the author's font size reaching Mermaid as written)
- Method: test/page/modules/mermaidDisplaySize.test.ts (the size of a drawing from its viewBox, times the scale)
- Method: test/page/modules/mermaidAuthorSize.test.ts (the font size an init directive or front matter sets)
- Method: test/visual/diagramCompactScenarios.ts (visual scenarios diagrams v39 to v42: the same diagrams in light, dark, cream and high contrast)
- Method: test/core/preview/previewStyles.test.ts (the effective label size is at least 12px)
- Method: test/page/mermaidSequenceNotes.test.ts (headless Chromium, on the drawn picture: every `noteAlign` by one and several lines, short and long, plain and bold, over one actor, over two, left of and right of: each note inside its box and the picture, each line at the side of its alignment; formulas alone and among text, at the default size and in a large font of the author's)
- Method: test/page/mermaidUpgradeParity.test.ts (headless Chromium, on the drawn picture: the size and the fit of every text of two sequence diagrams in five previews and with both kinds of author size; the box of every formatted note and of every note in a font of the author's; the size and the box of the relationship labels of an entity diagram, plain and hand-drawn)
- Criteria: the 20px label size, the compact spacings and the display scale are given to Mermaid; a size the author sets wins and the picture is then shown as drawn; every text of a sequence diagram has the size of S3 and fits its box; a relationship label is seen at 14px of the drawing; the picture is never enlarged by the scale and a wide one is still capped to the content column.

### Known issues

- Known issue: The display scale shrinks the spacings, the borders and the shadow by the same factor as the text (a 1px border is shown at 0.7px).
- Known issue: At the default size the texts of a sequence diagram are shown at 11.2px and a relationship label of an entity diagram at 9.8px (16px and 14px scaled by 0.7), under the 12px of the other labels; these are the sizes drawn before Mermaid 13.
- Known issue: Mermaid 13 wraps the title of a frame of a sequence diagram (loop, alt and the others) to the width of the frame, so a title may take two lines, with no setting to prevent it.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-001: the figure and the picture that this size applies to

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
- Relates to:
  - [SwRS-MDOKFSTUDIO-DIAG-001](SwRS-MDOKFSTUDIO-DIAG-001.md): Mermaid fences become inert diagram pictures
<!-- okf:links:end -->
