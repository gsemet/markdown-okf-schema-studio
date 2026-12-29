---
type: StRS
id: StRS-MDOKFSTUDIO-FM-006
uuid: f86c0416-4b0a-453c-8e41-39d6096e4201
title: A writer adds, renames and removes metadata fields
description: "When a writer renames a field by clicking its name in edit mode, or
  chooses Add field or Remove field from a field editor, Markdown OKF Studio SHALL
  rename the key in place, add a schema field or a custom key where its row appears,
  or delete exactly that field."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Rename a key
- id: S2
  title: Add a field
user_need: "A writer needs to rename a metadata key, add the fields the schema expects
  or a custom one, and remove an obsolete field, so that the frontmatter changes safely
  without losing other fields or comments."
derived_by:
- SwRS-MDOKFSTUDIO-FM-029
- SwRS-MDOKFSTUDIO-FM-030
- SwRS-MDOKFSTUDIO-FM-031
- SwRS-MDOKFSTUDIO-FM-032
- SwRS-MDOKFSTUDIO-FM-033
- SwRS-MDOKFSTUDIO-FM-037
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/frontmatter.test.ts
accepted_in_files:
- test/integration/realInput/frontmatterFields.ts
- test/integration/realInput/textEditing.ts
---

## A writer adds, renames and removes metadata fields

### Normative behavior

When a writer renames a field by clicking its name in edit mode, or chooses Add field or Remove field from a field editor, Markdown OKF Studio SHALL rename the key in place, add a schema field or a custom key where its row appears, or delete exactly that field.

### Preserved stakeholder intent

A writer needs to rename a metadata key, add the fields the schema expects or a custom one, and remove an obsolete field, so that the frontmatter changes safely without losing other fields or comments.

### Rationale and constraints

- The key editor suggests schema keys not yet used; an unchanged name just closes the editor.
- An empty or space-padded name is refused in the editor; a name already used is refused by the host.
- With schema fields left to add the picker lists them; otherwise, or with Custom key, a name is typed.
- A new field is inserted as a one-line edit where its row appears, and its editor opens once after the table is re-rendered.
- Known issue: adding a key that already exists gets the generic stale-field message from the host, not an already-exists message.
- Comment lines above a removed field are kept; removing the only field leaves a valid empty mapping.
- A field the schema requires has a disabled Remove button and the host also refuses the removal.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Menu as Field action menu
    participant Host
    participant Doc as VS Code document
    Writer->>Menu: open a field editor and choose Add field
    Menu-->>Writer: the missing schema fields, or a custom key
    Writer->>Menu: pick a schema field or type a custom key
    Menu->>Host: add the field
    Host->>Doc: insert one line where the row appears
    Doc-->>Writer: the table is re-rendered and the editor of the new field opens
    opt Remove field
        Writer->>Menu: choose Remove field
        Note over Menu: disabled when the schema requires the field
        Menu->>Host: remove the field
        Host->>Doc: delete exactly the lines of the field
    end
```

### Main paths

#### Path S1: Rename a key

1. The properties table is shown in edit mode
   - SwRS-MDOKFSTUDIO-FM-029: a click on a field name opens the key editor
   - Option SwRS-MDOKFSTUDIO-FM-029 (boundary): the key editor works without a schema
2. The key editor is open
   - SwRS-MDOKFSTUDIO-FM-029: Enter or leaving with a changed name renames only the key text
   - Option SwRS-MDOKFSTUDIO-FM-029 (refusal): an empty or padded name is refused
3. The key has its new name and the comments are kept

#### Path S2: Add a field

1. A field editor is open
   - SwRS-MDOKFSTUDIO-FM-030: the Add field button adds a field chosen among the missing schema fields or typed as a custom key
   - Option SwRS-MDOKFSTUDIO-FM-030 (boundary): no custom key is offered when extra properties are forbidden
   - Option SwRS-MDOKFSTUDIO-FM-031 (nominal): Remove field deletes exactly the lines of the field
   - Option SwRS-MDOKFSTUDIO-FM-031 (refusal): Remove field is disabled for a schema-required field
2. A new field is added
   - SwRS-MDOKFSTUDIO-FM-032: the field is one inserted line where its row shows
   - SwRS-MDOKFSTUDIO-FM-037: the editor of the new field opens by itself once
3. The editor of the new field is open

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-FM-029](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-029.md): A writer renames a key by clicking its name
  - [SwRS-MDOKFSTUDIO-FM-030](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-030.md): A writer adds a schema field or a custom key from a menu
  - [SwRS-MDOKFSTUDIO-FM-031](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-031.md): A writer removes the lines of a non-required field
  - [SwRS-MDOKFSTUDIO-FM-032](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-032.md): A writer sees an added field inserted where its row shows
  - [SwRS-MDOKFSTUDIO-FM-033](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-033.md): A writer sees a save change only the lines of its field
  - [SwRS-MDOKFSTUDIO-FM-037](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-037.md): A writer sees the editor of an added field open once
<!-- okf:links:end -->
