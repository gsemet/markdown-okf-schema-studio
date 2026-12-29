---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-006
uuid: 013beb81-67c8-4cb7-a324-7b57ff9a1459
title: A reader sees every document start clear of the top and the toolbar
description: When a document opens in read or edit mode, Markdown OKF Studio
  SHALL start its first element at a uniform distance below the top of the pane
  and keep that element's controls reachable when the floating toolbar would
  cover it.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: The first element starts below the top
- id: S2
  title: The toolbar covers the first control
user_need: A reader or a writer needs to see every document start at the same
  comfortable distance below the top, whether it opens with text, a heading, a
  table, a picture, an admonition, properties or an empty page, and to click the
  first block editor, the Start writing button and the properties controls at
  any pane width, so that the floating toolbar never covers them.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-018
- SwRS-MDOKFSTUDIO-PREVIEW-019
- SwRS-MDOKFSTUDIO-PREVIEW-024
- SwRS-MDOKFSTUDIO-PREVIEW-072
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/layout-width.acceptance.ts
---

## A reader sees every document start clear of the top and the toolbar

### Normative behavior

When a document opens in read or edit mode, Markdown OKF Studio SHALL start its first element at a
uniform distance below the top of the pane and keep that element's controls reachable when the
floating toolbar would cover it.

### Preserved stakeholder intent

A reader or a writer needs to see every document start at the same comfortable distance below the
top, whether it opens with text, a heading, a table, a picture, an admonition, properties or an
empty page, and to click the first block editor, the Start writing button and the properties
controls at any pane width, so that the floating toolbar never covers them.

### Rationale and constraints

- The gap is 40 px (within 4 px) for a paragraph, h1, h2, h3, table, image, admonition, properties table and schema properties table, in read mode and in edit mode, in light and dark.
- The gap is a top margin of the first child, so the text column itself never moves.
- The open first-block editor, with its edition palette on top, and the Start writing button of an empty document keep the same 40 px.
- Where the toolbar sits beside the column (wide panes such as 900 and 1600 px) nothing is added and the first element keeps exactly the 40 px gap.
- In a wide pane the first-block editor keeps its 40 px by giving up the width the toolbar covers; the Start writing button is pushed down only when the button itself sits under the toolbar.
- In a narrow pane (480 px or less, down to 360 px) an interactive first element the toolbar would cover is pushed down just far enough to clear it; a leading properties table gives up width for a right-aligned Description toggle and is pushed down for a left-aligned badge or link.
- The clearance is measured again after a resize, a content or toolbar change, a toolbar collapse, a web font load and the next animation frames until quiet, throttled to avoid a burst of updates.
- The page publishes the toolbar's bottom edge so that the edition palette sticks below the toolbar only where the toolbar shares space with the column.
- Known issue: the 480 px limit between wide and narrow is a rule of the visual tests only; the code decides by overlap with the toolbar and a 320 px minimum frame width, so a 481 px pane with a long toolbar could also push content down.

### Use case diagram

```mermaid
sequenceDiagram
    participant Page as Page runtime
    participant Measure as Clearance measure
    participant CSS as Page style
    Page->>Measure: the page opens, or a resize, a font load, a toolbar collapse or a width mode change
    loop until the layout is quiet
        Measure->>Measure: read the rectangles of the toolbar, the column and the first control
        Measure->>Page: publish the first clearance, the first inset and the toolbar bottom
    end
    Page->>CSS: the published values
    CSS->>CSS: move the first control down or narrow it out of the toolbar's way
```

The clearance is measured again until the layout is quiet.

### Main paths

#### Path S1: The first element starts below the top

1. A document opens in read mode or in edit mode
   - SwRS-MDOKFSTUDIO-PREVIEW-018: the first element starts 40 px below the top of the pane
   - Option SwRS-MDOKFSTUDIO-PREVIEW-018 (boundary): other first blocks and the Start writing button follow the same gap
2. The first element is 40 px below the top
   - SwRS-MDOKFSTUDIO-PREVIEW-024: when the floating toolbar overlaps the column, the first running text wraps outside the toolbar and other blocks start below it
   - Option SwRS-MDOKFSTUDIO-PREVIEW-024 (boundary): a toolbar beside the column reserves nothing
3. The first blocks are clear of the floating toolbar

#### Path S2: The toolbar covers the first control

1. The floating toolbar covers the first control of the page
   - SwRS-MDOKFSTUDIO-PREVIEW-019: the page moves the control down or narrows it out of the toolbar's way
   - Option SwRS-MDOKFSTUDIO-PREVIEW-019 (nominal): a toolbar beside the column gives a clearance of 0
2. The first control is clear of the toolbar
   - SwRS-MDOKFSTUDIO-PREVIEW-019: the page measures the clearance again when the window, the toolbar or the width mode changes
   - Option SwRS-MDOKFSTUDIO-PREVIEW-072 (nominal): the toolbar publishes its bottom edge for the sticky palette
   - Option SwRS-MDOKFSTUDIO-PREVIEW-019 (boundary): a burst of updates is measured in one trailing update
3. The clearance follows the layout

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-018](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-018.md): The first element starts at a uniform distance below the top
  - [SwRS-MDOKFSTUDIO-PREVIEW-019](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-019.md): A control under the floating toolbar moves or narrows out of its way
  - [SwRS-MDOKFSTUDIO-PREVIEW-024](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-024.md): Body text keeps clear of the floating toolbar
  - [SwRS-MDOKFSTUDIO-PREVIEW-072](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-072.md): The toolbar bottom edge is published for the sticky palette
<!-- okf:links:end -->
