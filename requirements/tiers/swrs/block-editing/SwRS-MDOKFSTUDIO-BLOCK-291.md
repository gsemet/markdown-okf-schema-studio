---
type: SwRS
id: SwRS-MDOKFSTUDIO-BLOCK-291
uuid: c06f1d23-718f-41b6-a7f8-5be0dfc21eb4
title: An edit too big to save from the preview is refused with a message
description: When the edited text of a block or a frontmatter field name is over
  its size cap, the extension SHALL not send the edit to the host and SHALL show
  a message that the edit is too big to save from the preview, with the editor
  open and the text kept.
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-BLOCK-025
scenarios:
- id: S1
  title: A block edit over the cap stays open
- id: S2
  title: A message over the cap is refused by the host
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockEditor.ts
- src/page/features/frontmatterEditor.ts
- src/page/features/frontmatterValueEditor.ts
- src/page/features/listItemMove.ts
- src/page/features/tableRowMove.ts
tested_in_files:
- test/core/protocol/pageStateMessages.test.ts
- test/page/runtimeEditTooBig.test.ts
default_owner_email: gaetan@xeberon.net
---

## An edit too big to save from the preview is refused with a message

### Normative behavior

When the edited text of a block or a frontmatter field name is over its size cap, the extension SHALL not send the edit to the host and SHALL show a message that the edit is too big to save from the preview, with the editor open and the text kept.

### Scenario: S1 A block edit over the cap stays open

- GIVEN a block editor whose text is one character over 1 MiB
- WHEN the author saves or finishes the edit
- THEN no save is sent, the editor stays open with its text and the message says the edit is too big to save from the preview

### Scenario: S2 A message over the cap is refused by the host

- GIVEN a save message with an edited text, an original text or a field name over its cap
- WHEN the host receives it
- THEN it is not a page message and nothing is applied

### Verification notes

- Method: unit test of the validator at the cap and one over, and a page test of the block editor (`test/page/runtimeEditTooBig.test.ts`).
- Criteria: a text of 1 MiB and a field name of 1024 characters are accepted, one more is refused, and the page posts nothing over the cap.
- Boundary: the caps count characters. A field value is not bounded by this requirement. A list item or table row drag over the cap posts nothing and shows no message.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-BLOCK-025](../../strs/block-editing/StRS-MDOKFSTUDIO-BLOCK-025.md): Preview edits land exactly, in one undo step, keep line endings, or are refused with a reason
<!-- okf:links:end -->
