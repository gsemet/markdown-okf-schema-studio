---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-055
uuid: df607535-523e-4daf-a0e2-165a9f88629c
title: A copied native selection puts the source text on the clipboard
description: When a reader copies a non-empty native selection in read or edit
  mode, Markdown OKF Studio SHALL put the source text of that selection on the
  clipboard and cancel the browser's copy.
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
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/rawCopy.ts
tested_in_files:
- test/integration/realInput/rawCopy.ts
- test/page/percentCommentLineInChromium.test.ts
- test/page/runtimeRawCopy.test.ts
- test/visual/capture_raw_copy.py
default_owner_email: gaetan@xeberon.net
---

## A copied native selection puts the source text on the clipboard

### Normative behavior

When a reader copies a non-empty native selection in read or edit mode, Markdown OKF Studio SHALL
put the source text of that selection on the clipboard and cancel the browser's copy.

### Scenario S1 (nominal): The raw copy takes over a native selection

- GIVEN source text of the shown render and a native text selection outside any text control
- WHEN the reader presses the copy chord
- THEN the page cancels the native copy and takes it as a raw copy, in read and edit mode

### Scenario S2 (boundary): The browser's copy stays where it must

- GIVEN no source text, a collapsed selection, a text control, an active block selection in edit mode, a selection only in interface chrome, or an edge in an old-side card
- WHEN the reader presses the copy chord
- THEN the browser's native copy runs

### Verification notes

- Method: unit tests of the page in test/page/runtimeRawCopy.test.ts (a copy with the source text of the shown render puts the Markdown on the clipboard and cancels the browser's copy; a copy before the text arrived, a collapsed selection, a selection outside the content and one in a text control stay native; with a block selection in edit mode the copy is the block copy's, in reading mode a leftover block selection does not block it); real VS Code input test test/integration/realInput/rawCopy.ts; visual capture test/visual/capture_raw_copy.py; test/page/percentCommentLineInChromium.test.ts (a copy on a page that holds a `% text` line).
- Detail: an edge that cannot be placed snaps to its element (SwRS-MDOKFSTUDIO-EDIT-069).
- Detail: a `% text` line in the page does not stop the raw copy.
- Criteria: each native case leaves the clipboard to the browser

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
