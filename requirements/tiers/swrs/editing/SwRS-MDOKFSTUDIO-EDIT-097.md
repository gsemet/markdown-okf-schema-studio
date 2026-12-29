---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-097
uuid: 87eb9197-6b57-4a24-841a-4dd09a11d04d
title: "The Definition list button adds a definition under the selection"
description: "When the writer presses Definition list, Markdown OKF Studio SHALL add
  a definition line below the touched lines and select its text, or insert a sample term and definition after the paragraph that holds the caret when nothing is selected."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-019
depends_on: []
scenarios:
- id: S1
  title: Selection
- id: S2
  title: Sample
- id: S3
  title: The term text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/blockEditActions.ts
tested_in_files:
- test/page/modules/editActions.test.ts
- test/page/modules/sampleInsertion.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Definition list button adds a definition under the selection

### Normative behavior

When the writer presses Definition list, Markdown OKF Studio SHALL add a definition line below the touched lines and select its text, or insert a sample term and definition after the paragraph that holds the caret when nothing is selected.

### Scenario S1 (nominal): Selection

- GIVEN the selected line Alpha
- WHEN Definition list is pressed
- THEN the line `: Definition` follows Alpha and Definition is selected

### Scenario S2 (nominal): Sample

- GIVEN the caret after Intro
- WHEN Definition list is pressed
- THEN the lines Term and `: Definition` follow Intro after a blank line, with Term selected

### Scenario S3 (boundary): The term text

| Input | Outcome |
| --- | --- |
| A selected line | The text of the term is not changed |

### Verification notes

- Method: test/page/modules/editActions.test.ts, through test/page/modules/editActions.test.ts (unit test "deflist makes the selection the term and selects the definition": scenarios Selection, Sample and The term text)
- Method: test/page/modules/sampleInsertion.test.ts (the sample with the caret in the middle of a paragraph).
- Criteria: The text of the term is not changed.
- Details: the definition line is written : Definition.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-019](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-019.md): A writer inserts MyST constructs
<!-- okf:links:end -->
