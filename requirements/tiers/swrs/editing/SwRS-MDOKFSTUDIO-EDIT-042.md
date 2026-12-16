---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-042
uuid: fea2f369-f635-44f3-9fd5-97f1f1aff02e
title: The host ignores a malformed block-editing message and changes nothing
description: When the page posts a block-editing message with a missing or
  invalid field, the host SHALL drop the message and change nothing.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-009
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
scenarios:
- id: S1
  title: A well-formed message of each type is accepted
- id: S2
  title: "PreviewEditModeChanged: Edit mode that is not a boolean"
- id: S3
  title: "PreviewEditOpen: An open with a wrong range, insert point or extra field"
- id: S4
  title: "PreviewEditSave: Invalid optional fields"
- id: S5
  title: "PreviewEditSave: Insert point of a block edit"
- id: S6
  title: "PreviewEditCancel: A cancel that carries a text or a pin"
- id: S7
  title: "PreviewBlockMove: Invalid lines, direction or pin"
- id: S8
  title: "PreviewBlocksCopy: Invalid lines"
- id: S9
  title: "PreviewBlocksCut: Invalid pin or lines"
- id: S10
  title: "PreviewBlocksPaste: Invalid line or pin"
- id: S11
  title: "PreviewEditClosed: Invalid edit id"
- id: S12
  title: "PreviewEditFlushed: Invalid flush id or flag"
annotation_exemption: false
exemption_reason:
derived_by: []
supersedes: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/protocol/pageStateMessages.test.ts
- test/core/protocol/pageToHost.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host ignores a malformed block-editing message and changes nothing

### Normative behavior

When the page posts a block-editing message with a missing or invalid field, the host SHALL drop the
message and change nothing.

### Scenario S1 (nominal): A well-formed message of each type is accepted

| Message | Required fields |
| --- | --- |
| previewEditModeChanged | a boolean editMode |
| previewEditOpen | a non-empty string editId; positive integer line and endLine, endLine not below line; insertAfterLine absent or an integer of at least 0; no save or pin field |
| previewEditSave | string originalText and editedText; the editId and line range of a previewEditOpen; final a boolean when present, flush only true, insertAfterLine absent or an integer of at least 0; pinLine with pinViewportTop (finite, within 100000 in absolute value) only on a final save |
| previewEditCancel | the fields of a previewEditOpen |
| previewBlockMove | four positive integer lines, a direction up or down, an optional pinViewportTop that is finite and within 100000 |
| previewBlocksCopy | positive integer line and endLine |
| previewBlocksCut | positive integer line and endLine, an optional pinViewportTop |
| previewBlocksPaste | an integer insertAfterLine of at least 0, an optional positive integer pinLine, an optional pinViewportTop |
| previewEditClosed | a non-empty editId of at most 100 characters |
| previewEditFlushed | a non-empty flushId of at most 100 characters and a boolean flushed |

- GIVEN a message of one of these types carrying exactly the fields above
- WHEN the host validates it
- THEN it is accepted, also without an optional pin

### Scenario S2 (refusal): PreviewEditModeChanged: Edit mode that is not a boolean

- GIVEN a previewEditModeChanged message with editMode "yes" or no editMode
- WHEN it is validated
- THEN it is dropped

### Scenario S3 (refusal): PreviewEditOpen: An open with a wrong range, insert point or extra field

| Input | Outcome |
| --- | --- |
| line 0 | dropped |
| endLine below line | dropped |
| insertAfterLine -1 | dropped |
| a pin field (pinLine with pinViewportTop) or the field final | dropped |
| a missing or empty editId, or an editId that is not a string | dropped |

### Scenario S4 (refusal): PreviewEditSave: Invalid optional fields

| Input | Outcome |
| --- | --- |
| final "yes" | dropped |
| flush false | dropped (flush is accepted only as true) |
| a pin on an autosave | dropped (a pin is accepted only on a final save) |
| a pin top of 200000 | dropped (pinViewportTop is finite and within 100000 in absolute value) |
| originalText or editedText missing or not a string | dropped |
| no editId, or no line range with endLine not below line (as for previewEditOpen) | dropped |

