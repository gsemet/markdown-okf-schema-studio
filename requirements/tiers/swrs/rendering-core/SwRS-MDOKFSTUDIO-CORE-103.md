---
type: SwRS
id: SwRS-MDOKFSTUDIO-CORE-103
uuid: 77e8c7af-ccc7-4e59-8258-3bc59f610e31
title: Without a find function, an include pattern searches only the folder of
  the document
description: When the application gives no find function, the web host SHALL
  search for files by listing the folder of the document and matching the
  pattern there, and SHALL search nowhere else.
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
  title: The application's search is used when it has one
- id: S2
  title: Without a find, the document's folder is searched
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webFiles.ts
tested_in_files:
- test/host-web/webFiles.test.ts
default_owner_email: gaetan@xeberon.net
---

## Without a find function, an include pattern searches only the folder of the document

### Normative behavior

When the application gives no find function, the web host SHALL search for files by listing the folder of the document and matching the pattern there, and SHALL search nowhere else.

### Scenario S1 (nominal): The application's search is used when it has one

- GIVEN an application with a find function
- WHEN an include pattern is searched
- THEN find is given the pattern and a limit, and what it answers outside the root is dropped

### Scenario S2 (nominal): Without a find, the document's folder is searched

- GIVEN an application with no find function
- WHEN an include pattern is searched
- THEN one listing of the folder of the document is asked and filtered by the pattern, and no other folder is listed

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
