---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-005
uuid: d01c4567-6bd6-4a61-8877-fa513ab06ba6
title: "A writer sees both panes scroll together and keep the reading place"
description: "When a writer scrolls the text editor or a reader scrolls or clicks
  in the preview, Markdown OKF Studio SHALL bring the other pane to the same place,
  as the settings allow, and keep the preview on the same text through updates."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Scroll one pane, the other follows
- id: S2
  title: The reading line survives an update
user_need: "A writer needs the source and the preview to show the same passage, and
  a reader needs to keep their place when images load, panes resize or lines are added
  above, so that the two panes read as one view."
derived_by:
- SwRS-MDOKFSTUDIO-WORK-018
- SwRS-MDOKFSTUDIO-WORK-019
- SwRS-MDOKFSTUDIO-WORK-020
- SwRS-MDOKFSTUDIO-WORK-021
- SwRS-MDOKFSTUDIO-WORK-060
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/workspace.test.ts
accepted_in_files:
- test/integration/acceptance/lifecycle-sync.acceptance.ts
- test/integration/scroll-sync-suite.ts
---

## A writer sees both panes scroll together and keep the reading place

### Normative behavior

When a writer scrolls the text editor or a reader scrolls or clicks in the preview, Markdown OKF
Studio SHALL bring the other pane to the same place, as the settings allow, and keep the preview on
the same text through updates.

### Preserved stakeholder intent

A writer needs the source and the preview to show the same passage, and a reader needs to keep their
place when images load, panes resize or lines are added above, so that the two panes read as one
view.

### Rationale and constraints

- Both panes share one anchor, a source line, so a long paragraph maps to the right place.
- Moving the preview because of the editor never scrolls the editor back.
- Showing the source line for the preview happens without any editor being opened for it; nothing happens when no text editor shows the file.
- Scrolling in either pane never edits the document.
- While a block or field editor is open its screen position is the anchor.
- The reader chooses in the settings whether the preview follows the editor and whether the editor follows the preview.
- Splitting a Studio tab makes a source/Studio pair, where the same anchor also carries the Markdown document opened in either pane (see StRS-MDOKFSTUDIO-WORK-010).
- A change of these settings reloads the preview page.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Ed as Text editor
    participant Ext as Extension
    participant Pre as Preview
    Writer->>Ed: scrolls
    Ed->>Ext: first visible line
    Ext->>Pre: page scrolls to that line
    Pre-->>Ext: echo of the scroll, ignored
    Writer->>Pre: scrolls or clicks
    Pre->>Ext: top line of the preview
    Ext->>Ed: editor reveals the line
    Ext->>Pre: anchor restored after a patch
```

### Main paths

#### Path S1: Scroll one pane, the other follows

1. The editor and the preview show the same document
   - SwRS-MDOKFSTUDIO-WORK-018: the editor is scrolled and the preview follows, as far as the setting allows
   - Option SwRS-MDOKFSTUDIO-WORK-018 (refusal): with the setting off the preview does not follow the editor
2. The preview shows the line of the editor
   - SwRS-MDOKFSTUDIO-WORK-019: the reader scrolls the preview or activates a block and the source line is revealed in the editor
   - Option SwRS-MDOKFSTUDIO-WORK-019 (refusal): no visible text editor shows the file, so no editor moves
3. Both panes show the same source line

#### Path S2: The reading line survives an update

1. The preview is scrolled to a reading line
   - SwRS-MDOKFSTUDIO-WORK-020: the page keeps its scroll anchor, a source line, through the rebuild or edit
   - Option SwRS-MDOKFSTUDIO-WORK-020 (boundary): lines added or removed above the anchor
   - Option SwRS-MDOKFSTUDIO-WORK-021 (nominal): the host records the reading state of each valid report
2. The same source line stays at the reading line after the update

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-018](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-018.md): Scrolling the text editor scrolls the preview to the same line
  - [SwRS-MDOKFSTUDIO-WORK-019](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-019.md): Scrolling or clicking the preview reveals the source line
  - [SwRS-MDOKFSTUDIO-WORK-020](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-020.md): Both panes share one reading anchor that survives updates
  - [SwRS-MDOKFSTUDIO-WORK-021](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-021.md): A burst of reading-state reports reaches the host as few states
  - [SwRS-MDOKFSTUDIO-WORK-060](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-060.md): Markdown OKF Studio restores the reading state of recent documents
<!-- okf:links:end -->
