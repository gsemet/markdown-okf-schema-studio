---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-215
uuid: 62614584-bc1f-4b32-8c4d-ef38bc30b776
title: The package works under the desktop application's content policy with no
  CORS
description: When the application's page is served under a content policy
  without unsafe-eval and the assets origin sends no Access-Control header, the
  embed package SHALL render every engine and the images of the application's
  files with no policy violation, the frontmatter schema validation included,
  and the package SHALL fail its build when a bundled input of the host or of
  the render worker evaluates a string as code without being listed.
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
  title: The schema validation runs under the content policy
- id: S4
  title: The build refuses an unlisted evaluation of a string as code
derived_by: []
implemented_in_files:
- scripts/embed-package.mjs
tested_in_files:
- test/build/embedPackageChecks.test.ts
- test/build/noAjvInBundles.test.ts
- test/embed/rendering.test.ts
default_owner_email: gaetan@xeberon.net
---

## The package works under the desktop application's content policy with no CORS

### Normative behavior

When the application's page is served under a content policy without unsafe-eval and the assets origin sends no Access-Control header, the embed package SHALL render every engine and the images of the application's files with no policy violation, the frontmatter schema validation included, and the package SHALL fail its build when a bundled input of the host or of the render worker evaluates a string as code without being listed.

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

### Scenario S4 (boundary): The build refuses an unlisted evaluation of a string as code

- GIVEN a package build whose host bundle or render worker holds an input (of `src/` or of `node_modules/`) that calls `eval(`, `new Function` or `Function(`
- WHEN the build checks run
- THEN the build fails with one line per unlisted hit, per count that differs from `scripts/embed-eval-allowlist.json`, and per entry that matches nothing, and no file of the schema validation path can be listed

### Verification notes

- Method: automated tests: a Chromium page built by Vite over the packed package, served by `serve.mjs` (`test/embed/rendering.test.ts` scenarios 3 and 13); the build checks, with a folder and metafiles of their own (`test/build/embedPackageChecks.test.ts`); the bundles of the extension, the web host and the render worker, which hold no input of Ajv (`test/build/noAjvInBundles.test.ts`).
- Criteria: each scenario above has a test that names it; S3 turned on when the validator stopped using `new Function`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
