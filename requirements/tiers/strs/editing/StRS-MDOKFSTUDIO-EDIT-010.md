---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-010
uuid: de6a86f8-6dff-4331-a319-c3efe0208f61
title: "A reader copies a selection as the exact Markdown under it"
description: "When a reader selects text of the preview with the mouse or the keyboard
  and presses the copy chord, Markdown OKF Studio SHALL put on the clipboard the raw
  Markdown of the source from the character under the selection's start to the character
  under its end, verbatim, and the rendered selection as HTML."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Copy a selection verbatim
- id: S2
  title: Copy a selection that an edge cuts inside a construct
user_need: "A reader needs the Markdown written under a selection of the preview,
  formatting included (thematic breaks, tables, emphasis, links, directives and fences),
  when copying it, so that pasting it into a Markdown editor gives the source and
  not the rendered text."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-054
- SwRS-MDOKFSTUDIO-EDIT-055
- SwRS-MDOKFSTUDIO-EDIT-056
- SwRS-MDOKFSTUDIO-EDIT-057
- SwRS-MDOKFSTUDIO-EDIT-058
- SwRS-MDOKFSTUDIO-EDIT-059
- SwRS-MDOKFSTUDIO-EDIT-060
- SwRS-MDOKFSTUDIO-EDIT-061
- SwRS-MDOKFSTUDIO-EDIT-062
- SwRS-MDOKFSTUDIO-EDIT-063
- SwRS-MDOKFSTUDIO-EDIT-064
- SwRS-MDOKFSTUDIO-EDIT-065
- SwRS-MDOKFSTUDIO-EDIT-066
- SwRS-MDOKFSTUDIO-EDIT-067
- SwRS-MDOKFSTUDIO-EDIT-068
- SwRS-MDOKFSTUDIO-EDIT-069
- SwRS-MDOKFSTUDIO-EDIT-141
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/realInput/rawCopy.ts
---

## A reader copies a selection as the exact Markdown under it

### Normative behavior

When a reader selects text of the preview with the mouse or the keyboard and presses the copy chord,
Markdown OKF Studio SHALL put on the clipboard the raw Markdown of the source from the character
under the selection's start to the character under its end, verbatim, and the rendered selection as
HTML.

### Preserved stakeholder intent

A reader needs the Markdown written under a selection of the preview, formatting included (thematic
breaks, tables, emphasis, links, directives and fences), when copying it, so that pasting it into a
Markdown editor gives the source and not the rendered text.

### Rationale and constraints

- A text control and an open editor keep the browser's copy.
- Where there is no Markdown to give (no source text yet, a block selection, a selection only in chrome, an edge in an old-side
  card), the clipboard holds the shown text, and the rendered selection as HTML with no chrome and no local path.
- The cut is verbatim: Markdown OKF Studio does not rewrite or balance it here.

### Use case diagram

A reader copies a selection of the preview.

```mermaid
sequenceDiagram
    actor R as Reader
    participant P as Preview page
    participant H as Host
    R->>P: selects text of the preview and presses the copy chord
    P->>P: maps each edge of the selection to a character of the source
    P-->>R: the clipboard holds the Markdown under the selection and the rendered selection as HTML
    Note over R,H: a text control keeps the browser's copy, a selection with no Markdown to give is copied as its shown text
```

### Main paths

#### Path S1: Copy a selection verbatim

1. The preview shows a render of the document
   - SwRS-MDOKFSTUDIO-EDIT-054: the host gives the page the source text of that render
2. The page holds the source text of the render
   - SwRS-MDOKFSTUDIO-EDIT-055: the raw copy takes over the copy of a native selection
   - Option SwRS-MDOKFSTUDIO-EDIT-055 (boundary): a text control or an open editor keeps the browser's copy, and a selection with no Markdown to give is copied as its shown text
3. The reader copies a selection
   - SwRS-MDOKFSTUDIO-EDIT-056: each edge of the selection maps to a character of the source and the cut is verbatim
   - Option SwRS-MDOKFSTUDIO-EDIT-057 (nominal): generated content and included blocks are copied whole
   - Option SwRS-MDOKFSTUDIO-EDIT-058 (nominal): select all and copy gives the whole source
   - Option SwRS-MDOKFSTUDIO-EDIT-059 (boundary): interface chrome and the text of an old-side card never enter the copy
