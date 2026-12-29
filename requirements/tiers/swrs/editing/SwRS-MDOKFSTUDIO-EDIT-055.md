---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-055
uuid: df607535-523e-4daf-a0e2-165a9f88629c
title: A copied native selection puts the source text on the clipboard
description: When a reader copies a non-empty native selection in read or edit
  mode, Markdown OKF Studio SHALL put the source text of that selection on the
  clipboard, or the shown text where it has no source text for it, and cancel
  the browser's copy.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-010
scenarios:
- id: S1
  title: The raw copy takes over a native selection
- id: S2
  title: The browser's copy stays where it must
- id: S3
  title: The shown text where there is no source text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopyTree.ts
- src/page/features/rawCopy.ts
tested_in_files:
- test/integration/realInput/rawCopy.ts
- test/page/localPathsInChromium.test.ts
- test/page/percentCommentLineInChromium.test.ts
- test/page/rawCopyChromeInChromium.test.ts
- test/page/runtimeRawCopy.test.ts
- test/visual/capture_raw_copy.py
default_owner_email: gaetan@xeberon.net
---

## A copied native selection puts the source text on the clipboard

### Normative behavior

When a reader copies a non-empty native selection in read or edit mode, Markdown OKF Studio SHALL
put the source text of that selection on the clipboard, or the shown text where it has no source
text for it, and cancel the browser's copy.

### Scenario S1 (nominal): The raw copy takes over a native selection

- GIVEN source text of the shown render and a native text selection outside any text control
- WHEN the reader presses the copy chord
- THEN the page cancels the native copy and takes it as a raw copy, in read and edit mode

### Scenario S2 (boundary): The browser's copy stays where it must

- GIVEN a collapsed selection, a selection outside the content, or a focus in a text control or an open editor
- WHEN the reader presses the copy chord
- THEN the browser's native copy runs

### Scenario S3 (boundary): The shown text where there is no source text

- GIVEN a selection that touches the content, with no source text, an active block selection in edit mode, a selection only in interface chrome, or an edge in an old-side card
- WHEN the reader copies
- THEN the page cancels the native copy: text/plain holds the shown text and text/html the rendered selection, cleaned as SwRS-MDOKFSTUDIO-EDIT-060 says, with nothing of an old-side card and no chrome (SwRS-MDOKFSTUDIO-EDIT-059)

### Verification notes

- Method: unit tests of the page in test/page/runtimeRawCopy.test.ts (a copy with the source text of the shown render puts the Markdown on the clipboard and cancels the browser's copy; a collapsed selection, a selection outside the content and one in a text control stay native; a selection only in interface chrome or with an edge in an old-side card holds the shown text; a copy before the text arrived, and one with a block selection in edit mode, holds the shown text, in reading mode a leftover block selection does not block it); real VS Code input test test/integration/realInput/rawCopy.ts; visual capture test/visual/capture_raw_copy.py; test/page/percentCommentLineInChromium.test.ts (a copy on a page that holds a `% text` line); test/page/localPathsInChromium.test.ts (S2 and S3 in Chromium); test/page/rawCopyChromeInChromium.test.ts (S1 in Chromium: a selection inside, from or to the current side of a side-by-side card is copied as Markdown).
- Detail: an edge that cannot be placed snaps to its element (SwRS-MDOKFSTUDIO-EDIT-069).
- Detail: a `% text` line in the page does not stop the raw copy.
- Criteria: each native case leaves the clipboard to the browser; each shown-text case holds no local path
- Detail: a copy or a cut of a block selection by its keys is the block copy's, taken before the browser's copy event.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
