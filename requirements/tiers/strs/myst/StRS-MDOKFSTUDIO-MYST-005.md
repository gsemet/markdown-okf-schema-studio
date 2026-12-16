---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-005
uuid: e2b9b8ec-f062-4284-84fb-ad697268d82f
title: A writer sees, links and renames labels safely
description: When a document defines a label or links to a heading, figure,
  table, equation or label with a reference role, the Studio SHALL show an
  anchor icon next to the label target and a link whose target is visible, and
  apply a rename from the anchor as one undoable edit that tells the writer how
  many references still use the old name, or explain why it refuses.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: Reference a label
- id: S2
  title: Rename a label
user_need: As a writer, I want to see where each cross-reference points, reuse
  each label and rename it safely, so that cross-references are easy and
  references do not silently break.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-007
- SwRS-MDOKFSTUDIO-MYST-010
- SwRS-MDOKFSTUDIO-MYST-011
- SwRS-MDOKFSTUDIO-MYST-012
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer sees, links and renames labels safely

### Normative behavior

When a document defines a label or links to a heading, figure, table, equation or label with a reference role, the Studio SHALL show an anchor icon next to the label target and a link whose target is visible, and apply a rename from the anchor as one undoable edit that tells the writer how many references still use the old name, or explain why it refuses.

### Preserved stakeholder intent

Writers want to see where each cross-reference points so that they can spot broken links early, to see and reuse each label, and to rename labels without references silently breaking.

### Rationale and constraints

- The anchor is shown only for labels that exist in the document.
- Targets that cannot be resolved without a project build are shown as written rather than hidden.
- A refused rename tells the writer why and leaves the document unchanged.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant H as Extension host
    W->>P: writes a label and a reference role to it
    P-->>W: a faint anchor icon at the label target
    P-->>W: an in-page link that shows the target text or the given text
    W->>P: in edit mode, clicks the anchor icon and types a new name
    P->>H: asks to rename the label
    alt the label is still on its line and no edit is open
        H->>H: changes only the label text, as one undo step
        H-->>P: renamed, with the count of references that still use the old name
        P-->>W: the new name and the count
    else a stale, malformed or blocked rename
        H-->>P: refused, with its reason
        P-->>W: the reason, and the document is unchanged
    end
```

### Main paths

#### Path S1: Reference a label

1. A document holds a `(name)=` label
   - SwRS-MDOKFSTUDIO-MYST-010: the page shows a faint anchor icon on the next paragraph or heading, without moving the text
   - Option SwRS-MDOKFSTUDIO-MYST-010 (boundary): a label before another block or at the end
2. The label shows an anchor icon
   - SwRS-MDOKFSTUDIO-MYST-007: a `{ref}` to the label renders an in-page link showing the target text or the given text
   - Option SwRS-MDOKFSTUDIO-MYST-007 (boundary): explicit text and paragraph labels
3. The reference is an in-page link

#### Path S2: Rename a label

1. The label shows an anchor icon
   - SwRS-MDOKFSTUDIO-MYST-011: in edit mode a click on the icon opens a Rename label popover with the name selected
   - Option SwRS-MDOKFSTUDIO-MYST-011 (refusal): an invalid name is not sent
   - Option SwRS-MDOKFSTUDIO-EDIT-009 (nominal): an open block editor makes the label rename refused with its reason
2. The Rename label popover is open
   - SwRS-MDOKFSTUDIO-MYST-012: the page posts the rename with a source line, two valid names and the current render, and the host answers with the same edit id
   - Option SwRS-MDOKFSTUDIO-MYST-012 (refusal): a malformed or stale message
3. The host holds a valid rename
   - SwRS-MDOKFSTUDIO-MYST-012: the host changes only the `(old)=` text of the stated line, as one undo step
   - Option SwRS-MDOKFSTUDIO-MYST-012 (refusal): a line that is no longer `(old)=` changes nothing
4. The label has its new name in the source

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-007](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-007.md): Reference roles link to in-page targets
  - [SwRS-MDOKFSTUDIO-MYST-010](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-010.md): Labels show an anchor icon on the next block
  - [SwRS-MDOKFSTUDIO-MYST-011](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-011.md): The anchor icon opens a rename field that sends valid names
  - [SwRS-MDOKFSTUDIO-MYST-012](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-012.md): The host renames only the label text in one undo step
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks other edits, opens and refreshes
<!-- okf:links:end -->
