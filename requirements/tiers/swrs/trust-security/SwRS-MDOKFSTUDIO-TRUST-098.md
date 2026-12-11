---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-098
uuid: 5715aebf-fe61-480e-9c7a-c5a8b24daa72
title: The session refuses, per mode, the page messages that would change the
  document
description: When a page message of a type that changes the document reaches a
  session whose mode does not allow it, the session SHALL refuse it with an
  answer the page already shows and apply no edit, and SHALL allow every message
  of a type that changes nothing in every mode.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: Every message type is classified and read-write refuses none
- id: S2
  title: A limited session refuses every edit message
- id: S3
  title: A limited session keeps the writes of reading mode
- id: S4
  title: A read-only session refuses the writes of reading mode too
- id: S5
  title: A read-only page shows its write controls unavailable
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/readonlyControls.ts
- src/page/features/studioMode.ts
- src/session/modeGate.ts
- src/session/pageMessages.ts
- src/session/previewSession.ts
tested_in_files:
- test/host-web/webStudio.test.ts
- test/page/readonlyControls.test.ts
- test/page/studioMode.test.ts
- test/session/modeGate.test.ts
default_owner_email: gaetan@xeberon.net
---

## The session refuses, per mode, the page messages that would change the document

### Normative behavior

When a page message of a type that changes the document reaches a session whose mode does not allow it, the session SHALL refuse it with an answer the page already shows and apply no edit, and SHALL allow every message of a type that changes nothing in every mode.

### Scenario S1 (nominal): Every message type is classified and read-write refuses none

- GIVEN the page message types the protocol registers, one validator each
- WHEN the mode table of the session is read for each of them
- THEN each type has exactly one mode class (read, reading-write, edit or edit-entry) and one gate, and a read-write session applies an edit save and a checkbox toggle as before

### Scenario S2 (refusal): A limited session refuses every edit message

- GIVEN a session in limited mode that holds revision 1 of a document
- WHEN the page posts previewEditOpen, previewEditSave, previewEditCancel, previewFrontmatterSave or previewBlockMove for it
- THEN the document is unchanged, no edit reaches the document store, and each message is answered with the refusal the page already shows for it (the block editor error, the frontmatter result, a failed move) carrying "This Studio is not in read-write mode: editing is not available."

### Scenario S3 (nominal): A limited session keeps the writes of reading mode

- GIVEN a session in limited mode and a document with the task list item "- [ ] task"
- WHEN the page posts a previewCheckboxToggle that names that item
- THEN the item becomes "- [x] task"; the comment messages and the thread replies of reading mode are classed the same way and are handled

### Scenario S4 (refusal): A read-only session refuses the writes of reading mode too

- GIVEN a session in read-only mode
- WHEN the page posts a previewCheckboxToggle or a previewEditSave
- THEN the document is unchanged, the toggle is answered with a previewCheckboxResult error so the box does not stay busy, and a read such as previewScroll is handled and answered with nothing

### Scenario S5 (refusal): A read-only page shows its write controls unavailable

- GIVEN a page whose mode is read-only, with a task list checkbox, radio options and the controls of a comment (Comment, reply, resolve, delete, set target)
- WHEN the page starts, a content replaces the rendered one, or the mode arrives with previewMode
- THEN each of these controls is disabled or aria-disabled with a title that says why, a click on the checkbox or an option posts nothing and is cancelled, and a limited or read-write page marks none of them; when the mode leaves read-only, only what the Studio added is taken back

### Verification notes

- Method: automated tests over the real PreviewManager with an in-memory document store (`test/session/modeGate.test.ts`), and of the page runtime (`test/page/studioMode.test.ts`).
- Criteria: the classification table covers every validator key and equals the expected classes; each refused message leaves the document store untouched and is answered; reads and reading-mode writes behave per mode.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
