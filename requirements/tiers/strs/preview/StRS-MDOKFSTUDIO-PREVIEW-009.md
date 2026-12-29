---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-009
uuid: 83e5bfc4-095c-4274-97a5-8fab82acec17
title: A reader zooms the text and the column and keeps the zoom
description: When the reader presses Zoom in or Zoom out, Markdown OKF Studio
  SHALL scale the text and the content column together between 70 % and 200 % in
  steps of 10 points, keep the reading position, and remember the zoom for the
  workspace and for the panel.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-WORK-027
- SwRS-MDOKFSTUDIO-WORK-028
scenarios:
- id: S1
  title: Zoom in and keep the zoom
user_need: A reader needs to enlarge or shrink the text with two buttons, the
  column growing or shrinking with it, to see the zoom the next click gives, to
  stay on the text being read and to find the text size again in every preview
  of the workspace, also after reloading the window or reopening the preview, so
  that reading stays comfortable.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-031
- SwRS-MDOKFSTUDIO-PREVIEW-032
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/theme-zoom.acceptance.ts
---

## A reader zooms the text and the column and keeps the zoom

### Normative behavior

When the reader presses Zoom in or Zoom out, Markdown OKF Studio SHALL scale the text and the
content column together between 70 % and 200 % in steps of 10 points, keep the reading position, and
remember the zoom for the workspace and for the panel.

### Preserved stakeholder intent

A reader needs to enlarge or shrink the text with two buttons, the column growing or shrinking with
it, to see the zoom the next click gives, to stay on the text being read and to find the text size
again in every preview of the workspace, also after reloading the window or reopening the preview,
so that reading stays comfortable.

### Rationale and constraints

- The buttons are on toolbar row 3; the range 70 to 200 % is stated in the CHANGELOG, docs/user/toolbar.md only lists the buttons.
- Zoom starts at 100 %. At 70 % or 200 % the matching button is disabled.
- The toolbar buttons keep their size; only the content text, the heading band text and the column scale.
- The page never scrolls sideways at any zoom (layout-width requirements).
- Precedence at start: the zoom saved with the panel, then the zoom stored for the workspace, then 100 %.
- A zoom change does not draw the document again.
- A zoom that VS Code cannot save still holds until the window closes.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Zoom100: no zoom saved
    Zoom100: 100 percent
    Zoom70: 70 percent, Zoom out disabled
    Zoom200: 200 percent, Zoom in disabled
    Zoom100 --> Zoom70: Zoom out, steps of 10 points
    Zoom100 --> Zoom200: Zoom in, steps of 10 points
    Zoom70 --> Zoom100: Zoom in, steps of 10 points
    Zoom200 --> Zoom100: Zoom out, steps of 10 points
    note right of Zoom100: reopening starts from the panel zoom, else the workspace zoom, else 100
```

Zoom moves in steps of 10 points between the two limits.

### Main paths

#### Path S1: Zoom in and keep the zoom

1. The page is shown at a zoom
   - SwRS-MDOKFSTUDIO-PREVIEW-031: the reader presses Zoom in, which changes the zoom by 10 points
   - Option SwRS-MDOKFSTUDIO-PREVIEW-031 (boundary): at the last step the button is disabled at its limit
   - Option SwRS-MDOKFSTUDIO-PREVIEW-031 (refusal): a click at a limit changes nothing
2. The zoom has changed
   - SwRS-MDOKFSTUDIO-PREVIEW-032: the content font size and the content column width are set from the zoom, never wider than the pane
3. The text and the column are scaled together
   - SwRS-MDOKFSTUDIO-WORK-027: the host stores the zoom for the workspace
4. The zoom is stored
   - SwRS-MDOKFSTUDIO-WORK-028: the preview opens again at the saved zoom
   - Option SwRS-MDOKFSTUDIO-WORK-028 (boundary): the zoom is rounded to the grid and clamped
5. The page opens at the zoom the reader chose

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-031](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-031.md): Zoom in and Zoom out change the zoom by 10 points within limits
  - [SwRS-MDOKFSTUDIO-PREVIEW-032](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-032.md): Zoom scales the text and the column without a redraw
- Depends on:
  - [SwRS-MDOKFSTUDIO-WORK-027](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-027.md): A view choice made on the page is stored for the workspace
  - [SwRS-MDOKFSTUDIO-WORK-028](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-028.md): A new page starts each view choice from its saved or default value
<!-- okf:links:end -->
