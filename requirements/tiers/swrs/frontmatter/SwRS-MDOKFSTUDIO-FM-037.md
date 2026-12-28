---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-037
uuid: 89f59d47-f6ba-4298-9830-c263dc6c5e3a
title: A writer sees the editor of an added field open once
description: "When a writer adds a field, Markdown OKF Studio SHALL open the editor
  of the new field once and write a first plain value as a plain scalar when that
  reads back as the same string."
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
relates_to:
- SwRS-MDOKFSTUDIO-FM-032
scenarios:
- id: S1
  title: The editor of the added field opens by itself once
- id: S2
  title: Reload and later renders
- id: S3
  title: A pending editor that cannot be used is dropped
- id: S4
  title: A new custom key is saved as a plain scalar when that is safe
- id: S5
  title: Text that would not read back as the same string
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/frontmatterEditor.ts
- src/page/features/frontmatterValueEditor.ts
tested_in_files:
- test/core/edits/frontmatterEdit.test.ts
- test/core/frontmatter/okfFrontmatter.test.ts
- test/page/runtimeFrontmatterEditor.test.ts
- test/page/runtimeFrontmatterFields.test.ts
default_owner_email: gaetan@xeberon.net
---

## A writer sees the editor of an added field open once

### Normative behavior

When a writer adds a field, Markdown OKF Studio SHALL open the editor of the new field once and write a first plain value as a plain scalar when that reads back as the same string.

### Scenario S1 (nominal): The editor of the added field opens by itself once

- GIVEN an add posted for the field owner in edit mode
- WHEN the re-rendered table arrives
- THEN the editor of owner opens and the pending edit is cleared when it closes

### Scenario S2 (boundary): Reload and later renders

| Page load | Outcome |
| --- | --- |
| the render that posted the add is loaded again | the pending edit is kept for the next render |
| a later render of an already opened editor | the editor is not reopened |

### Scenario S3 (refusal): A pending editor that cannot be used is dropped

| Situation when the table is re-rendered | Outcome |
| --- | --- |
| edit mode turned off | no editor opens and the pending edit is cleared |
| the row of the new field is missing | no editor opens and the pending edit is cleared |
| the add was refused by the host (error result) | the pending edit is cleared |

### Scenario S4 (nominal): A new custom key is saved as a plain scalar when that is safe

- GIVEN a custom key just added with the empty string as value
- WHEN the writer types plain text and presses Enter
- THEN the editor is one text line, the save carries fieldValueStyle plain and the value is written unquoted

### Scenario S5 (boundary): Text that would not read back as the same string

| Value typed for the new custom key | Outcome |
| --- | --- |
| yes, on, or a date-like value | written quoted |
| any save of an existing field (a field whose current value is not the empty string) | never asks for a plain scalar; the host accepts the plain style only for a field whose current value is the empty string |

### Verification notes

- Method: test/page/runtimeFrontmatterFields.test.ts (scenarios: T25 a pending frontmatter edit opens the editor, reload keeps it and a later render does not reopen it, a pending edit outside edit mode, for a missing row or after an error result is dropped).
- Method: test/page/runtimeFrontmatterEditor.test.ts (T41 a new custom key opens a one-line text editor, plain scalar safety).
- Method: test/core/frontmatter/okfFrontmatter.test.ts (plainScalar quotes a date-like value).
- Criteria: the plain scalar rule holds when the text reads back as the same string.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-032: where the added field is inserted.
- SwRS-MDOKFSTUDIO-FM-030: the Add field menu that posts the add.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-006](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-006.md): A writer adds, renames and removes metadata fields
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
- Relates to:
  - [SwRS-MDOKFSTUDIO-FM-032](SwRS-MDOKFSTUDIO-FM-032.md): A writer sees an added field inserted where its row shows
<!-- okf:links:end -->
