---
type: StRS
id: StRS-MDOKFSTUDIO-FM-007
uuid: 91735d1e-d0c9-4d6e-9c80-607ac7b80020
title: A writer keeps the source intact when editing a metadata field
description: "When a writer edits a metadata field, Markdown OKF Studio SHALL change
  only the lines of that field, refuse with a reason any edit that would not parse,
  would alter other keys or does not match the schema, and save typed text instead
  of dropping it when the writer navigates away."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Save a value without side effects
user_need: "A writer needs a metadata edit to leave comments, quoting, line endings
  and the rest of the document unchanged, and to keep what was typed when following
  a link or going back, so that no text is lost, and a reviewer needs the diff to
  contain only the edited field so that a review stays short."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-032
- SwRS-MDOKFSTUDIO-FM-027
- SwRS-MDOKFSTUDIO-FM-029
- SwRS-MDOKFSTUDIO-FM-031
- SwRS-MDOKFSTUDIO-FM-033
- SwRS-MDOKFSTUDIO-FM-034
- SwRS-MDOKFSTUDIO-FM-036
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
- SwRS-MDOKFSTUDIO-EDIT-020
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/frontmatter.test.ts
accepted_in_files:
- test/integration/realInput/qa210Replays.ts
---

## A writer keeps the source intact when editing a metadata field

### Normative behavior

When a writer edits a metadata field, Markdown OKF Studio SHALL change only the lines of that field, refuse with a reason any edit that would not parse, would alter other keys or does not match the schema, and save typed text instead of dropping it when the writer navigates away.

### Preserved stakeholder intent

A writer needs a metadata edit to leave comments, quoting, line endings and the rest of the document unchanged, and to keep what was typed when following a link or going back, so that no text is lost, and a reviewer needs the diff to contain only the edited field so that a review stays short.

### Rationale and constraints

- Quoting style, folded or literal headers, comments, fences, the body and line endings are preserved; anchored or aliased values fall back to a whole-block rewrite.
- Every edit is re-parsed and refused when it would lose, duplicate or corrupt a key; a refusal explains itself and never leaves the document half-edited.
- An edit that targets a stale preview, one whose document has changed since it was rendered, is refused with a reason.
- Trust does not refuse a metadata edit: it works in Restricted Mode and for a file outside every workspace folder as in a trusted workspace. A file that VS Code holds read-only is refused with the reason "This file is read-only in VS Code.", as is every other write.
- The schema check covers type, enum, null and conditional rules; link problems do not block a save.
- When a writer navigates away or the preview needs to flush an open field editor, the typed text is saved as is, without the type and schema check, instead of being dropped, and a warning shows if it is refused.
- A plain save refused by the host is saved again as a flush when a navigation waits for it; a save that gets no result still lets the navigation go after a bounded wait.
- While a field editor is open, the page does not replace the properties table under it.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Open: the writer opens a field editor
    Open --> Saving: the writer saves the value
    Saving --> Saved: only the lines of the field change
    Saving --> Refused: the reason is shown and the typed text is kept
    Refused --> Open: the writer corrects the value
    Open --> Flushed: the writer navigates away and the text is written as typed
    Saved --> [*]
    Flushed --> [*]
```

### Main paths

#### Path S1: Save a value without side effects

1. A field editor is open
   - SwRS-MDOKFSTUDIO-FM-033: the save changes only the lines of its field and keeps comments, quoting, spacing and line endings
   - Option SwRS-MDOKFSTUDIO-FM-033 (refusal): an edit that loses or corrupts a key is refused
   - Option SwRS-MDOKFSTUDIO-FM-027 (refusal): a value that breaks the YAML, the field type or the schema is refused and nothing changes
   - Option SwRS-MDOKFSTUDIO-FM-036 (refusal): a malformed save message is ignored without a reply
   - Option SwRS-MDOKFSTUDIO-FM-034 (nominal): a navigation saves the typed text as a flush
2. The value is saved on the lines of its field and the diff holds only the edited field

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-032](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-032.md): Page updates wait while an inline editor is open
  - [SwRS-MDOKFSTUDIO-FM-027](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-027.md): A writer sees an invalid value refused and nothing changed
  - [SwRS-MDOKFSTUDIO-FM-029](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-029.md): A writer renames a key by clicking its name
  - [SwRS-MDOKFSTUDIO-FM-031](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-031.md): A writer removes the lines of a non-required field
  - [SwRS-MDOKFSTUDIO-FM-033](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-033.md): A writer sees a save change only the lines of its field
  - [SwRS-MDOKFSTUDIO-FM-034](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-034.md): A writer sees an open editor saved when a navigation occurs
  - [SwRS-MDOKFSTUDIO-FM-036](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-036.md): The host ignores a malformed frontmatter save message
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
  - [SwRS-MDOKFSTUDIO-EDIT-020](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-020.md): The up and down arrows of an insert point move its block
<!-- okf:links:end -->
