---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-014
uuid: 92527f9b-0a65-4ae0-981f-3fd94a6c6ccc
title: A reader uses a table of contents beside the document
description: When a reader presses the Table of contents button, Markdown OKF
  Studio SHALL show or hide a column that lists the headings of the document,
  marks the section being read, lets the reader fold sections and jump to a
  heading, and keeps the text clear of it.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Open the table of contents and jump
- id: S2
  title: Narrow pane
user_need: A reader needs to open a table of contents next to a long document
  for an overview and close it for the room, with the choice remembered, to see
  where they are, to fold the sections they do not need and to jump to a heading
  without leaving the document, so that the document and the table of contents
  are read side by side and neither hides part of the other.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-045
- SwRS-MDOKFSTUDIO-PREVIEW-047
- SwRS-MDOKFSTUDIO-PREVIEW-048
- SwRS-MDOKFSTUDIO-PREVIEW-049
- SwRS-MDOKFSTUDIO-PREVIEW-050
- SwRS-MDOKFSTUDIO-PREVIEW-069
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/visual/scenarioDefinitions2.ts
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/toolbar-navigation.acceptance.ts
---

## A reader uses a table of contents beside the document

### Normative behavior

When a reader presses the Table of contents button, Markdown OKF Studio SHALL show or hide a column
that lists the headings of the document, marks the section being read, lets the reader fold sections
and jump to a heading, and keeps the text clear of it.

### Preserved stakeholder intent

A reader needs to open a table of contents next to a long document for an overview and close it for
the room, with the choice remembered, to see where they are, to fold the sections they do not need
and to jump to a heading without leaving the document, so that the document and the table of
contents are read side by side and neither hides part of the other.

### Rationale and constraints

- The column is off by default; a stored workspace choice opens it; the state of a restored panel wins.
- On a narrow pane the column is hidden while the button stays pressed, and the text keeps its width.
- Entries are indented by heading level; the column lists h1 to h4 (and, with the setting on, the items of top-level lists, one level below the heading before them) and says "No headings" for an empty document; headings inside admonitions and the properties table are not listed.
- The folded sections are remembered for the panel; the current section stays visible in the column.
- The text stays clear of the column in Margin, Auto and Full width mode and at the highest zoom, with no sideways scrolling of the page.
- The column starts below the toolbar and stays inside the pane.
- The pane width at which the column appears is specified in the software requirements.
- With the setting on, each list item listed is cut to its first line or about 80 characters.
- The tables and the pinned headings stay clear of the column as well as the text.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Column: open, wide pane
    Closed --> Rail: open, pane under 760 px
    Column --> Closed: close
    Rail --> Closed: close
    Column --> Column: current entry follows, click an entry, twisty
    Rail --> Rail: current entry follows, click an entry
    Column --> Column: state stored
```

### Main paths

#### Path S1: Open the table of contents and jump

1. The page is shown without the table of contents
   - SwRS-MDOKFSTUDIO-PREVIEW-047: the reader presses the Table of contents button and the column opens
   - Option SwRS-MDOKFSTUDIO-PREVIEW-047 (boundary): the initial state of the column
2. The column is open
   - SwRS-MDOKFSTUDIO-PREVIEW-049: the column lists the headings h1 to h4 that have text, in document order
   - Option SwRS-MDOKFSTUDIO-PREVIEW-049 (refusal): a document with no headings
3. The headings are listed
   - SwRS-MDOKFSTUDIO-PREVIEW-050: the reading line marks the current entry, and a click on an entry scrolls its heading to the reading line below the band
   - Option SwRS-MDOKFSTUDIO-PREVIEW-050 (boundary): the parent of the current entry is folded
4. The reader is at the heading they chose

#### Path S2: Narrow pane

1. The page is shown without the table of contents
   - SwRS-MDOKFSTUDIO-PREVIEW-047: the reader presses the Table of contents button and the column opens
2. The column is open
   - SwRS-MDOKFSTUDIO-PREVIEW-048: on a pane narrower than 760 pixels, a rail with one tick per heading is shown instead
   - Option SwRS-MDOKFSTUDIO-PREVIEW-048 (nominal): the content is padded for the rail
3. A rail with one tick per heading is shown

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-045](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-045.md): The sticky band stays at the top, aligned with the column
  - [SwRS-MDOKFSTUDIO-PREVIEW-047](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-047.md): The Table of contents button shows and hides the column
  - [SwRS-MDOKFSTUDIO-PREVIEW-048](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-048.md): The column sits below the toolbar and never covers the text
  - [SwRS-MDOKFSTUDIO-PREVIEW-049](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-049.md): The column lists the h1 to h4 headings with folding
  - [SwRS-MDOKFSTUDIO-PREVIEW-050](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-050.md): The column marks the section being read and jumps on click
  - [SwRS-MDOKFSTUDIO-PREVIEW-069](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-069.md): The column lists the items of top-level lists when a setting asks
<!-- okf:links:end -->
