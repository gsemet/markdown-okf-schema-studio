---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-101
uuid: 60a91ea6-8e62-4b22-a68f-05eddceff278
title: "A chosen label is written as a MyST reference"
description: "When the writer chooses a label in the Reference list, Markdown OKF
  Studio SHALL write a reference role to that label in place of the selection, using
  a one-line selection as the link text."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-014
depends_on: []
scenarios:
- id: S1
  title: No selection
- id: S2
  title: Selected text
- id: S3
  title: Labels and selections that give no edit
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/inlineEditActions.ts
tested_in_files:
- test/page/modules/editActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## A chosen label is written as a MyST reference

### Normative behavior

When the writer chooses a label in the Reference list, Markdown OKF Studio SHALL write a reference role to that label in place of the selection, using a one-line selection as the link text.

### Scenario S1 (nominal): No selection

- GIVEN the text see and the label intro chosen
- WHEN the action runs
- THEN the ref role for intro is inserted after the word see, with the caret after it

### Scenario S2 (nominal): Selected text

- GIVEN the selection the intro and the label intro chosen
- WHEN the action runs
- THEN the ref role is written with the link text the intro and the target intro

### Scenario S3 (refusal): Labels and selections that give no edit

| Input | Outcome |
| --- | --- |
| A label with a backtick or an angle bracket | No edit |
| An empty label | No edit |
| A label longer than 200 characters | No edit (the label is at most 200 characters) |
| A selection with a line break or a backtick | No edit |

### Verification notes

- Method: test/page/modules/editActions.test.ts, through test/page/modules/editActions.test.ts (unit test "ref inserts {ref} with the chosen label and keeps a selection as the link text": scenarios No selection, Selected text and the refusal rows for a backtick or angle bracket in the label, no label and a selection with a line break; the 200 character limit and the selection with a backtick are rows of the same test)
- Criteria: A label with a backtick or an angle bracket, an empty label, or a selection with a line break or a backtick gives no edit; the label is at most 200 characters.
- Details: the role is written {ref} with the label in backticks; the link text is the selection.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-100: the Reference list from which the label is chosen.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-014](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-014.md): A writer picks labels, documents, citations and code languages
<!-- okf:links:end -->
