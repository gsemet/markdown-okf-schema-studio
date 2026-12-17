---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-019
uuid: 2c992e4a-32ec-4a23-8b97-4cb7c9e6ca5f
title: "Markdown OKF Studio loads no file by URL"
description: "Markdown OKF Studio SHALL load no file by URL: its build fails on import.meta.url
  in the output or on a file that is neither JavaScript nor on the allowed list, and
  styles, fonts and engine code are strings inside its JavaScript."
project: markdown-okf-schema-studio
scope: embed
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EMBED-001
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: The build refuses a package that loads a file by URL
- id: S2
  title: The packed package has only JavaScript and its allowed files
- id: S3
  title: The page frame asks for images and media only
derived_by: []
implemented_in_files:
- scripts/embed-package.mjs
tested_in_files:
- test/build/embedPackageChecks.test.ts
- test/embed/package.test.ts
- test/embed/rendering.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio loads no file by URL

### Normative behavior

Markdown OKF Studio SHALL load no file by URL: its build fails on import.meta.url in the output or
on a file that is neither JavaScript nor on the allowed list, and styles, fonts and engine code are
strings inside its JavaScript.

### Scenario S1 (refusal): The build refuses a package that loads a file by URL

- GIVEN a built package that holds import.meta.url, or a file that is neither JavaScript nor one of package.json, LICENSE, THIRD-PARTY-NOTICES.md and index.d.ts
- WHEN the package build checks it
- THEN the build fails and names the file

### Scenario S2 (nominal): The packed package has only JavaScript and its allowed files

- GIVEN the packed package installed in the sample application
- WHEN its files are listed
- THEN every file is JavaScript or on the allowed list and none holds import.meta.url

### Scenario S3 (nominal): The page frame asks for images and media only

- GIVEN the full document shown under the content policy
- WHEN the frame's requests are listed
- THEN none is other than an image or media request

### Verification notes

- Method: automated tests: the package build checks (`scripts/embed-package.mjs`, run by `just package-embed`), the packed package read by `test/embed/package.test.ts` and the requests of the frame read in Chromium (`test/embed/rendering.test.ts` scenario 3).
- Criteria: each scenario above has a test or a build check that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
