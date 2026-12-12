---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-100
uuid: 7bf83b56-a45a-48d6-94f5-ea3f95027d89
title: The web host asks the application only for files under its root, and
  never writes
description: When the web host reads, lists, finds or addresses a file, it SHALL
  ask the application only for a path under the project root, never for a
  comment file, and SHALL refuse every write, rename and delete.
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
  title: No path outside the root is asked
- id: S2
  title: A comment file is never asked
- id: S3
  title: Not found and unreadable are told apart
- id: S4
  title: Nothing is written
- id: S5
  title: A file the host has seen exists
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webFiles.ts
- src/host-web/webHost.ts
tested_in_files:
- test/embed/links.test.ts
- test/embed/rendering.test.ts
- test/host-web/webFiles.test.ts
- test/host-web/webHost.test.ts
default_owner_email: gaetan@xeberon.net
---

## The web host asks the application only for files under its root, and never writes

### Normative behavior

When the web host reads, lists, finds or addresses a file, it SHALL ask the application only for a path under the project root, never for a comment file, and SHALL refuse every write, rename and delete.

### Scenario S1 (refusal): No path outside the root is asked

- GIVEN a session that reads, lists, finds or addresses a path with .., a leading slash, a backslash or another root
- WHEN the web host handles the path
- THEN the application is never given it: a read or a list fails as not found, an address is absent, and a found path outside the root is dropped

### Scenario S2 (refusal): A comment file is never asked

- GIVEN a path that ends with .comments.json
- WHEN the web host reads, lists, finds or addresses it
- THEN the application is not asked, the file is answered as not found and is left out of every listing and search

### Scenario S3 (nominal): Not found and unreadable are told apart

- GIVEN an application that answers null for a file and rejects for another
- WHEN the host reads both
- THEN the first is not found, the second fails with the application's error, and a failure is not remembered

### Scenario S4 (refusal): Nothing is written

- GIVEN a session that asks the host to write, rename or delete
- WHEN the host handles it
- THEN it rejects with a read-only error and the application is not asked

### Scenario S5 (nominal): A file the host has seen exists

- GIVEN a document of the host, or a file a read or a listing showed
- WHEN the host is asked whether a source exists
- THEN it answers yes for the document and for the files it has seen, and no for the others

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
