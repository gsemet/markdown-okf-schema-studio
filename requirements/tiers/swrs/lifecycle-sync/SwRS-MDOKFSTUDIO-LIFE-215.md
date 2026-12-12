---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-215
uuid: 62614584-bc1f-4b32-8c4d-ef38bc30b776
title: The package works under the desktop application's content policy with no
  CORS
description: When the application's page is served under a content policy
  without unsafe-eval and the assets origin sends no Access-Control header, the
  embed package SHALL render every engine and the images of the application's
  files with no policy violation other than the known schema validator.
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
  title: Every engine draws under the content policy with no CORS
- id: S2
  title: The same document renders with no policy
- id: S3
  title: 'Known issue: the schema validator evaluates a string as JavaScript'
derived_by: []
implemented_in_files:
- scripts/embed-package.mjs
tested_in_files:
- test/embed/rendering.test.ts
default_owner_email: gaetan@xeberon.net
---

## The package works under the desktop application's content policy with no CORS

### Normative behavior

When the application's page is served under a content policy without unsafe-eval and the assets origin sends no Access-Control header, the embed package SHALL render every engine and the images of the application's files with no policy violation other than the known schema validator.

### Scenario S1 (nominal): Every engine draws under the content policy with no CORS

- GIVEN the sample application served with the desktop application's policy and an assets origin that sends no Access-Control header
- WHEN the full document is shown
- THEN every engine draws, the image comes from the other origin, and the console holds no policy violation other than the known schema validator

### Scenario S2 (nominal): The same document renders with no policy

- GIVEN the same page served with no content policy
- WHEN the document is shown
- THEN it renders the same, every engine once

### Scenario S3 (boundary): Known issue: the schema validator evaluates a string as JavaScript

- GIVEN a front matter validated against an OKF schema, under the policy
- WHEN the properties table is built
- THEN Known issue: it shows that the validation failed to run, because the validator compiles with new Function; the badge still counts the errors found

### Verification notes

- Method: automated tests: a Chromium page built by Vite over the packed package, served by `serve.mjs` (`test/embed/rendering.test.ts` scenarios 3 and 13).
- Criteria: each scenario above has a scenario of the sample proof that names it; the known issue is a `todo` test that reports it without failing the job.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
