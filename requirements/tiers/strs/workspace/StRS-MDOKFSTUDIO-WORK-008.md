---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-008
uuid: 8599af74-1877-46d5-beec-bc01afb095c8
title: "A reader closes a preview or a folder and nothing lingers"
description: "When a reader closes a preview or a document, removes a workspace folder
  or deactivates the extension, Markdown OKF Studio SHALL stop the work of the previews
  concerned and leave no watcher, Problems entry or late result behind."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Close a preview
- id: S2
  title: Remove the folder of a preview
user_need: "A reader needs closing a preview, a document or a folder to leave no work
  or warning behind, so that a preview kept open after its folder is removed still
  shows its file with restricted reads."
derived_by:
- SwRS-MDOKFSTUDIO-WORK-023
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/workspace.test.ts
accepted_in_files:
- test/integration/acceptance/lifecycle-sync.acceptance.ts
---

## A reader closes a preview or a folder and nothing lingers

### Normative behavior

When a reader closes a preview or a document, removes a workspace folder or deactivates the
extension, Markdown OKF Studio SHALL stop the work of the previews concerned and leave no watcher,
Problems entry or late result behind.

### Preserved stakeholder intent

A reader needs closing a preview, a document or a folder to leave no work or warning behind, so that
a preview kept open after its folder is removed still shows its file with restricted reads.

### Rationale and constraints

- Closing a preview panel or a document stops the preview's render queue, pending render stages, file watchers, subscriptions and Problems entries, so that no late result reaches the panel.
- What another live preview still uses is kept: its watcher and the Problems entries of a file it shows.
- Removing a workspace folder keeps the panel open and shows the file with restricted reads, and the reading state is kept; adding a folder that holds the file back gives the preview its full reads again.
- Deactivating the extension disposes the previews' work and leaves the panels to VS Code, which restores them later.
- No file is ever changed by closing.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> Closed: preview closed, render stopped, watchers and Problems entries removed
    Closed --> [*]
    Open --> FolderRemoved: workspace folder removed, reads restricted
    FolderRemoved --> Open: folder added back
```

### Main paths

#### Path S1: Close a preview

1. A preview is open, rendering or idle
   - SwRS-MDOKFSTUDIO-WORK-023: the reader closes the panel or the document, and the preview stops its render queue, watchers and Problems entries
   - Option SwRS-MDOKFSTUDIO-WORK-023 (boundary): another live preview of the same root or file keeps its watcher and its Problems entries
2. The preview has left nothing behind

#### Path S2: Remove the folder of a preview

1. A preview shows a file of a workspace folder
   - SwRS-MDOKFSTUDIO-WORK-023: the reader removes the folder, the preview's work is disposed and the same panel shows the file again with restricted reads
   - Option SwRS-MDOKFSTUDIO-WORK-023 (boundary): a removed folder with no document to show disposes the preview and its panel
2. The preview shows its file with restricted reads
   - SwRS-MDOKFSTUDIO-WORK-023: a folder that holds the file is added back and the preview gets full reads again on the same panel
3. The preview has full reads again

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-023](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-023.md): Closing a preview or folder leaves nothing behind
<!-- okf:links:end -->
