---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-204
uuid: 2999fa05-7c7e-415d-87da-cc59f485a211
title: createStudio shows the given text, loads nothing before the call and
  reports each change
description: When an application calls createStudio with a container and a
  document, the Studio SHALL show that text, SHALL load nothing before the call,
  SHALL report each change of the text it makes through onChange, and SHALL
  refuse options that are not valid.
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
  title: Importing the entry loads nothing
- id: S2
  title: createStudio shows the document
- id: S3
  title: Every change the Studio makes is reported
- id: S4
  title: Options that are not valid are refused
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/index.ts
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/loading.test.ts
- test/host-web/entry.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## createStudio shows the given text, loads nothing before the call and reports each change

### Normative behavior

When an application calls createStudio with a container and a document, the Studio SHALL show that text, SHALL load nothing before the call, SHALL report each change of the text it makes through onChange, and SHALL refuse options that are not valid.

### Scenario S1 (nominal): Importing the entry loads nothing

- GIVEN a web application that imports the Studio entry
- WHEN the module is imported and createStudio is not called
- THEN no part of the web host, no page asset and no worker is loaded or read

### Scenario S2 (nominal): createStudio shows the document

- GIVEN a container, a path, a text and the application's files
- WHEN createStudio is called
- THEN the page shows the rendered text, in the mode and theme given, and the promise resolves once it shows it

### Scenario S3 (nominal): Every change the Studio makes is reported

- GIVEN a Studio showing a document
- WHEN the reader changes the document (an edit, a checkbox, an undo or a redo)
- THEN onChange is given the whole text once per change, and is not given the text twice in a row

### Scenario S4 (refusal): Options that are not valid are refused

- GIVEN a call of createStudio with a path outside the root, a text that is no string, an unknown mode or theme, or no onChange, onOpen or files
- WHEN createStudio is called
- THEN it rejects with a TypeError that names the option, and nothing is read from the application

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
