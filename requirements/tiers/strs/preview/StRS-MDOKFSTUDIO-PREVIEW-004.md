---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-004
uuid: 456ca960-d029-4fd4-a54b-0e064757c01d
title: A reader never scrolls the preview page sideways
description: When a document holds wide content, long words or long URLs,
  Markdown OKF Studio SHALL keep the preview page free of sideways scrolling in
  every width mode, theme and pane width, and let a table wider than the pane
  scroll sideways inside its own box.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-17T22:30:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-17T22:30:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: A wide table
- id: S2
  title: Long words and URLs
user_need: A reader needs to read a document, whatever its content, theme or
  pane size, without scrolling the whole page sideways, to reach every column of
  a wide table without the page moving, to tell that there is more to scroll to
  and to find short identifiers readable, so that the page stays still while
  they read.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-016
- SwRS-MDOKFSTUDIO-PREVIEW-023
- SwRS-MDOKFSTUDIO-PREVIEW-073
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/layout-width.acceptance.ts
---

## A reader never scrolls the preview page sideways

### Normative behavior

When a document holds wide content, long words or long URLs, Markdown OKF Studio SHALL keep the
preview page free of sideways scrolling in every width mode, theme and pane width, and let a table
wider than the pane scroll sideways inside its own box.

### Preserved stakeholder intent

A reader needs to read a document, whatever its content, theme or pane size, without scrolling the
whole page sideways, to reach every column of a wide table without the page moving, to tell that
there is more to scroll to and to find short identifiers readable, so that the page stays still
while they read.

### Rationale and constraints

- Holds in Margin, Auto and Full width, in light, dark and forced cream themes, and in panes from 360 to 2000 px wide.
- A wide block scrolls or widens inside its own box or breaks out within the pane; long words and bare URLs wrap.
- Covers every visual scenario, including the GitHub Flavored Markdown gallery (five alerts, strikethrough, footnotes, task checkboxes, right-aligned column, raw HTML table, details, autolink) in dark and light at 900 px and light at 460 px; the gallery's atomic parts belong to the gfm scope.
- A table wider than the pane scrolls inside its own box (maximum width 100% of the column, horizontal scroll), for example a service-level table at 460 px and a sixteen-column table at 900 px, both reaching their far-right column.
- The shading of overflowing edges and the single-line effect on short identifiers (one word of at most 24 characters, such as `nw-02` or `North`) apply only while the table overflows by more than 1 px, stop when the table fits, and never apply to the properties table.
- In Auto width a table wider than the column breaks out of it instead; that case belongs to the width-modes use case.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Rendered
    Rendered --> Measured: each block is measured
    Measured --> Scrolling: a table wider than the box
    Measured --> AsIs: a table that fits
    Measured --> Wrapped: a long word or a long URL
    Scrolling: Scrolls in its own box with shaded edges
    AsIs: Left as it is
    Wrapped: The text wraps
    Scrolling --> NoOverflow
    AsIs --> NoOverflow
    Wrapped --> NoOverflow
    NoOverflow: No sideways scroll of the page, within 1 px
    NoOverflow --> [*]
```

Every branch ends with a page that does not scroll sideways.

### Main paths

#### Path S1: A wide table

1. A document holds a table wider than the pane
   - SwRS-MDOKFSTUDIO-PREVIEW-023: the table scrolls sideways inside its own box, limited to the column width
   - Option SwRS-MDOKFSTUDIO-PREVIEW-023 (refusal): a table that fits is left as it is
   - Option SwRS-MDOKFSTUDIO-PREVIEW-073 (nominal): a content table cell keeps a minimum width of a few letters
2. The table scrolls in its own box and the page does not widen

#### Path S2: Long words and URLs

1. A document holds long words or long URLs
   - SwRS-MDOKFSTUDIO-PREVIEW-016: the page stays free of sideways scrolling in every width mode, theme and pane width
   - Option SwRS-MDOKFSTUDIO-PREVIEW-016 (nominal): each width mode at 460 px
2. The page does not scroll sideways

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-016](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-016.md): The preview page never scrolls sideways
  - [SwRS-MDOKFSTUDIO-PREVIEW-023](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-023.md): A wide table scrolls inside its own box with shaded edges
  - [SwRS-MDOKFSTUDIO-PREVIEW-073](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-073.md): A content table cell keeps a minimum width of a few letters
<!-- okf:links:end -->
