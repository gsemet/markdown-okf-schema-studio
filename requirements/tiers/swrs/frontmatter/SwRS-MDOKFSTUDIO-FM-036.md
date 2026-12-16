---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-036
uuid: fb1f83f6-c858-4009-811a-0b2622c829e8
title: The host ignores a malformed frontmatter save message
description: "When a frontmatter save message does not name a non-empty edit id and
  field name, or carries a field outside its accepted shape, Markdown OKF Studio SHALL
  ignore it without a reply."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-005
- StRS-MDOKFSTUDIO-FM-007
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
relates_to:
- SwRS-MDOKFSTUDIO-FM-027
scenarios:
- id: S1
  title: A frontmatter save that names its editor and field is accepted
- id: S2
  title: A save that does not name its editor, field or value is ignored
- id: S3
  title: Accepted bounds of the optional fields
- id: S4
  title: The frontmatter-save fields are accepted only on a frontmatter save
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/protocol/pageStateMessages.test.ts
- test/core/protocol/pageToHost.test.ts
- test/integration/previewEditing.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host ignores a malformed frontmatter save message

### Normative behavior

When a frontmatter save message does not name a non-empty edit id and field name, or carries a field outside its accepted shape, Markdown OKF Studio SHALL ignore it without a reply.

### Scenario S1 (nominal): A frontmatter save that names its editor and field is accepted

| previewFrontmatterSave message | Outcome |
| --- | --- |
| editId e1 and fieldName status (with its fieldValue) | accepted |
| frontmatterAction add, afterField status and newFieldName owner | accepted |

The envelope, the size bound and the pin fields (pinLine, pinViewportTop) are checked once for all page messages (see SwRS-MDOKFSTUDIO-TRUST-011).

### Scenario S2 (refusal): A save that does not name its editor, field or value is ignored

| previewFrontmatterSave message | Outcome |
| --- | --- |
| without fieldName, or with an empty fieldName | refused: nothing is replied and the document is unchanged |
| without editId, or with an empty editId | refused: nothing is replied and the document is unchanged |
| without fieldValue, unless frontmatterAction is remove | refused: nothing is replied and the document is unchanged |
| with fieldValueFormat other than yaml | refused: nothing is replied and the document is unchanged |

### Scenario S3 (boundary): Accepted bounds of the optional fields

| Field | Accepted shape |
| --- | --- |
| afterField | a string of 1 to 1024 characters without a line break, only with frontmatterAction add; an add whose afterField contains a line break, or a remove with afterField, is dropped and the document is unchanged |
| frontmatterAction | add or remove |
| fieldValueFormat | yaml |
| fieldValueStyle | plain, and only with no frontmatterAction and no fieldValueFormat |
| flush | true |
| newFieldName | a string |

### Scenario S4 (refusal): The frontmatter-save fields are accepted only on a frontmatter save

- GIVEN a previewScroll message with newFieldName owner (or any other message type that carries fieldValueFormat, fieldValueStyle, newFieldName, afterField or frontmatterAction)
- WHEN it is checked
- THEN it is refused

### Verification notes

- Method: test/core/protocol/pageStateMessages.test.ts (scenarios: valid save accepted, missing names, value and format refused, bounds of the optional fields, fields refused on another message type; the page-state validators accept exactly what the frozen validator accepted).
- Method: test/core/protocol/pageToHost.test.ts (a save without its names or value is refused, the save fields are refused on another message type).
- Method: test/integration/previewEditing.test.ts (a save that names its editor and field is accepted).
- Criteria: a valid save has a non-empty editId and fieldName, a fieldValue unless it removes, a fieldValueStyle plain only on a plain value save, an afterField of 1 to 1024 characters without line breaks only with an add, and a frontmatterAction add or remove.
- Detail: the message is `previewFrontmatterSave`; the editor id and field name are its `editId` and `fieldName`.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-027: the host refuses a value that breaks YAML, the field type or the schema.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-005](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-005.md): A writer edits metadata values in place with fitting controls
  - [StRS-MDOKFSTUDIO-FM-007](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-007.md): A writer keeps the source intact when editing a metadata field
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
- Relates to:
  - [SwRS-MDOKFSTUDIO-FM-027](SwRS-MDOKFSTUDIO-FM-027.md): A writer sees an invalid value refused and nothing changed
<!-- okf:links:end -->
