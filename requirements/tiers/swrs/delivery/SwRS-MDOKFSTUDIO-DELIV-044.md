---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-044
uuid: bf97b7a0-d779-4ee8-895a-5ebcdc037b2a
title: Canvas saves preserve competing document versions
description: When a canvas edit is saved, Markdown OKF Studio SHALL preserve the
  previous file, keep both changes of a competing save when the edit applies
  without doubt, otherwise keep a downloadable draft, and refresh saved changes.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-006
scenarios:
- id: S1
  title: A matching revision writes to disk, preserves a recovery copy, and
    refreshes external file and diagram changes
- id: S2
  title: A stale revision the edit cannot be applied to keeps a downloadable
    draft and reloads cleanly on request
- id: S3
  title: An edit made on a stale revision is applied again to the file and both
    changes are kept
- id: S4
  title: Replies of the writer and of the competing save to one thread are both
    kept
- id: S5
  title: A refresh leaves the typed text of an open comment box or reply in the
    page
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/core/comments/mergeEdit.ts
- src/host-web/canvasClient.ts
- src/node-services/copilotCanvas/applyAgain.ts
- src/node-services/copilotCanvas/document.ts
- src/node-services/copilotCanvas/files.ts
tested_in_files:
- test/core/comments/mergeEdit.test.ts
- test/embed/copilotCanvas.test.ts
- test/embed/copilotCanvasWalks.test.ts
- test/node-services/copilotCanvas.test.ts
---

## Canvas saves preserve competing document versions

### Normative behavior

When a canvas edit is saved, Markdown OKF Studio SHALL preserve the previous file, keep both changes of a competing save when the edit applies without doubt, otherwise keep a downloadable draft, and refresh saved changes.

### Scenario S1 (nominal): A matching revision writes to disk, preserves a recovery copy, and refreshes external file and diagram changes

- GIVEN an open canvas panel holding the current revision of a workspace Markdown file
- WHEN the writer saves an edit from Studio, or an external tool saves the Markdown file or a referenced diagram file
- THEN the canvas write preserves the previous version in the recovery folder and updates the file and revision, while an external save refreshes the rendered preview without losing clean state

### Scenario S2 (refusal): A stale revision the edit cannot be applied to keeps a downloadable draft and reloads cleanly on request

- GIVEN an open canvas panel whose base revision no longer matches the file on disk after a competing save
- AND the edit cannot be applied without doubt: a place of the edit is not certain (the same line, or two insertions at one point), the text the edit was made on is unknown, or the result would hold a new invalid or orphaned thread
- WHEN the canvas attempts to save the edit
- THEN the host refuses the write without touching the newer disk file, keeps the unsaved draft downloadable from the canvas header, pauses automatic saving, and loads the latest disk revision into a clean preview when the writer clicks Reload

### Scenario S3 (nominal): An edit made on a stale revision is applied again to the file and both changes are kept

- GIVEN a competing save that changed other lines than the writer's comment, ticked task or block edit
- WHEN the canvas saves that edit
- THEN the host applies the difference between the text the edit was made on and the text sent to the file, saves it, and the header shows "Saved."
- AND a further edit made before the page shows the saved file still keeps the competing change

### Scenario S4 (boundary): Replies of the writer and of the competing save to one thread are both kept

- GIVEN a thread that the writer and a competing save both replied to
- WHEN the canvas saves the writer's reply
- THEN the file holds the competing reply followed by the writer's, and the writer's reply notifies once

### Scenario S5 (boundary): A refresh leaves the typed text of an open comment box or reply in the page

- GIVEN a comment box or a reply editor with typed text
- WHEN the canvas takes a new saved file or new resources into the page
- THEN the box or the popover still holds the text, and a comment saved during the refresh is not refused

### Verification notes

- Method: test
- Criteria: unit and browser tests verify revision-checked writes, recovery copies, edits applied again (at most three attempts per save, sixteen remembered texts per canvas), external document and diagram refreshes, conflict draft preservation, and explicit reload
- Method: test/node-services/copilotCanvas.test.ts, test/embed/copilotCanvas.test.ts (a browser) and test/core/comments/mergeEdit.test.ts (when an edit applies again).
- The walks of test/embed/copilotCanvasWalks.test.ts run the built plugin in Chromium: "the writer edits a block, then other programs save the document and its diagram: the file, its recovery copy and the page follow" marks S1, and "another editor saves the line the writer is editing: both versions are kept and Reload shows the one on disk" marks S2.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-006](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-006.md): A writer saves canvas edits without losing competing file saves
<!-- okf:links:end -->
