---
type: StRS
id: StRS-MDOKFSTUDIO-FM-004
uuid: 3ca5f672-1dfb-4a58-adbe-a8d8547a8158
title: A writer sees link fields resolve, show their status and be followed
description: "When a schema annotates a field with x-okf-link, Markdown OKF Studio
  SHALL treat that field's values as links to files, resolve them from the matching
  root, show on each value whether it resolves and why not, show the linked file's
  evidence, and open a resolving link in the editor and refuse an unusable link with
  a reason."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Follow a link field
- id: S2
  title: Link problems in the badge
user_need: "A writer needs to see at a glance which references are broken and why,
  and to jump from a metadata reference to the file and line it names, so that references
  stay checked and navigable, and a reviewer needs key facts about a linked file so
  that a review does not require opening it."
derived_by:
- SwRS-MDOKFSTUDIO-FM-010
- SwRS-MDOKFSTUDIO-FM-012
- SwRS-MDOKFSTUDIO-FM-013
- SwRS-MDOKFSTUDIO-FM-014
- SwRS-MDOKFSTUDIO-FM-015
- SwRS-MDOKFSTUDIO-FM-016
- SwRS-MDOKFSTUDIO-FM-017
- SwRS-MDOKFSTUDIO-FM-035
- SwRS-MDOKFSTUDIO-PREVIEW-053
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/frontmatter.test.ts
accepted_in_files:
- test/integration/previewEditing.test.ts
- test/integration/realInput/frontmatterFields.ts
---

## A writer sees link fields resolve, show their status and be followed

### Normative behavior

When a schema annotates a field with x-okf-link, Markdown OKF Studio SHALL treat that field's values as links to files, resolve them from the matching root, show on each value whether it resolves and why not, show the linked file's evidence, and open a resolving link in the editor and refuse an unusable link with a reason.

### Preserved stakeholder intent

A writer needs to see at a glance which references are broken and why, and to jump from a metadata reference to the file and line it names, so that references stay checked and navigable, and a reviewer needs key facts about a linked file so that a review does not require opening it.

### Rationale and constraints

- A field is a link field when its schema annotates it with x-okf-link; its values are plain or wikilink targets, and a #fragment or ?query is kept for navigation.
- A target is resolved document-relative, bundle-relative, project-relative or by filename stem (exactly one match required); the bundle root and project root settings and the outside-workspace links setting choose the roots.
- Absolute paths and a target that leaves its root, also through a symlink, are refused; a missing file is reported as not resolving to a file.
- A resolving link shows as a link; otherwise the text shows with an error or warning mark and a plain label that says why, counted in the badge; link problems never block saving other fields.
- Link inspection is deferred: the first paint shows the values as pending and about 150 ms later the table is replaced in place.
- A tooltip shows the target path and the fields found in the target frontmatter.
- Click or Enter in read mode, Cmd/Ctrl+click in edit mode, follows a resolving link; an unusable link is not followed and VS Code shows the reason.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Preview
    participant Host
    participant Files as File system and stem index
    participant Editor as VS Code editor
    Page->>Writer: first paint with the link values pending
    Page->>Host: resolve the links about 150 ms after the render
    Host->>Files: resolve each target from its root
    Files-->>Host: found, missing, ambiguous or outside the root
    Host->>Page: the table with the status of each link
    Writer->>Page: hover or focus a link and read its tooltip
    Writer->>Page: click, or press Enter on, a link
    Page->>Host: follow the link
    alt the link resolves
        Host->>Editor: open the target
    else the link is unusable
        Host-->>Writer: a warning with the reason
    end
```

### Main paths

#### Path S1: Follow a link field

1. A schema annotates a property with `x-okf-link`
   - SwRS-MDOKFSTUDIO-FM-012: the page finds the annotation and resolves the target apart from its query and fragment
   - Option SwRS-MDOKFSTUDIO-FM-012 (refusal): an invalid annotation or link value marks the field with an E10 error
2. The link target is checked against the files
   - SwRS-MDOKFSTUDIO-FM-013: a document-relative, bundle-relative or project-relative target must be an existing file inside its root
   - Option SwRS-MDOKFSTUDIO-FM-014 (nominal): a filename-stem is accepted when exactly one file matches
   - Option SwRS-MDOKFSTUDIO-FM-013 (refusal): a configured root that cannot be used
3. The link is shown pending, then resolved
   - SwRS-MDOKFSTUDIO-FM-015: about 150 ms later the table is replaced so that a resolving link is a keyboard-focusable link with a tooltip
   - Option SwRS-MDOKFSTUDIO-FM-015 (refusal): a link that does not resolve shows an error or warning mark and a plain label
4. The link is a focusable link
   - SwRS-MDOKFSTUDIO-FM-017: a click or Enter opens the target in the editor at the marker line
   - Option SwRS-MDOKFSTUDIO-FM-016 (nominal): the tooltip lists the fields of the target found in its frontmatter
   - Option SwRS-MDOKFSTUDIO-FM-017 (refusal): an unusable link opens nothing and shows a warning
5. The target is open in the editor

#### Path S2: Link problems in the badge

1. The link target is checked against the files
   - SwRS-MDOKFSTUDIO-FM-010: the badge in the table title counts the link problems
   - Option SwRS-MDOKFSTUDIO-FM-010 (refusal): a table with info rows only
2. The badge counts the problems of the link fields

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-FM-010](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-010.md): A reader sees a badge counting issues that jumps to the first one
  - [SwRS-MDOKFSTUDIO-FM-012](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-012.md): A writer sees link fields declared by x-okf-link annotations
  - [SwRS-MDOKFSTUDIO-FM-013](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-013.md): A writer sees links resolve from their root and stay inside it
  - [SwRS-MDOKFSTUDIO-FM-014](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-014.md): A writer sees a filename stem resolve when one file matches
  - [SwRS-MDOKFSTUDIO-FM-015](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-015.md): A reader sees whether each link value resolves
  - [SwRS-MDOKFSTUDIO-FM-016](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-016.md): A reader sees fields and an excerpt of the linked file
  - [SwRS-MDOKFSTUDIO-FM-017](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-017.md): A writer follows a resolving link and is warned about the others
  - [SwRS-MDOKFSTUDIO-FM-035](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-035.md): A writer sees the missing required fields named under the table
  - [SwRS-MDOKFSTUDIO-PREVIEW-053](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-053.md): A click or Enter on a link is routed to the host and opened or refused
<!-- okf:links:end -->
