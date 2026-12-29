---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-057
uuid: d59d118d-0893-4343-8ad2-60079a6938f6
title: A local link target must be a regular file inside the workspace
description: When a relative Markdown link is followed, Markdown OKF Studio
  SHALL open its target only when it is a regular file inside a workspace root,
  and block every other link with the reason of the first check that failed.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-016
depends_on: []
scenarios:
- id: S1
  title: A file below a root opens
- id: S2
  title: A path outside every root
- id: S3
  title: A symbolic link out of the workspace
- id: S4
  title: A target that is missing or not a regular file
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/previewNavigator.ts
tested_in_files:
- test/session/previewNavigator.test.ts
- test/session/toolbarReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## A local link target must be a regular file inside the workspace

### Normative behavior

When a relative Markdown link is followed, Markdown OKF Studio SHALL open its target only when it is
a regular file inside a workspace root, and block every other link with the reason of the first
check that failed.

### Scenario S1 (nominal): A file below a root opens

| Input | Outcome |
| --- | --- |
| ../docs/target.md?view=1#heading from chapters/active.md, with docs/target.md below the root | opens the real path of the file with the suffix ?view=1#heading |
| a link that resolves below the second folder of a workspace of two folders | opens, because each root is tried before the link is blocked |
| a link to a symlink inside the workspace that points to a file inside the workspace | opens the real path of the file |
| a link ..drafts/note.md to a file below a folder at the top of the workspace whose name starts with two dots | opens the real path of the file: only a parent step or another drive leaves a root |

### Scenario S2 (refusal): A path outside every root

- GIVEN a link ../secret.md from a file at the root of the workspace
- WHEN it is resolved
- THEN it is blocked with The navigation target is outside the workspace.

### Scenario S3 (refusal): A symbolic link out of the workspace

- GIVEN a link to a symlink inside the workspace that points to a file outside it
- WHEN the link is resolved
- THEN it is blocked with The navigation target escapes the workspace.

### Scenario S4 (refusal): A target that is missing or not a regular file

| Input | Outcome |
| --- | --- |
| a link to missing.md | blocked with The navigation target is unavailable. |
| a link to a folder | blocked with The navigation target is not a regular file. |

### Verification notes

- Method: test/session/previewNavigator.test.ts (nominal row 1: classifies anchors, external links, and workspace-local files; refusal outside every root: blocks unsafe anchors, schemes, and paths, ../secret.md blocked; a relative link that resolves below the second folder of the workspace opens, and is blocked when that folder is not a root; the wikilink test searches every root; the folder ..drafts: a link and a wikilink to a note below a folder whose name starts with two dots open, and leaving the workspace does not)
- Method: test/session/toolbarReq.requirements.test.ts (nominal symlink inside, refusal symbolic link out: a symbolic link out of the workspace is blocked; refusal missing or not a regular file: a target that is missing or not a regular file is blocked)
- Method: the integration test test/integration/previewEditing.test.ts (bundle_target symlink) covers the frontmatter path, which answers outside the workspace
- Criteria: The check compares the lexical path with each root, then the real path of the target with the real path of the root; the kind of the target must be file.
- Both the path and the real path of the target must be below a workspace root.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-053: the reason of a blocked link is shown as a warning
- SwRS-MDOKFSTUDIO-FM-013: the roots a frontmatter link resolves from, and the symlink case of the frontmatter path
- SwRS-MDOKFSTUDIO-TRUST-004: the roots a preview with restricted reads allows

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-016](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-016.md): A reader follows links to the right target or learns why not
<!-- okf:links:end -->