4. The cut is made
   - SwRS-MDOKFSTUDIO-EDIT-060: the clipboard gets the Markdown as plain text and the rendered selection as HTML
5. The clipboard holds the Markdown under the selection

#### Path S2: Copy a selection that an edge cuts inside a construct

1. The reader copies a selection that an edge cuts inside a construct
   - SwRS-MDOKFSTUDIO-EDIT-061: the raw copy balances its edges when the opt-in setting is on
   - Option SwRS-MDOKFSTUDIO-EDIT-061 (nominal): with the setting off the cut stays verbatim
2. The edge falls inside a construct
   - SwRS-MDOKFSTUDIO-EDIT-062: an inline construct is balanced with its delimiters
   - Option SwRS-MDOKFSTUDIO-EDIT-063 (nominal): a container gets its opening and closing lines
   - Option SwRS-MDOKFSTUDIO-EDIT-064 (nominal): a code block gets its fences
   - Option SwRS-MDOKFSTUDIO-EDIT-065 (nominal): a table is copied as whole rows or as one cell
   - Option SwRS-MDOKFSTUDIO-EDIT-066 (nominal): a list item keeps its marker and a shifted indentation
   - Option SwRS-MDOKFSTUDIO-EDIT-067 (nominal): a heading keeps its marker or its underline
   - Option SwRS-MDOKFSTUDIO-EDIT-068 (nominal): a definition, an HTML block or a footnote is balanced
   - Option SwRS-MDOKFSTUDIO-EDIT-069 (boundary): an edge the alignment cannot place snaps to its whole element
3. The cut is made
   - SwRS-MDOKFSTUDIO-EDIT-060: the clipboard gets the Markdown as plain text and the rendered selection as HTML
4. The clipboard holds the Markdown under the selection

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-054](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-054.md): The page holds the source text of the render it shows
  - [SwRS-MDOKFSTUDIO-EDIT-055](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-055.md): A copied native selection puts the source text on the clipboard
  - [SwRS-MDOKFSTUDIO-EDIT-056](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-056.md): A copied selection is the source cut verbatim between its two edges
  - [SwRS-MDOKFSTUDIO-EDIT-057](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-057.md): A copied selection gives generated and included content as source
  - [SwRS-MDOKFSTUDIO-EDIT-058](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-058.md): Select all and copy gives the whole source exactly
  - [SwRS-MDOKFSTUDIO-EDIT-059](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-059.md): A copied selection leaves out interface chrome and old-side cards
  - [SwRS-MDOKFSTUDIO-EDIT-060](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-060.md): A copy sets plain text to Markdown and HTML to the rendered selection
  - [SwRS-MDOKFSTUDIO-EDIT-061](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-061.md): The raw copy balances its edges only when the opt-in setting is on
  - [SwRS-MDOKFSTUDIO-EDIT-062](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-062.md): An inline construct cut by an edge is balanced with its delimiters
  - [SwRS-MDOKFSTUDIO-EDIT-063](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-063.md): A container cut by an edge is balanced with its framing lines
  - [SwRS-MDOKFSTUDIO-EDIT-064](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-064.md): A code block cut by an edge is balanced with its fences
  - [SwRS-MDOKFSTUDIO-EDIT-065](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-065.md): A table cut by an edge is copied as whole rows or as one cell
  - [SwRS-MDOKFSTUDIO-EDIT-066](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-066.md): A list item cut by an edge keeps its marker and shifted indent
  - [SwRS-MDOKFSTUDIO-EDIT-067](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-067.md): A heading cut by an edge keeps its marker or its underline
  - [SwRS-MDOKFSTUDIO-EDIT-068](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-068.md): A definition, an HTML block or a footnote cut by an edge is balanced
  - [SwRS-MDOKFSTUDIO-EDIT-069](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-069.md): An edge the alignment cannot place snaps to its whole element
  - [SwRS-MDOKFSTUDIO-EDIT-141](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-141.md): A drag out of the preview carries no local path
<!-- okf:links:end -->
