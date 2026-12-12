---
type: SwRS
id: SwRS-MDOKFSTUDIO-FMSCHEMA-073
uuid: 79fa8d77-0296-4b3b-be82-3d980dfb8f40
title: A resolving frontmatter link opens its target, others are refused with a
  warning
description: "When a writer activates a frontmatter link (click or Enter in read mode,
  Cmd or Ctrl and click in edit mode), the extension SHALL open a resolving target
  in the editor at the marker line when the annotation has a `basename_marker`, keeping
  the query and fragment and recording the jump in the Back and Next history, and
  otherwise open nothing and show the warning \"Markdown OKF-Schema Studio could not
  follow the link: {reason}\" with the problem message as the reason."
project: markdown-okf-schema-studio
scope: frontmatter-schema
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FMSCHEMA-014
depends_on:
- SwRS-MDOKFSTUDIO-FMSCHEMA-063
scenarios:
- id: S1
  title: Follow with a marker
- id: S2
  title: Follow without a marker line
- id: S3
  title: Edit mode
- id: S4
  title: Unusable link
- id: S5
  title: Link result without a message
- id: S6
  title: Only the clicked link is resolved
- id: S7
  title: Pending link
- id: S8
  title: Page or revision changed during the resolution
- id: S9
  title: The next analysis resolves the links again
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/fileLinks.ts
- src/core/frontmatter/okfFrontmatter.ts
- src/session/features/links.ts
tested_in_files:
- test/core/frontmatter/linkFiles.memory.test.ts
- test/integration/previewEditing.test.ts
- test/integration/realInput/pendingLink.ts
- test/page/runtimeFrontmatterFields.test.ts
- test/session/diagReq.links.requirements.test.ts
- test/session/frontmatterOnce.test.ts
- test/session/linkEnrichment.test.ts
- test/session/links.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-FMSCHEMA-074
- SwRS-MDOKFSTUDIO-FMSCHEMA-082
---
## A resolving frontmatter link opens its target, others are refused with a warning

### Normative behavior

When a writer activates a frontmatter link (click or Enter in read mode, Cmd or Ctrl and click in edit mode), the extension SHALL open a resolving target in the editor at the marker line when the annotation has a `basename_marker`, keeping the query and fragment and recording the jump in the Back and Next history, and otherwise open nothing and show the warning "Markdown OKF-Schema Studio could not follow the link: {reason}" with the problem message as the reason.

### Scenario S1 (nominal): Follow with a marker

- GIVEN a valid link whose annotation has a basename_marker found at line 10 of the target
- WHEN the writer presses Enter on it in read mode
- THEN the target opens in the editor at line 10 and the history gains an entry

### Scenario S2 (nominal): Follow without a marker line

| Input | Outcome |
| --- | --- |
| A valid link whose marker is carried by no line of the target | The target still opens, at the top |
| A filename-stem link | Re-resolved at click time, then opened |

### Scenario S3 (nominal): Edit mode

- GIVEN the preview is in edit mode and the link sits in an editable value cell
- WHEN the writer clicks the link without a modifier
- THEN the field editor opens and the link is not followed; Cmd or Ctrl and click follows it

### Scenario S4 (refusal): Unusable link

| Input | Outcome |
| --- | --- |
| A link whose target does not exist, activated through its navigation request | No editor is opened and the history is unchanged; VS Code shows the warning with the E10 message as the reason |
| A document-relative link outside the workspace with allowOutsideWorkspaceLinks false | No editor is opened |
| An invalid or unavailable link | Not followed |

### Scenario S5 (boundary): Link result without a message

- GIVEN a link result without a message
- WHEN the request is handled
- THEN the reason reads The frontmatter link is unavailable.

### Scenario S6 (nominal): Only the clicked link is resolved

- GIVEN a document with several links, some pending
- WHEN the writer activates one of them
- THEN the host resolves only that link (by its field path and index), never the others, and reuses the recorded result when the page and revision are unchanged

### Scenario S7 (nominal): Pending link

- GIVEN a link that is still pending on the first paint
- WHEN the writer clicks it or presses Enter on it in read mode, or presses Cmd or Ctrl and clicks it in edit mode
- THEN it is followed like a resolved link; in edit mode a plain click opens the field editor

### Scenario S8 (refusal): Page or revision changed during the resolution

- GIVEN the document, the revision or the preview changed while the clicked link was being resolved
- WHEN the resolution returns
- THEN the result is never followed, nothing opens and no warning is shown

### Scenario S9 (boundary): The next analysis resolves the links again

- GIVEN a link that was re-resolved at click time (a filename-stem link, or a table that is not resolved for this revision)
- WHEN the document is analysed next
- THEN every link is resolved again, the links of the earlier analysis are not reused

### Related requirements

- SwRS-MDOKFSTUDIO-FMSCHEMA-063: the link, its status and its tooltip.
- SwRS-MDOKFSTUDIO-FMSCHEMA-050: the resolution that decides whether the link is usable.

### Verification notes

- Method: test/session/frontmatterOnce.test.ts (a click on a filename-stem link resolves it, and the next analysis resolves every link again).
- Method: test/integration/previewEditing.test.ts (follow with a marker, edit mode, broken link, outside link, warning with its reason, no message), test/session/links.test.ts (the marker line is found with the identity of the text the link was analysed from, only the clicked link is resolved, a stale result is dropped), test/core/frontmatter/linkFiles.memory.test.ts (the resolution of one link), test/page/runtimeFrontmatterFields.test.ts (click, Enter and edit mode on a pending link), test/integration/realInput/pendingLink.ts (a real click on a pending link).
- Criteria: Filename-stem links are re-resolved at click time. When no line carries the marker, the target still opens, at the top. The refusal opens nothing: no editor is opened and the history is unchanged. The warning is shown once per activation.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FMSCHEMA-014](../../strs/frontmatter-schema/StRS-MDOKFSTUDIO-FMSCHEMA-014.md): Frontmatter link fields resolve, show their status and can be followed
- Depends on:
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-063](SwRS-MDOKFSTUDIO-FMSCHEMA-063.md): Each link value shows whether it resolves
- Supersedes:
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-074](SwRS-MDOKFSTUDIO-FMSCHEMA-074.md): An unusable frontmatter link is not followed
  - [SwRS-MDOKFSTUDIO-FMSCHEMA-082](SwRS-MDOKFSTUDIO-FMSCHEMA-082.md): A refused frontmatter link shows a warning with its reason
<!-- okf:links:end -->
