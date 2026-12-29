---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-013
uuid: 1ab8c705-1190-475c-bc2c-77bdfffb3964
title: A reader always sees the section being read
description: When a reader scrolls a document, Markdown OKF Studio SHALL keep
  the current heading and its parent headings pinned at the top of the preview
  without moving the text, as many levels as the reader set, from one to six.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Scroll and keep the section in view
- id: S2
  title: Change the depth of the band
user_need: A reader needs to know which section they are in while they scroll a
  long document, with the pinned headings never shifting or hiding the text, and
  to choose how much of the heading path stays visible, from the current heading
  alone up to six levels, so that they never lose their place.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-044
- SwRS-MDOKFSTUDIO-PREVIEW-045
- SwRS-MDOKFSTUDIO-PREVIEW-046
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/toolbar-navigation.acceptance.ts
---

## A reader always sees the section being read

### Normative behavior

When a reader scrolls a document, Markdown OKF Studio SHALL keep the current heading and its parent
headings pinned at the top of the preview without moving the text, as many levels as the reader set,
from one to six.

### Preserved stakeholder intent

A reader needs to know which section they are in while they scroll a long document, with the pinned
headings never shifting or hiding the text, and to choose how much of the heading path stays
visible, from the current heading alone up to six levels, so that they never lose their place.

### Rationale and constraints

- The pinned headings show the heading at the reading line with its parents, written with their `#` markers.
- The band follows every heading level from h1 to h6 of the running text (not the headings inside admonitions and the properties table), keeps each level on one line, cut with an ellipsis, and leaves room for the toolbar.
- The depth is set by the setting `markdownOkfSchemaStudio.preview.stickyHeadingDepth`; its default is three levels.
- A depth outside one to six is brought back into range, and a value that is not a number means the default.

### Use case diagram

```mermaid
sequenceDiagram
    actor Reader
    participant Pre as Preview
    participant Ext as Extension
    Reader->>Pre: scrolls
    Pre->>Pre: heading path up to the depth setting
    Pre-->>Reader: band with one line per heading, shadow under it
    Reader->>Ext: changes the sticky headings setting
    Ext->>Pre: new page
```

### Main paths

#### Path S1: Scroll and keep the section in view

1. The reader scrolls the document
   - SwRS-MDOKFSTUDIO-PREVIEW-044: a heading lies at or above the reading line and the sticky band shows it with its parent headings, up to the depth setting
   - Option SwRS-MDOKFSTUDIO-PREVIEW-044 (boundary): above the first heading the band is hidden
2. The band shows the current heading path
   - SwRS-MDOKFSTUDIO-PREVIEW-045: text passes under the band and a soft shadow is drawn below it
   - Option SwRS-MDOKFSTUDIO-PREVIEW-045 (boundary): at the top of the page no shadow is drawn
3. The current section stays pinned at the top

#### Path S2: Change the depth of the band

1. The band shows the current heading path
   - SwRS-MDOKFSTUDIO-PREVIEW-044: the depth setting is changed while a preview is open, and the page is loaded again with the new depth
   - Option SwRS-MDOKFSTUDIO-PREVIEW-044 (boundary): a value out of range or not a number is rounded, kept between 1 and 6, or replaced by 3
2. The band shows at most the configured number of lines

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-044](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-044.md): The sticky band shows the current heading path
  - [SwRS-MDOKFSTUDIO-PREVIEW-045](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-045.md): The sticky band stays at the top, aligned with the column
  - [SwRS-MDOKFSTUDIO-PREVIEW-046](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-046.md): The reading offset below the band settles without oscillation
<!-- okf:links:end -->
