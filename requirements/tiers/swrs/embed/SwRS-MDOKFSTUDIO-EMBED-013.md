---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-013
uuid: 1f0c3fcc-561e-4fe9-bed3-d30ce75eb24c
title: "Markdown OKF Studio hands the targets of followed links over"
description: "When the document links to a file or an external address, Markdown OKF
  Studio SHALL hand the target to the application and open nothing itself."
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

## Markdown OKF Studio hands the targets of followed links over

### Normative behavior

When the document links to a file or an external address, Markdown OKF Studio SHALL hand the target
to the application and open nothing itself.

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
- API name of the statement: onOpen receives the file or address target.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
