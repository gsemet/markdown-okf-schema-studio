---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-007
uuid: 90c3b538-f5d3-4b1c-bf80-0d8c9983062e
title: "Markdown OKF Studio records one undo step per edit batch"
description: "When the document of a web host is edited, Markdown OKF Studio SHALL
  record one undo step per edit batch, undo and redo the steps by the keys the application
  forwards, drop the redo steps after a new edit, and clear the history when the application
  sets a text."
project: markdown-okf-schema-studio
scope: embed
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EMBED-001
scenarios:
- id: S1
  title: One edit batch is one undo step, undone and redone
- id: S2
  title: A new edit drops the redo steps
- id: S3
  title: An edit that changes nothing leaves no step
- id: S4
  title: The history is bounded
- id: S5
  title: A new text from the application clears the history
- id: S6
  title: Undo and redo keys are taken by the Studio
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webDocumentStore.ts
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/editing.test.ts
- test/host-web/webDocumentStore.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio records one undo step per edit batch

### Normative behavior

When the document of a web host is edited, Markdown OKF Studio SHALL record one undo step per edit
batch, undo and redo the steps by the keys the application forwards, drop the redo steps after a new
edit, and clear the history when the application sets a text.

### Scenario S1 (nominal): One edit batch is one undo step, undone and redone

- GIVEN a document that received edits
- WHEN the history is undone and redone
- THEN each batch is undone whole and then redone, the text is restored each time and each change is reported

### Scenario S2 (boundary): A new edit drops the redo steps

- GIVEN an undone edit
- WHEN a new edit is applied
- THEN the redo steps are dropped

### Scenario S3 (boundary): An edit that changes nothing leaves no step

- GIVEN an edit that leaves the text as it was
- WHEN it is applied
- THEN it reports success, adds no step and fires no change

### Scenario S4 (boundary): The history is bounded

- GIVEN more edits than the bound of the history
- WHEN they are applied
- THEN only the most recent steps can be undone

### Scenario S5 (nominal): A new text from the application clears the history

- GIVEN a document with an undo history
- WHEN the application sets a text
- THEN the history is empty and the text is the new one

### Scenario S6 (nominal): Undo and redo keys are taken by the Studio

- GIVEN a page that reports Ctrl or Cmd with Z, Shift, or Ctrl with Y
- WHEN the report reaches the host in read-write or limited mode
- THEN the document is undone or redone and the key is not handed back; in read-only mode nothing is undone

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
