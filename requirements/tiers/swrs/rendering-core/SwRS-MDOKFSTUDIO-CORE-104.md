---
type: SwRS
id: SwRS-MDOKFSTUDIO-CORE-104
uuid: 55bc879f-2e96-4b36-8a21-689682fcefd7
title: Copy and paste go through the application's clipboard, and a refusal is
  shown
description: When the page copies or pastes text, the web host SHALL use the
  clipboard of the browser, and SHALL answer the page that the copy failed when
  the clipboard refuses.
project: markdown-okf-schema-studio
scope: rendering-core
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: Copy and paste use the browser clipboard
- id: S2
  title: A refused clipboard is told to the page
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webUi.ts
tested_in_files:
- test/embed/editing.test.ts
- test/host-web/hostBridgeInChromium.test.ts
- test/host-web/webUi.test.ts
default_owner_email: gaetan@xeberon.net
---

## Copy and paste go through the application's clipboard, and a refusal is shown

### Normative behavior

When the page copies or pastes text, the web host SHALL use the clipboard of the browser, and SHALL answer the page that the copy failed when the clipboard refuses.

### Scenario S1 (nominal): Copy and paste use the browser clipboard

- GIVEN a page that copies a text, or pastes
- WHEN the host handles it
- THEN the text is written to, or read from, the clipboard of the browser

### Scenario S2 (failure): A refused clipboard is told to the page

- GIVEN a clipboard that refuses
- WHEN the page asks to copy
- THEN the host answers the page that the copy failed and writes nothing

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
