---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-132
uuid: 8bec7af4-b568-4ad0-b9c1-fa0a11b4c8be
title: "The page does not follow an editor scroll caused by an edit"
description: "While a block editor is open and the autosave applies an edit to the
  document, Markdown OKF Studio SHALL keep the page where it is, ignoring the scroll
  of the text editor to the applied edit, until the autosave has settled."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-012
scenarios:
- id: S1
  title: A pasted text is applied by the autosave
- id: S2
  title: After the guard window
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/blockEdits.ts
- src/session/features/scrollSync.ts
tested_in_files:
- test/integration/tallBlockScroll.test.ts
- test/page/runtimeEditorScenarios.test.ts
- test/session/blockReq.requirements.test.ts
- test/session/toolbarReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The page does not follow an editor scroll caused by an edit

### Normative behavior

While a block editor is open and the autosave applies an edit to the document, Markdown OKF Studio SHALL keep the page where it is, ignoring the scroll of the text editor to the applied edit, until the autosave has settled.

### Scenario S1 (nominal): A pasted text is applied by the autosave

- GIVEN an open block editor and a large paste in its text box
- WHEN the autosave applies the pasted text to the document
- THEN the editor stays open, the caret stays where the paste ended and the page does not move, from the start of the autosave until 750 ms after it settled (CR 134)

### Scenario S2 (boundary): After the guard window

- GIVEN the autosave has settled more than 750 ms ago
- WHEN the text editor scrolls for another reason
- THEN the page follows that scroll as usual

### Verification notes

- Method: test/integration/tallBlockScroll.test.ts (the 90-paragraph paste: the caret at the end of the paste is in view and the page is not moved by the applied edit)
- Method: test/session/toolbarReq.requirements.test.ts (the editor's scroll is ignored during the guard and followed after it)
- Criteria: The page scroll offset is unchanged by the scroll of the text editor during the autosave and the 750 ms after it.
- Details: the guard lasts from the start of the autosave until 750 ms after it settled; the editor stays open and the caret stays where the edit ended.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-012](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-012.md): A writer edits a block with the palette in reach and the editor open
<!-- okf:links:end -->
