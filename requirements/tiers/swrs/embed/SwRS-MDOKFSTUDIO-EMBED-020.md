---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-020
uuid: 62614584-bc1f-4b32-8c4d-ef38bc30b776
title: "Markdown OKF Studio works under a strict content policy with no CORS"
description: "When the application's page is served under a content policy without
  unsafe-eval and the assets origin sends no Access-Control header, Markdown OKF Studio
  SHALL render every engine and the images of the application's files with no policy
  violation, schema validation included."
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
relates_to:
- SwRS-MDOKFSTUDIO-EMBED-025
scenarios:
- id: S1
  title: Every engine draws under the content policy with no CORS
- id: S2
  title: The same document renders with no policy
- id: S3
  title: The schema validation runs under the content policy
derived_by: []
implemented_in_files:
- scripts/embed-package.mjs
tested_in_files:
- test/build/noAjvInBundles.test.ts
- test/embed/rendering.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio works under a strict content policy with no CORS

### Normative behavior

When the application's page is served under a content policy without unsafe-eval and the assets
origin sends no Access-Control header, Markdown OKF Studio SHALL render every engine and the images
of the application's files with no policy violation, schema validation included.

### Scenario S1 (nominal): Every engine draws under the content policy with no CORS

- GIVEN the sample application served with the desktop application's policy and an assets origin that sends no Access-Control header
- WHEN the full document is shown
- THEN every engine draws, the image comes from the other origin, and the console holds no policy violation

### Scenario S2 (nominal): The same document renders with no policy

- GIVEN the same page served with no content policy
- WHEN the document is shown
- THEN it renders the same, every engine once

### Scenario S3 (nominal): The schema validation runs under the content policy

- GIVEN a front matter validated against an OKF schema, under the policy
- WHEN the properties table is built
- THEN it shows the one error found and no "Schema validation failed to run" row, because the validator is an interpreter that compiles nothing with `new Function` or `eval`

### Verification notes

- Method: automated tests: a Chromium page built by Vite over the packed package, served by `serve.mjs` (`test/embed/rendering.test.ts` scenarios 3 and 13); the build checks, with a folder and metafiles of their own (`test/build/embedPackageChecks.test.ts`); the bundles of the extension, the web host and the render worker, which hold no input of Ajv (`test/build/noAjvInBundles.test.ts`).
- Criteria: each scenario above has a test that names it; S3 turned on when the validator stopped using `new Function`.

### Related requirements

- SwRS-MDOKFSTUDIO-EMBED-025: the build refuses an unlisted evaluation of a string as code

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
- Relates to:
  - [SwRS-MDOKFSTUDIO-EMBED-025](SwRS-MDOKFSTUDIO-EMBED-025.md): Markdown OKF Studio fails its build on an unlisted string evaluation
<!-- okf:links:end -->
