---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-214
uuid: 2c992e4a-32ec-4a23-8b97-4cb7c9e6ca5f
title: The package loads no file by URL
description: 'The embed package SHALL load no file by URL: its build SHALL fail on
  import.meta.url in the output or on a file that is neither JavaScript nor on the
  allowed list, and styles, fonts and engine code SHALL be strings inside its JavaScript.'
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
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

## The package loads no file by URL

### Normative behavior

The embed package SHALL load no file by URL: its build SHALL fail on import.meta.url in the output or on a file that is neither JavaScript nor on the allowed list, and styles, fonts and engine code SHALL be strings inside its JavaScript.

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
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
