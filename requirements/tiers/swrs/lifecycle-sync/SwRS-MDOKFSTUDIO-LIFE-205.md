---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-205
uuid: 0ebfc56e-96ad-4713-a0be-fd2ae20644c9
title: setText replaces the text, or asks first when an open edit would be lost
description: When the application sets a text, the Studio SHALL do nothing for
  the text it already shows, SHALL replace it without reporting a change and
  with a cleared undo history, and SHALL keep the new text aside and ask before
  replacing it when a block being edited or a typed text would be lost.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: The same text does nothing
- id: S2
  title: A new text replaces the document silently
- id: S3
  title: A text that touches the open edit is held and a notice is shown
- id: S4
  title: Reload takes the held text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/editing.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## setText replaces the text, or asks first when an open edit would be lost

### Normative behavior

When the application sets a text, the Studio SHALL do nothing for the text it already shows, SHALL replace it without reporting a change and with a cleared undo history, and SHALL keep the new text aside and ask before replacing it when a block being edited or a typed text would be lost.

### Scenario S1 (nominal): The same text does nothing

- GIVEN a Studio showing text T
- WHEN setText(T) is called
- THEN nothing is rendered, onChange is not called and the undo history is kept

### Scenario S2 (nominal): A new text replaces the document silently

- GIVEN a Studio with an undo history and no open edit
- WHEN setText is called with another text
- THEN the page shows the new text, onChange is not called and the history is cleared

### Scenario S3 (boundary): A text that touches the open edit is held and a notice is shown

- GIVEN a block being edited in the page
- WHEN setText changes a text that would reach that block or the text being typed
- THEN the document keeps its text, and the page shows a notice that offers Reload

### Scenario S4 (nominal): Reload takes the held text

- GIVEN a notice of a held text
- WHEN the reader answers Reload
- THEN the open edit is closed and the held text replaces the document without onChange; an answer to an older notice does nothing

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
