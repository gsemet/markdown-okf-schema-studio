---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-143
uuid: 9cb13f5d-12dc-4a59-ab5c-02389bffdb4a
title: Closing a preview or folder leaves nothing behind
description: When a preview panel is closed, a document is closed, a workspace
  folder is removed or the extension is deactivated, the extension SHALL cancel
  the render queue and dispose the pending render stages, file watchers,
  subscriptions and Problems entries of the preview concerned, so that no late
  result reaches the panel, keeping every shared resource that another live
  preview still uses. A preview whose workspace folder is removed keeps its
  panel and shows its file with restricted reads.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-022
depends_on: []
scenarios:
- id: S1
  title: Closed while rendering
- id: S2
  title: Closed idle
- id: S3
  title: Watchers removed
- id: S4
  title: Problems entries cleared
- id: S5
  title: Folder removed
- id: S6
  title: Deactivation
- id: S7
  title: What stays after a close
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-vscode/activation.ts
- src/session/features/diagnostics.ts
- src/session/hostEvents.ts
- src/session/previewManager.ts
- src/session/sharedWatchers.ts
tested_in_files:
- test/host/lifeReq.requirements.test.ts
- test/host/previewTiming.test.ts
- test/integration/lifecycle.test.ts
- test/integration/workspaceDisposal.test.ts
- test/session/dependencyWatch.test.ts
- test/session/eventFanOut.test.ts
default_owner_email: gaetan@xeberon.net
---

## Closing a preview or folder leaves nothing behind

### Normative behavior

When a preview panel is closed, a document is closed, a workspace folder is removed or the extension is deactivated, the extension SHALL cancel the render queue and dispose the pending render stages, file watchers, subscriptions and Problems entries of the preview concerned, so that no late result reaches the panel, keeping every shared resource that another live preview still uses. A preview whose workspace folder is removed keeps its panel and shows its file with restricted reads.

### Scenario S1 (nominal): Closed while rendering

- GIVEN a preview debouncing, building or awaiting a patch acknowledgement
- WHEN the panel is closed
- THEN the preview stays silent: no message, no status and no stage is kept

### Scenario S2 (nominal): Closed idle

- GIVEN an idle preview
- WHEN the panel is closed
- THEN the session is removed from the live set and getActivePreviewForTests returns undefined

### Scenario S3 (nominal): Watchers removed

- GIVEN a preview that watches the folders of the files its render depends on (see SwRS-MDOKFSTUDIO-LIFE-218)
- WHEN the panel is closed
- THEN the preview's hold on each folder watcher and its change, create and delete subscriptions are released, and a folder watcher itself is disposed with the last preview that watches that folder (previews of one folder share one watcher)

### Scenario S4 (nominal): Problems entries cleared

- GIVEN Problems entries for a.md published by its only preview
- WHEN the preview is closed, switches document or a.md is closed
- THEN the entries of a.md are deleted

### Scenario S5 (nominal): Folder removed

- GIVEN a preview with full reads of a file in a workspace folder (in the Agents window, the folder of the active agent session, which a session switch removes)
- WHEN the folder is removed from the workspace
- THEN the preview's session, with its render queue, watchers and Problems entries, is disposed; the same panel stays open and shows the file in a new session with restricted reads (resource root = the directory of the file, no session roots) that keeps the reading state; the folder's files still exist
- AND when a folder that holds the file is added later, the preview gets full reads again on the same panel (see SwRS-MDOKFSTUDIO-TRUST-001)

### Scenario S6 (nominal): Deactivation

- GIVEN two open previews
- WHEN the extension host stops the extension
- THEN the preview sessions, watchers and the Problems collection are disposed, the panels stay and the serializer restores them at the next start

### Scenario S7 (boundary): What stays after a close

| Case | Outcome |
| --- | --- |
| A second preview of the same or another root, and the first is closed | The second keeps its watchers |
| A second live preview of a.md, and the first is closed or the document is closed | The Problems entries of a.md stay |
| A preview of a file that is in no workspace folder, and a folder is removed | The preview stays open, unchanged |
| A preview of a file in a removed folder that another workspace folder still holds | The preview moves to a session of that folder, on the same panel |
| A preview of a removed folder that has no document to show | The preview and its panel are disposed |
| A preview of a removed folder with an open block, cell or field editor | The page is asked to save and close its editor first (previewFlushEdit), then the session is replaced: the typed text is kept |
| A session that was already disposed, and it is disposed again without its panel | Nothing happens: the disposal is idempotent |

### Verification notes

- Method: test/host/previewTiming.test.ts "a preview disposed while its render is debouncing, building or awaiting a patch acknowledgement stays silent" (closed while rendering).
- Method: test/integration/lifecycle.test.ts (closed idle: the active preview is undefined after disposal).
- Method: test/host/lifeReq.requirements.test.ts "previews of one root share one file watcher, which closing the last preview removes with its subscriptions" (watchers removed, second preview keeps the shared watcher), test/session/eventFanOut.test.ts (one folder watcher for several previews of a folder, released with the last; linked-target watches shared and released with the last preview), "closing a preview clears the Problems entries that no preview shows" (Problems entries cleared and kept), "deactivating the extension disposes the sessions and leaves the panels to VS Code" (deactivation, disposed twice).
- Method: test/host/lifeReq.requirements.test.ts "removing the folder of a preview keeps its panel, with restricted reads, until the folder is added back" (folder removed: same panel, old session and its folder watcher disposed, session with restricted reads rooted at the file's directory with the reading state, full reads again when the folder is added back), and test/integration/workspaceDisposal.test.ts in a real VS Code (multi-root only, it asserts at least two folders: the tab stays, the active preview gets restricted reads on the same panel). "removing the folder of a preview flushes its open page editor before the preview is replaced" asserts the previewFlushEdit request is posted once, while the old session is alive. The standalone file row, the row of a file another folder still holds and the row of a preview with no document are deduced from the code (demoteSessionsOf in src/session/previewManager.ts), not tested.
- Criteria: no post follows disposal and the live set no longer holds the session; the shared folder watcher is disposed once, when the last preview of its folder releases it; sink.delete is called only when no live session has the document; after a folder removal the panel is not disposed, the active preview has restricted reads on that panel and the source directory exists; disposeAll(false) leaves the panels undisposed.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-022](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-022.md): Closing a preview or a folder leaves nothing behind
<!-- okf:links:end -->
