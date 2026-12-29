---
type: StRS
id: StRS-MDOKFSTUDIO-DELIV-006
uuid: e02a30a0-e65e-4d3e-b967-7ec40e9fb29f
title: A writer saves canvas edits without losing competing file saves
description: When a writer edits a document in the Copilot canvas, Markdown OKF
  Studio SHALL save against the current file revision, refresh saved workspace
  changes, and keep a downloadable draft when a competing save wins.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Save an edit and refresh external workspace changes
- id: S2
  title: Keep both versions after a competing external save
user_need: A writer needs canvas edits to save safely back to the workspace file
  alongside external editors and agents, so that neither the writer's draft nor
  a competing save is silently lost.
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-044
tested_in_files:
- test/embed/copilotCanvasWalks.test.ts
accepted_in_files:
- test/embed/copilotCanvasWalks.test.ts
---

## A writer saves canvas edits without losing competing file saves

### Normative behavior

When a writer edits a document in the Copilot canvas, Markdown OKF Studio SHALL save against the current file revision, refresh saved workspace changes, and keep a downloadable draft when a competing save wins.

### Preserved stakeholder intent

A writer needs canvas edits to save safely back to the workspace file alongside external editors and agents, so that neither the writer's draft nor a competing save is silently lost.

### Rationale and constraints

- Both the writer in the canvas and external tools or agents can modify the same workspace file; every canvas save checks the expected revision before writing.
- Previous versions are kept in a bounded local recovery directory before overwriting so an accidental edit can be recovered.
- When a competing external save changed other lines than the writer's edit, the canvas reads the file again, applies the edit to it and saves, so both changes are kept. Two replies to the same thread are both kept.
- When the edit cannot be applied without doubt, the competing save wins: the canvas refuses to overwrite disk, keeps the unsaved draft available for download, and lets the writer explicitly reload the disk revision.
- When the file or a referenced diagram changes on disk while the canvas has no conflicting draft, the preview refreshes cleanly without manual intervention.

### Use case diagram

```mermaid
sequenceDiagram
    participant W as Writer
    participant S as Studio frame
    participant H as Canvas host
    participant F as Workspace file
    W->>S: Edit block or toggle task
    S->>H: Save with base revision
    alt Disk matches base revision
        H->>F: Keep recovery copy and write file
        H-->>S: Confirm new revision
    else External save changed other lines of the file
        H->>F: Apply the edit again to the new file, keep recovery copy and write
        H-->>S: Confirm new revision
    else The edit cannot be applied without doubt
        H-->>S: Refuse stale revision (conflict)
        S-->>W: Keep downloadable draft and offer Reload
    end
    F-->>H: External Markdown or diagram save
    H->>S: Refresh preview when no conflict exists
```

### Main paths

#### Path S1: Save an edit and refresh external workspace changes

1. The writer edits the document in the Copilot canvas
   - SwRS-MDOKFSTUDIO-DELIV-044: the host verifies the base revision, keeps a recovery copy of the previous file, and writes the updated Markdown
2. Another tool or agent updates the Markdown file or a referenced diagram on disk
   - SwRS-MDOKFSTUDIO-DELIV-044: the canvas detects the saved workspace change and refreshes the rendered preview

#### Path S2: Keep both versions after a competing external save

1. An external save modifies the file on disk while the canvas holds an older revision, where the writer's edit cannot be applied without doubt
   - SwRS-MDOKFSTUDIO-DELIV-044: the canvas refuses the stale write, leaves the external save intact on disk, and keeps the writer's draft available for download
2. The writer chooses to reload from disk
   - SwRS-MDOKFSTUDIO-DELIV-044: an explicit reload loads the latest disk revision into a fresh Studio view

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-044](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-044.md): Canvas saves preserve competing document versions
<!-- okf:links:end -->
