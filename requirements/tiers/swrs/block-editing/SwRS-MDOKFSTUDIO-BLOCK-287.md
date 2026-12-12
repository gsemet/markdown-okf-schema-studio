---
type: SwRS
id: SwRS-MDOKFSTUDIO-BLOCK-287
uuid: d3db9420-4cfd-4b06-9eb0-597827b6d0da
title: A mode other than read-write takes edit mode away from the page
description: When the host names a mode other than read-write, the page SHALL
  show no Edit button, SHALL not enter edit mode by the shortcut or a restored
  edit mode, and SHALL leave edit mode when the mode changes, and the session
  SHALL neither read nor write the stored edit mode.
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: A report that edit mode is on is answered with the mode
- id: S2
  title: The stored edit mode is neither read nor written outside read-write
- id: S3
  title: A change of mode flushes the page first and keeps the mode when the
    flush fails
- id: S4
  title: The mode reaches the page and takes it out of edit mode
- id: S5
  title: A read-write page is unchanged
- id: S6
  title: A limited or read-only page offers no edit mode
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/bootContext.ts
- src/core/protocol/hostToPage.ts
- src/core/protocol/studioMode.ts
- src/page/features/editMode.ts
- src/page/features/studioMode.ts
- src/page/runtime.ts
- src/session/studioController.ts
- src/session/workspaceChoices.ts
tested_in_files:
- test/core/protocol/studioMessages.test.ts
- test/embed/editing.test.ts
- test/host-web/webStudio.test.ts
- test/page/studioMode.test.ts
- test/session/modeGate.test.ts
- test/session/studioBoot.test.ts
default_owner_email: gaetan@xeberon.net
---

## A mode other than read-write takes edit mode away from the page

### Normative behavior

When the host names a mode other than read-write, the page SHALL show no Edit button, SHALL not enter edit mode by the shortcut or a restored edit mode, and SHALL leave edit mode when the mode changes, and the session SHALL neither read nor write the stored edit mode.

### Scenario S1 (refusal): A report that edit mode is on is answered with the mode

- GIVEN a limited session whose page reports previewEditModeChanged with editMode true
- WHEN the session handles the message
- THEN it applies nothing and answers with previewMode "limited", so the page leaves edit mode; a report with editMode false is a read and is handled

### Scenario S2 (nominal): The stored edit mode is neither read nor written outside read-write

- GIVEN a store that holds an edit mode
- WHEN a limited or read-only session receives edit mode reports
- THEN nothing is written to the store and the stored value is not read; a read-write session writes the reported value and reads it back

### Scenario S3 (failure): A change of mode flushes the page first and keeps the mode when the flush fails

- GIVEN a read-write session with a page
- WHEN the host changes its mode to limited or read-only
- THEN the session first asks its page to write the typed text of the open block, then to save and close its open editors while the session is still read-write (so the final save of the block is applied, not refused), and changes the mode and posts previewMode only after the page answered both; when the page does not answer within the flush bound the change is rejected with "The text typed in the open block could not be written in time; the mode did not change." and the mode stays read-write

### Scenario S4 (nominal): The mode reaches the page and takes it out of edit mode

- GIVEN a page in edit mode
- WHEN it receives previewMode with limited
- THEN it leaves edit mode (an open block saves first) and hides the Edit button; previewMode with read-write shows the button again; a value that is none of the three modes is refused by the filter; a mode that changed between the html and the page's ready is posted again after ready

### Scenario S5 (nominal): A read-write page is unchanged

- GIVEN a page of the VS Code host, whose boot context names no mode
- WHEN it starts and the reader clicks the Edit button
- THEN the page enters edit mode and reports it to the host, as before this requirement

### Scenario S6 (refusal): A limited or read-only page offers no edit mode

- GIVEN a page whose boot context names the limited or read-only mode, and a saved state with edit mode on
- WHEN it starts, then the reader clicks the hidden Edit button or presses E
- THEN edit mode is off, the button is hidden, nothing is reported to the host and no edit mode is restored

### Verification notes

- Method: automated tests of the session (`test/session/modeGate.test.ts`, `test/session/studioBoot.test.ts`), of the message filter (`test/core/protocol/studioMessages.test.ts`) and of the page runtime (`test/page/studioMode.test.ts`).
- Criteria: the observable outcomes of the scenarios above.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
