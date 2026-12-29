---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-016
uuid: b64ab6ac-d54a-468a-a15a-6d59d4c8e1bf
title: "A writer pastes screenshots and rich text safely as Markdown"
description: "When a writer pastes an image, rich text or a URL into a block text
  box, or drops files on it, Markdown OKF Studio SHALL save an image next to the document,
  convert rich text to safe Markdown, turn a URL into a link or an image, and link
  or embed dropped files, each as one undoable step."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Paste a screenshot
- id: S2
  title: Paste rich text
user_need: "A writer needs to paste a screenshot and have it become a picture of the
  document without any dialog, to copy from a web page, a word processor or an editor
  and have the headings, lists, links and tables arrive as Markdown in the block,
  and to paste a URL or drop files and have them linked, so that no script or tracking
  content reaches a later reader."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-075
- SwRS-MDOKFSTUDIO-EDIT-110
- SwRS-MDOKFSTUDIO-EDIT-111
- SwRS-MDOKFSTUDIO-EDIT-112
- SwRS-MDOKFSTUDIO-EDIT-113
- SwRS-MDOKFSTUDIO-EDIT-114
- SwRS-MDOKFSTUDIO-EDIT-122
- SwRS-MDOKFSTUDIO-TRUST-003
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
- test/integration/realWindowGaps.ts
---

## A writer pastes screenshots and rich text safely as Markdown

### Normative behavior

When a writer pastes an image, rich text or a URL into a block text box, or drops files on it,
Markdown OKF Studio SHALL save an image next to the document, convert rich text to safe Markdown,
turn a URL into a link or an image, and link or embed dropped files, each as one undoable step.

### Preserved stakeholder intent

Writers expect pasted content to become Markdown and to join the text they type.

A writer needs to paste a screenshot and have it become a picture of the document without any
dialog, to copy from a web page, a word processor or an editor and have the headings, lists, links
and tables arrive as Markdown in the block, and to paste a URL or drop files and have them linked,
so that no script or tracking content reaches a later reader.

### Rationale and constraints

- Text on the clipboard always wins: the paste then stays an ordinary text paste.
- Markdown OKF Studio chooses the file name; it never overwrites a file and refuses anything that is not a png, jpeg, gif or webp image.
- Pasting as plain text stays available with the paste-as-plain-text key combination.
- When the conversion fails or leaves nothing, the plain text of the clipboard is pasted.
- Only a few link and image address schemes are kept; every other element contributes its text only.
- A saved image is referenced as a paragraph of its own; rich text is converted to Markdown without scripts, styles, hidden content or unsafe addresses and replaces the selection.
- A pasted URL becomes a link, an autolink or an image; files dropped from the Explorer are linked or embedded at the drop point.
- Each paste or drop is one undoable step, saved with the other text of that editor.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Page paste handler
    participant Host as Host
    participant Field as Text box
    Writer->>Page: paste, or drop files from the Explorer
    alt the clipboard holds text
        Page->>Field: ordinary text paste
    else an image only
        Page->>Host: save the image
        Host-->>Page: the file image-N with its extension
        Page->>Field: a reference as a paragraph of its own
    else rich text
        Page->>Host: convert to the safe subset
        Host-->>Page: Markdown
        Page->>Field: replace the selection
    else a URL
        Page->>Field: a link, an autolink or an image
    else files dropped from the Explorer
        Page->>Field: links or images at the drop point
    end
    Note over Page,Field: one undoable edit saved with the other text
```

Text on the clipboard always wins; every other branch ends in one undoable edit.

### Main paths

#### Path S1: Paste a screenshot

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-EDIT-111: the writer pastes a clipboard that holds only an image and the page sends it to the host
   - Option SwRS-MDOKFSTUDIO-EDIT-111 (refusal): the image cannot be read or the host refuses it
2. The host receives the image
   - SwRS-MDOKFSTUDIO-EDIT-110: the host saves the image in the folder of the document under a name it chooses
   - Option SwRS-MDOKFSTUDIO-EDIT-110 (refusal): a check fails
3. The image is saved next to the document
   - SwRS-MDOKFSTUDIO-EDIT-111: its reference is inserted as a paragraph of its own
4. An image reference stands as a paragraph of its own

#### Path S2: Paste rich text

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-EDIT-112: the writer pastes text/html and the host converts it to Markdown
   - Option SwRS-MDOKFSTUDIO-EDIT-112 (refusal): the conversion fails
2. The host converts the HTML
   - SwRS-MDOKFSTUDIO-EDIT-113: each known element is written as its Markdown
   - Option SwRS-MDOKFSTUDIO-EDIT-114 (refusal): an unsafe address keeps only the text
3. The selection is replaced by the converted Markdown

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-075](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-075.md): Files dropped from the Explorer become links or images
  - [SwRS-MDOKFSTUDIO-EDIT-110](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-110.md): The host saves a pasted image next to the document
  - [SwRS-MDOKFSTUDIO-EDIT-111](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-111.md): A pasted image is saved by the host and inserted as a paragraph
  - [SwRS-MDOKFSTUDIO-EDIT-112](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-112.md): Pasted rich text is converted to Markdown by the host
  - [SwRS-MDOKFSTUDIO-EDIT-113](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-113.md): Pasted HTML becomes the matching Markdown
  - [SwRS-MDOKFSTUDIO-EDIT-114](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-114.md): Pasted HTML never brings active content
  - [SwRS-MDOKFSTUDIO-EDIT-122](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-122.md): A pasted URL becomes a link, an autolink or an image
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
<!-- okf:links:end -->
