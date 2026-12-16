---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-010
uuid: de6a86f8-6dff-4331-a319-c3efe0208f61
title: A reader copies a selection as the exact Markdown under it
description: When a reader selects text of the preview with the mouse or the
  keyboard and presses the copy chord, the Studio SHALL put on the clipboard the
  raw Markdown of the source from the character under the selection's start to
  the character under its end, verbatim, and the rendered selection as HTML.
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
user_need: As a reader, when I select text in the preview and copy it, I want
  the Markdown written under the selection, formatting included (thematic
  breaks, tables, emphasis, links, directives and fences), so that pasting it
  into a Markdown editor gives the source and not the rendered text.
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
default_owner_email: gaetan@xeberon.net
---

## A reader copies a selection as the exact Markdown under it

### Normative behavior

When a reader selects text of the preview with the mouse or the keyboard and presses the copy chord, the Studio SHALL put on the clipboard the raw Markdown of the source from the character under the selection's start to the character under its end, verbatim, and the rendered selection as HTML.

### Preserved stakeholder intent

## User Need

As a reader, when I select text in the preview and copy it, I want the Markdown written under the selection, formatting included (thematic breaks, tables, emphasis, links, directives and fences), so that pasting it into a Markdown editor gives the source and not the rendered text.

### Rationale and constraints

- The text control, the block selection and a selection only in chrome keep the browser's copy.
- The cut is verbatim: the Studio does not rewrite or balance it here.

### Main paths

#### Path S1: Copy a selection verbatim

1. The preview shows a render of the document
   - SwRS-MDOKFSTUDIO-EDIT-054: the host gives the page the source text of that render
2. The page holds the source text of the render
   - SwRS-MDOKFSTUDIO-EDIT-055: the raw copy takes over the copy of a native selection
   - Option SwRS-MDOKFSTUDIO-EDIT-055 (boundary): a text control, a block selection or a selection only in chrome keep the browser's copy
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
  - [SwRS-MDOKFSTUDIO-EDIT-054](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-054.md): The host gives the page the source text of the render it shows
  - [SwRS-MDOKFSTUDIO-EDIT-055](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-055.md): The raw copy takes over a native selection except where the browser's copy must stay
  - [SwRS-MDOKFSTUDIO-EDIT-056](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-056.md): Each edge of a copied selection maps to a character of the source and the cut is verbatim
  - [SwRS-MDOKFSTUDIO-EDIT-057](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-057.md): A copied selection gives the source of generated content and included blocks whole
  - [SwRS-MDOKFSTUDIO-EDIT-058](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-058.md): Select all and copy gives the whole source exactly
  - [SwRS-MDOKFSTUDIO-EDIT-059](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-059.md): A copied selection never holds interface chrome nor the text of an old-side card
  - [SwRS-MDOKFSTUDIO-EDIT-060](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-060.md): The raw copy puts Markdown as plain text and the rendered selection as HTML
  - [SwRS-MDOKFSTUDIO-EDIT-061](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-061.md): The raw copy balances its edges only when the opt-in setting is on
  - [SwRS-MDOKFSTUDIO-EDIT-062](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-062.md): An inline construct cut by an edge is balanced with its delimiters
  - [SwRS-MDOKFSTUDIO-EDIT-063](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-063.md): A container cut by an edge is balanced with its opening and closing lines
  - [SwRS-MDOKFSTUDIO-EDIT-064](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-064.md): A code block cut by an edge is balanced with its fences
  - [SwRS-MDOKFSTUDIO-EDIT-065](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-065.md): A table cut by an edge is copied as whole rows or as one cell
  - [SwRS-MDOKFSTUDIO-EDIT-066](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-066.md): A list item cut by an edge keeps its marker and a shifted indentation
  - [SwRS-MDOKFSTUDIO-EDIT-067](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-067.md): A heading cut by an edge keeps its marker or its underline
  - [SwRS-MDOKFSTUDIO-EDIT-068](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-068.md): A definition, an HTML block or a footnote cut by an edge is balanced
  - [SwRS-MDOKFSTUDIO-EDIT-069](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-069.md): An edge the alignment cannot place snaps to its whole element
<!-- okf:links:end -->
