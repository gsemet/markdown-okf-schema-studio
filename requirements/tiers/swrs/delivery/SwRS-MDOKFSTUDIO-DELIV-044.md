---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-044
uuid: bf97b7a0-d779-4ee8-895a-5ebcdc037b2a
title: Canvas saves preserve competing document versions
description: When a canvas edit is saved, Markdown OKF Studio SHALL preserve the
  previous file, refuse a stale revision without overwriting a competing save,
  keep a downloadable draft, and refresh saved document and diagram changes.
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
  title: A stale revision refuses the overwrite, keeps a downloadable draft, and
    reloads cleanly on request
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/host-web/canvasClient.ts
- src/node-services/copilotCanvas/document.ts
- src/node-services/copilotCanvas/files.ts
tested_in_files:
- test/embed/copilotCanvas.test.ts
- test/node-services/copilotCanvas.test.ts
---

## Canvas saves preserve competing document versions

### Normative behavior

When a canvas edit is saved, Markdown OKF Studio SHALL preserve the previous file, refuse a stale revision without overwriting a competing save, keep a downloadable draft, and refresh saved document and diagram changes.

### Scenario S1 (nominal): A matching revision writes to disk, preserves a recovery copy, and refreshes external file and diagram changes

- GIVEN an open canvas panel holding the current revision of a workspace Markdown file
- WHEN the writer saves an edit from Studio, or an external tool saves the Markdown file or a referenced diagram file
- THEN the canvas write preserves the previous version in the recovery folder and updates the file and revision, while an external save refreshes the rendered preview without losing clean state

### Scenario S2 (boundary): A stale revision refuses the overwrite, keeps a downloadable draft, and reloads cleanly on request

- GIVEN an open canvas panel whose base revision no longer matches the file on disk after a competing save
- WHEN the canvas attempts to save an edit
- THEN the host refuses the write without touching the newer disk file, keeps the unsaved draft downloadable from the canvas header, and loads the latest disk revision into a clean preview when the writer clicks Reload

### Verification notes

- Method: test
- Criteria: unit and browser tests verify revision-checked writes, recovery copies, external document and diagram refreshes, conflict draft preservation, and explicit reload

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-006](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-006.md): A writer saves canvas edits without losing competing file saves
<!-- okf:links:end -->
