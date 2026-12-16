---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-095
uuid: cfe0c60e-be62-4d57-b3fa-5a50d875eea8
title: "The Footnote button adds a numbered reference and an empty definition"
description: "When the writer presses Footnote, Markdown OKF Studio SHALL add a footnote
  reference after the selection and an empty definition with the caret in it at the
  end of the text, numbered one more than the highest numeric label in use."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-018
depends_on: []
scenarios:
- id: S1
  title: Next number
- id: S2
  title: Named labels
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/blockEditActions.ts
tested_in_files:
- test/page/modules/editActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Footnote button adds a numbered reference and an empty definition

### Normative behavior

When the writer presses Footnote, Markdown OKF Studio SHALL add a footnote reference after the selection and an empty definition with the caret in it at the end of the text, numbered one more than the highest numeric label in use.

### Scenario S1 (nominal): Next number

- GIVEN a text that uses the labels [^1] and [^2]
- WHEN Footnote is pressed
- THEN the mark `[^3]` and the definition line `[^3]:` are added and the caret is after the definition marker

### Scenario S2 (boundary): Named labels

- GIVEN a text with only named labels
- WHEN Footnote is pressed
- THEN the number is 1, because named labels are not counted

### Verification notes

- Method: test/page/modules/editActions.test.ts (T26: footnote takes the next free number and writes the definition at the end; footnote with named labels counts only numbers and inserts after a selection; scenarios next number, named labels)
- Criteria: Trailing blanks of the text are kept after the definition.
- Details: the reference is [^n] and the definition [^n]: where n is the number; the definition goes after the definitions already at the end of the text.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-018](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-018.md): A writer inserts GitHub Flavored Markdown constructs
<!-- okf:links:end -->
