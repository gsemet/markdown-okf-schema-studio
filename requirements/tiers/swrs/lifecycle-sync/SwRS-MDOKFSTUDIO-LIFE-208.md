---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-208
uuid: 1f0c3fcc-561e-4fe9-bed3-d30ce75eb24c
title: A file or URL the page opens is handed to the application
description: When the document links to a file or an external address, the
  Studio SHALL hand the target to the application through onOpen and SHALL open
  nothing itself.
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
  title: A link to a file is handed to the application
- id: S2
  title: A link to an address is handed to the application
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webHost.ts
tested_in_files:
- test/embed/links.test.ts
- test/host-web/hostBridgeInChromium.test.ts
- test/host-web/webHost.test.ts
default_owner_email: gaetan@xeberon.net
---

## A file or URL the page opens is handed to the application

### Normative behavior

When the document links to a file or an external address, the Studio SHALL hand the target to the application through onOpen and SHALL open nothing itself.

### Scenario S1 (nominal): A link to a file is handed to the application

- GIVEN a document that links to a file below the project root, with a line
- WHEN the reader follows the link
- THEN onOpen is given the path relative to the root and the line, and nothing else opens

### Scenario S2 (nominal): A link to an address is handed to the application

- GIVEN a document that links to an external address
- WHEN the reader follows the link
- THEN onOpen is given the address

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
