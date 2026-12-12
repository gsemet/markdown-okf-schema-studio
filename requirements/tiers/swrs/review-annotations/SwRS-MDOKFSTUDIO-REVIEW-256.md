---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-256
uuid: 664e5abb-4134-4401-b864-3e6e95285639
title: The web host never reads review threads and names the comment author
description: When the web host runs, it SHALL read no comment file and answer
  none from the application, and SHALL name the author of a comment from the
  user name the application gave, or Anonymous.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: The comment file is never read or listed
- id: S2
  title: The comment author is the user name or Anonymous
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webFiles.ts
- src/host-web/webHost.ts
tested_in_files:
- test/embed/rendering.test.ts
- test/host-web/webFiles.test.ts
- test/host-web/webHost.test.ts
default_owner_email: gaetan@xeberon.net
---

## The web host never reads review threads and names the comment author

### Normative behavior

When the web host runs, it SHALL read no comment file and answer none from the application, and SHALL name the author of a comment from the user name the application gave, or Anonymous.

### Scenario S1 (refusal): The comment file is never read or listed

- GIVEN a document with a .comments.json beside it in the application
- WHEN the Studio shows the document
- THEN the application is not asked for that file, and no thread is read from it

### Scenario S2 (nominal): The comment author is the user name or Anonymous

- GIVEN a Studio created with a user name, or with none
- WHEN the host names the author of a comment
- THEN it is the user name, and Anonymous when there is none

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
