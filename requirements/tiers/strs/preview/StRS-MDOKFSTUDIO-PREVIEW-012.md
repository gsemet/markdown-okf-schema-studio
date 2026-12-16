---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-012
uuid: b143916d-7bf0-491a-91ca-db88ebd5f813
title: The reader finds and replaces text in the preview
description: The preview SHALL let the reader find text in the rendered page and
  replace it in the document, without leaving the preview.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Find a word and replace it
user_need: Readers and editors of a long document want to locate a word or
  phrase in what they read, see every occurrence, and change it in the document
  without switching to the text editor, with the rest of the file left as it is.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-041
- SwRS-MDOKFSTUDIO-PREVIEW-042
- SwRS-MDOKFSTUDIO-PREVIEW-043
default_owner_email: gaetan@xeberon.net
---

## The reader finds and replaces text in the preview

### Normative behavior

The preview SHALL let the reader find text in the rendered page and replace it in the document, without leaving the preview.

### Preserved stakeholder intent

Readers and editors of a long document want to locate a word or phrase in what they read, see every occurrence, and change it in the document without switching to the text editor, with the rest of the file left as it is.

### Rationale and constraints

- The search runs on the text the reader sees: tables, admonitions and folded sections included, never the hidden source.
- A replacement edits only the matched source spans and is one undo step; a match that does not map one-to-one to the source (a formula, a link target, generated text) is left alone and counted.
- Replace is off only while a block editor is open; finding always works. Cmd/Ctrl+F in the text editor keeps VS Code's own find.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Pre as Preview
    participant Host as Extension host
    participant Src as Source file
    Writer->>Pre: Cmd or Ctrl+F
    Pre-->>Writer: find bar, matches and count
    Writer->>Pre: Enter walks the matches
    Writer->>Pre: Replace all
    Pre->>Host: dry run, skipped count shown
    Host->>Src: edits the source spans in one undo step
    Note over Pre,Host: refused while a block editor is open
    Host-->>Pre: new counts
```

### Main paths

#### Path S1: Find a word and replace it

1. The preview page has the focus
   - SwRS-MDOKFSTUDIO-PREVIEW-041: the reader presses Cmd+F or Ctrl+F and a find bar opens with its field focused
   - Option SwRS-MDOKFSTUDIO-PREVIEW-041 (boundary): in the text editor, the key is left to VS Code
2. The find bar is open
   - SwRS-MDOKFSTUDIO-PREVIEW-042: the reader types a query, every match is painted and Enter moves to the next one
   - Option SwRS-MDOKFSTUDIO-PREVIEW-042: the options match case, whole word and regular expression narrow the search
3. The matches are walked
   - SwRS-MDOKFSTUDIO-PREVIEW-043: the reader replaces one or all matches, each in its source span, in one undo step
   - Option SwRS-MDOKFSTUDIO-PREVIEW-043 (boundary): a match that does not map one-to-one to the source is not replaced
   - Option SwRS-MDOKFSTUDIO-PREVIEW-043: while a block editor is open, the replacement is refused with the reason
4. The text is replaced in the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-041](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-041.md): Cmd/Ctrl+F opens a find bar over the preview
  - [SwRS-MDOKFSTUDIO-PREVIEW-042](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-042.md): The find bar paints the matches of the rendered text and walks them
  - [SwRS-MDOKFSTUDIO-PREVIEW-043](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-043.md): Replace edits only the matched source spans
<!-- okf:links:end -->
