---
type: StRS
id: StRS-MDOKFSTUDIO-FM-007
uuid: 91735d1e-d0c9-4d6e-9c80-607ac7b80020
title: Metadata edits keep the source intact, follow the schema and never lose
  text
description: When a writer edits a metadata field, the Studio SHALL change only
  the lines of that field, refuse with a reason any edit whose result would not
  parse, would alter other keys, does not match the schema, targets a stale
  preview or targets a file that VS Code holds read-only, and save typed text
  instead of dropping it when the writer navigates away.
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
user_need: As a writer or reviewer, I expect a metadata edit to leave comments,
  quoting, line endings and the rest of the document unchanged, with the diff
  containing only the edited field; I am protected from saving metadata that the
  schema rejects or that no longer matches the document, and I do not lose what
  I typed when I follow a link or go back.
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-032
- SwRS-MDOKFSTUDIO-FM-027
- SwRS-MDOKFSTUDIO-FM-029
- SwRS-MDOKFSTUDIO-FM-031
- SwRS-MDOKFSTUDIO-FM-033
- SwRS-MDOKFSTUDIO-FM-034
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
- SwRS-MDOKFSTUDIO-EDIT-020
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Metadata edits keep the source intact, follow the schema and never lose text

### Normative behavior

When a writer edits a metadata field, the Studio SHALL change only the lines of that field, refuse with a reason any edit whose result would not parse, would alter other keys, does not match the schema, targets a stale preview or targets a file that VS Code holds read-only, and save typed text instead of dropping it when the writer navigates away.

### Preserved stakeholder intent

As a writer or reviewer, I expect a metadata edit to leave comments, quoting, line endings and the rest of the document unchanged, with the diff containing only the edited field; I am protected from saving metadata that the schema rejects or that no longer matches the document, and I do not lose what I typed when I follow a link or go back.

### Rationale and constraints

- Quoting style, folded or literal headers, comments, fences, the body and line endings are preserved; anchored or aliased values fall back to a whole-block rewrite.
- Every edit is re-parsed and refused when it would lose, duplicate or corrupt a key; a refusal explains itself and never leaves the document half-edited.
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
   - Option SwRS-MDOKFSTUDIO-FM-034 (nominal): a navigation saves the typed text as a flush
2. The value is saved on the lines of its field and the diff holds only the edited field

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-032](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-032.md): Page updates wait while an inline editor is open
  - [SwRS-MDOKFSTUDIO-FM-027](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-027.md): The host refuses a value that breaks YAML, the field type or the schema, and ignores a malformed save message
  - [SwRS-MDOKFSTUDIO-FM-029](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-029.md): A click on a field name renames the key
  - [SwRS-MDOKFSTUDIO-FM-031](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-031.md): Remove field deletes exactly the lines of a non-required field
  - [SwRS-MDOKFSTUDIO-FM-033](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-033.md): A frontmatter edit changes only the lines of its field
  - [SwRS-MDOKFSTUDIO-FM-034](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-034.md): A navigation saves the open field editor as an unchecked flush
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): Every host source edit is one undo step, renders once and reports a failed apply
  - [SwRS-MDOKFSTUDIO-EDIT-020](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-020.md): The up and down arrows of an insert point move its block
<!-- okf:links:end -->
