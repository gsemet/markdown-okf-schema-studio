---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-032
uuid: d18a6c97-ad18-4ebc-b9ce-b4a5ae8a61a2
title: A writer sees an added field inserted where its row shows
description: "When a writer adds a field, Markdown OKF Studio SHALL insert it as one
  line where its row shows: with a schema after the present field that precedes it
  in schema order, without a schema after the row whose menu was used, else at the
  end of the block."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-006
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
relates_to:
- SwRS-MDOKFSTUDIO-FM-037
scenarios:
- id: S1
  title: With a schema, the field goes where its row shows
- id: S2
  title: First in schema order and custom keys
- id: S3
  title: Without a schema, the field follows the row whose menu was used
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/edits/frontmatterEdit.ts
- src/core/frontmatter/frontmatterSerialize.ts
tested_in_files:
- test/core/frontmatter/okfFrontmatter.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer sees an added field inserted where its row shows

### Normative behavior

When a writer adds a field, Markdown OKF Studio SHALL insert it as one line where its row shows: with a schema after the present field that precedes it in schema order, without a schema after the row whose menu was used, else at the end of the block.

### Scenario S1 (nominal): With a schema, the field goes where its row shows

- GIVEN a schema listing title, owner, status and a document with title and status
- WHEN owner is added
- THEN owner is inserted between title and status whichever row was clicked, right after the present field that precedes it in schema order

### Scenario S2 (boundary): First in schema order and custom keys

| Added field | Insert point |
| --- | --- |
| a field that comes first in schema order, with a leading comment in the block | after the leading comment lines, before the first key (beforeField) |
| a schema field whose schema neighbours are absent from the document | the absent schema neighbours are skipped |
| a custom key | after the last row |

### Scenario S3 (nominal): Without a schema, the field follows the row whose menu was used

| Added field | Insert point |
| --- | --- |
| owner, added from the menu of title, in a document without a schema with the fields title and status | directly after title |
| owner, with an afterField naming a field that does not exist | appended at the end of the block |

### Verification notes

- Method: test/core/frontmatter/okfFrontmatter.test.ts (scenarios: schema placement, first in schema order and custom keys, T41 a schema field goes between its schema neighbours, skips absent neighbours, a custom key goes after the last row, beforeField on the first key inserts after leading comment lines; without a schema, add with afterField reports whether the field was placed).
- Criteria: the field is inserted as one line; when the minimal insertion cannot be verified, it is appended at the end of the block.
- Detail: with a schema, a field that comes first in schema order goes right before the next present field (scenario S2).

### Known issues

- Known issue: when the minimal insertion cannot be verified, the field is appended at the end of the block instead (positioned false).

### Related requirements

- SwRS-MDOKFSTUDIO-FM-030: the Add field menu that posts the add.
- SwRS-MDOKFSTUDIO-FM-033: the added field is one inserted line in the line endings of the file.
- SwRS-MDOKFSTUDIO-FM-037: the editor of the added field opens once.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-006](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-006.md): A writer adds, renames and removes metadata fields
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): Every host source edit is one undo step, renders once and reports a failed apply
- Relates to:
  - [SwRS-MDOKFSTUDIO-FM-037](SwRS-MDOKFSTUDIO-FM-037.md): A writer sees the editor of an added field open once
<!-- okf:links:end -->
