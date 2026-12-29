---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-017
uuid: 0fc6a6e5-1fd4-490c-ab82-fd7e9571abb1
title: A reader sets how the panes scroll together and sees the cursor block
description: When a reader presses the Anchor button, Markdown OKF Studio SHALL
  switch, for that preview panel, whether the preview and the text editor scroll
  together, and, when the reader turns on the setting that marks the editor
  selection, outline in the preview the block that matches the cursor line of
  the text editor.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Scroll the two panes together
- id: S2
  title: See the cursor in the preview
user_need: A reader needs to choose per preview panel whether scrolling the text
  editor scrolls the preview, to be told by the button when there is no text
  editor to follow, and to see in the preview which block they work on in the
  text editor, so that the cursor block stays visible even when the preview does
  not follow the editor's scroll.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-061
- SwRS-MDOKFSTUDIO-PREVIEW-062
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/toolbar-navigation.acceptance.ts
- test/integration/scroll-sync-suite.ts
---

## A reader sets how the panes scroll together and sees the cursor block

### Normative behavior

When a reader presses the Anchor button, Markdown OKF Studio SHALL switch, for that preview panel,
whether the preview and the text editor scroll together, and, when the reader turns on the setting
that marks the editor selection, outline in the preview the block that matches the cursor line of
the text editor.

### Preserved stakeholder intent

A reader needs to choose per preview panel whether scrolling the text editor scrolls the preview, to
be told by the button when there is no text editor to follow, and to see in the preview which block
they work on in the text editor, so that the cursor block stays visible even when the preview does
not follow the editor's scroll.

### Rationale and constraints

- The first scroll mode comes from the setting `markdownOkfSchemaStudio.preview.scrollPreviewWithEditor`; the button overrides it for the panel.
- The button is disabled and never looks pressed while no text editor shows the file.
- In the Studio pane of a source/Studio pair the button stays enabled, because it is the pair's link: it also switches whether the panes follow the same document.
- The cursor mark is controlled by the setting `markdownOkfSchemaStudio.preview.markEditorSelection`, off by default.
- The mark goes to the block that contains the cursor line.
- The mark is refreshed when the editor scrolls or the preview is rendered again, not on every cursor move.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Ed as Text editor
    participant Ext as Extension
    participant Pre as Preview
    Writer->>Pre: pairs the preview with the editor
    Writer->>Pre: presses Anchor
    Pre->>Ext: mode stored
    Ext->>Pre: preview aligned
    Writer->>Ed: scrolls
    Ed->>Ext: cursor line, with the setting on
    Ext->>Pre: block outlined
```

### Main paths

#### Path S1: Scroll the two panes together

1. The Anchor button is enabled
   - SwRS-MDOKFSTUDIO-PREVIEW-061: the reader presses it, the button shows the anchor mode and the pairing, and the preview is aligned with the first visible line of each text editor that shows its document
   - Option SwRS-MDOKFSTUDIO-PREVIEW-061 (refusal): no text editor shows the file, so the button is disabled
2. The preview and the text editor scroll together
   - SwRS-MDOKFSTUDIO-PREVIEW-061: the choice is kept for the panel
   - Option SwRS-MDOKFSTUDIO-PREVIEW-061 (refusal): a value that is not a boolean is not accepted by the host
3. The panel keeps the choice

#### Path S2: See the cursor in the preview

1. The setting that marks the editor selection is on
   - SwRS-MDOKFSTUDIO-PREVIEW-062: the host sends the cursor line and the preview outlines the block that contains it
   - Option SwRS-MDOKFSTUDIO-PREVIEW-062 (refusal): with the setting off or no editor, nothing is outlined
2. The block that matches the cursor line is outlined

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-061](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-061.md): The Anchor button switches whether the preview follows the editor
  - [SwRS-MDOKFSTUDIO-PREVIEW-062](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-062.md): The block at the editor cursor is outlined when the setting is on
<!-- okf:links:end -->
