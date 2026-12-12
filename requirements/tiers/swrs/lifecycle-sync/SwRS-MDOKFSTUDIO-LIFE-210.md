---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-210
uuid: 4839859d-22ea-4234-a338-a3d8b01aa683
title: A key the Studio does not handle is handed back, and the save key writes
  first
description: When a key reaches the Studio that it does not handle, the Studio
  SHALL hand it back to the application as a synthetic keydown on the container,
  and when the key is the save key it SHALL first write the open block and
  report the text, never saving a file itself.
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
  title: A key the Studio does not handle is handed back
- id: S2
  title: The save key writes the open block, then is handed back
- id: S3
  title: A key of another document is ignored
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/editing.test.ts
- test/host-web/hostBridgeInChromium.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## A key the Studio does not handle is handed back, and the save key writes first

### Normative behavior

When a key reaches the Studio that it does not handle, the Studio SHALL hand it back to the application as a synthetic keydown on the container, and when the key is the save key it SHALL first write the open block and report the text, never saving a file itself.

### Scenario S1 (nominal): A key the Studio does not handle is handed back

- GIVEN a Studio whose page reports a key it did not use
- WHEN the key is not an undo, redo or save key
- THEN a keydown with the same key, code and modifiers is dispatched on the container, bubbling and never prevented

### Scenario S2 (nominal): The save key writes the open block, then is handed back

- GIVEN a block being edited
- WHEN the reader presses the save key
- THEN the open block is written and reported through onChange before the key is handed back

### Scenario S3 (refusal): A key of another document is ignored

- GIVEN a key report that names another document
- WHEN the page posts it
- THEN nothing is done and nothing is handed back

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