### Scenario S5 (boundary): PreviewEditSave: Insert point of a block edit

| Input | Outcome |
| --- | --- |
| previewEditSave with insertAfterLine 0 | accepted (an integer of at least 0) |
| previewEditSave with insertAfterLine -1 | dropped |
| previewEditOpen with insertAfterLine 0 | accepted |
| previewScroll with insertAfterLine 0 | dropped (insertAfterLine is accepted only on previewEditOpen, previewEditSave and previewEditCancel) |

### Scenario S6 (refusal): PreviewEditCancel: A cancel that carries a text or a pin

- GIVEN a previewEditCancel message that carries a final or pin field
- WHEN it is validated
- THEN it is dropped

### Scenario S7 (refusal): PreviewBlockMove: Invalid lines, direction or pin

| Input | Outcome |
| --- | --- |
| direction left | dropped |
| line 0 | dropped |
| endLine 1.5 | dropped |
| a missing neighbour line | dropped |
| a NaN pin top or a pin top of 200000 | dropped |

### Scenario S8 (refusal): PreviewBlocksCopy: Invalid lines

| Input | Outcome |
| --- | --- |
| line 0 | dropped |
| endLine 1.5 | dropped |
| a missing line | dropped |
| a string endLine | dropped |

### Scenario S9 (refusal): PreviewBlocksCut: Invalid pin or lines

| Input | Outcome |
| --- | --- |
| a NaN pin top | dropped |
| the invalid lines of a copy (line 0, endLine 1.5, a missing line, a string endLine) | dropped |

### Scenario S10 (refusal): PreviewBlocksPaste: Invalid line or pin

| Input | Outcome |
| --- | --- |
| insertAfterLine -1 | dropped |
| insertAfterLine 1.5 | dropped |
| insertAfterLine missing | dropped |
| pinLine 0 | dropped |
| a pin top of 200000 | dropped |

### Scenario S11 (refusal): PreviewEditClosed: Invalid edit id

| Input | Outcome |
| --- | --- |
| an empty editId | dropped |
| a missing editId | dropped |
| a numeric editId | dropped |
| a 101-character editId | dropped (100 characters is the longest accepted) |

### Scenario S12 (refusal): PreviewEditFlushed: Invalid flush id or flag

| Input | Outcome |
| --- | --- |
| an empty flushId | dropped |
| a flushId of more than 100 characters | dropped |
| a flushed that is not a boolean | dropped |

### Verification notes

- Method: Unit test `the page-state validators accept exactly what the frozen validator accepted` in test/core/protocol/pageStateMessages.test.ts (previewEditModeChanged, previewEditOpen, previewEditSave, previewEditCancel scenarios, including the insert point rows).
- Method: Unit tests `previewBlockMove validates both ranges, the direction and the optional pin`, `T40: the block clipboard messages validate their lines and the optional pin`, `STAB-03: previewEditClosed carries the id of the closed editor` and `CR 025: previewEditFlushed validates the flush id and the flag` in test/core/protocol/pageToHost.test.ts (the other six messages; the 100-character bound of the flush id is named in the criteria and not in the test title).
- Method: unit test `previewEditModeChanged, previewEditOpen, previewEditSave and previewEditCancel refuse a malformed message` in test/core/protocol/pageToHost.test.ts (the refusal rows of those four messages and the insert point boundary).
- Criteria: The validators of src/core/protocol/pageToHost.ts decide (isEditRequest, hasValidStateFields, isPinViewportTop); the order of two lines is checked by the planner, not here; the edit id has no upper length bound in previewEditOpen (only previewEditClosed and previewEditFlushed bound theirs to 100, MAX_EDIT_ID_LENGTH).
The block-editing messages are previewEditModeChanged, previewEditOpen, previewEditSave, previewEditCancel, previewBlockMove, previewBlocksCopy, previewBlocksCut, previewBlocksPaste, previewEditClosed and previewEditFlushed; the fields each requires are listed in scenario S1.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-021: the host plans the swap from the validated ranges of a previewBlockMove
- SwRS-MDOKFSTUDIO-TRUST-011: every page message has a registered type and a valid envelope before any handler runs

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
<!-- okf:links:end -->
