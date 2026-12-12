---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-218
uuid: e101b625-604c-47c4-900c-a07f118a82f5
title: A preview watches the folders of what its render reads, never a whole
  tree
description: While a preview shows a document, the extension SHALL watch the
  folders of the files its render reads (the shown document, the files of its
  last good render, the linked targets of its frontmatter and the PlantUML
  includes it served) with one non-recursive watch per folder, shared by the
  previews of that folder, never a watch of the whole resource root, and SHALL
  drop an event of any other file before any file system call.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-005
scenarios:
- id: S1
  title: Folders of what the render reads
- id: S2
  title: The folders follow the render
- id: S3
  title: Host that cannot watch files
- id: S4
  title: A file nothing depends on
- id: S5
  title: Previews of one folder share its watch
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/dependencyWatch.ts
tested_in_files:
- test/session/dependencyWatch.test.ts
default_owner_email: gaetan@xeberon.net
---

## A preview watches the folders of what its render reads, never a whole tree

### Normative behavior

While a preview shows a document, the extension SHALL watch the folders of the files its render reads (the shown document, the files of its last good render, the linked targets of its frontmatter and the PlantUML includes it served) with one non-recursive watch per folder, shared by the previews of that folder, never a watch of the whole resource root, and SHALL drop an event of any other file before any file system call.

### Scenario S1 (nominal): Folders of what the render reads

- GIVEN a preview of notes/source.md whose last good render includes parts/inc.md, and which links nothing else
- WHEN the preview is shown
- THEN the host holds one watcher of the folder notes and one of the folder parts, each with the pattern `*` (the direct children of the folder), and no watcher of the resource root or of any subfolder

### Scenario S2 (boundary): The folders follow the render

| Input | Outcome |
| --- | --- |
| A render that no longer includes parts/inc.md is shown | the folder parts is not watched any more |
| A linked target of the frontmatter, or a PlantUML include, in another folder | that folder is watched while the target or the include is linked or remembered |
| The preview follows another document | the folders of the new document and of its render replace the old ones |

### Scenario S3 (refusal): Host that cannot watch files

- GIVEN a host whose capability `watch` is false, such as the web host
- WHEN a preview is shown
- THEN no watcher is opened and the page is updated by the host's own refresh paths only

### Scenario S4 (refusal): A file nothing depends on

| Input | Outcome |
| --- | --- |
| A file of a watched folder that is not the shown document, a file of the last render, a linked target or a PlantUML include is changed, created or deleted | no render starts, no link enrichment is scheduled, the shared renders are kept and no real path is resolved |
| A file in a subfolder of the root, or in a folder no dependency is in | no event reaches the preview |

### Scenario S5 (boundary): Previews of one folder share its watch

- GIVEN two previews that depend on files of the same folder
- WHEN both are shown, and then one is closed
- THEN the host holds one watcher of that folder, which stays until the last preview that uses it is closed

### Known issues

- Known issue: a file that appears or disappears without any event on a watched file or folder (a linked target created by another tool while the host reports nothing, a missing include created later) is noticed at the next edit of the link values, the next save, the next explicit refresh or the next change of the filename-stem index.
- Known issue: a plain local image, a missing `{include}` and a missing image are not dependencies of the render: their change or creation does not render the document again, as before this requirement.

### Related requirements

- SwRS-MDOKFSTUDIO-LIFE-044: what a file event of a watched folder does.
- SwRS-MDOKFSTUDIO-LIFE-143: the watches are released with the preview.

### Verification notes

- Method: test/session/dependencyWatch.test.ts (the folders and the pattern of each watcher, the folders that follow the render, a host without file watching, an event of a file nothing depends on costs no refresh and no real path), test/session/eventFanOut.test.ts and test/host/lifeReq.requirements.test.ts (the watcher of a folder shared by previews and released with the last).
- Criteria: no watcher is opened with a pattern that holds `**`; a preview of N files in F folders holds F watchers (shared with other previews of those folders); an unrelated event leaves the counts of `refreshReferencedPath`, `canonicalPath` and `sharedRenders.invalidate` at zero.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-005](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-005.md): The preview updates in place as the text and its dependencies change
<!-- okf:links:end -->
