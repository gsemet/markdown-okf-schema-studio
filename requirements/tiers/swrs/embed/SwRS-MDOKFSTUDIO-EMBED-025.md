---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-025
uuid: 1f479524-76a9-4401-b724-c6b5d9ec59cb
title: Markdown OKF Studio fails its build on an unlisted string evaluation
description: When a bundled input of the host or of the render worker evaluates
  a string as code without being listed, Markdown OKF Studio SHALL fail its
  build.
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
- SwRS-MDOKFSTUDIO-EMBED-020
scenarios:
- id: S1
  title: The build refuses an unlisted evaluation of a string as code
derived_by: []
implemented_in_files:
- scripts/embed-package.mjs
tested_in_files:
- test/build/embedPackageChecks.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio fails its build on an unlisted string evaluation

### Normative behavior

When a bundled input of the host or of the render worker evaluates a string as code without being listed, Markdown OKF Studio SHALL fail its build.

### Scenario S1 (boundary): The build refuses an unlisted evaluation of a string as code

- GIVEN a package build whose host bundle or render worker holds an input (of `src/` or of `node_modules/`) that calls `eval(`, `new Function` or `Function(`
- WHEN the build checks run
- THEN the build fails with one line per unlisted hit, per count that differs from `scripts/embed-eval-allowlist.json`, and per entry that matches nothing, and no file of the schema validation path can be listed

### Verification notes

- Method: test/build/embedPackageChecks.test.ts feeds the build check bundled inputs that evaluate a string as code, listed and unlisted.
- Criteria: a bundled input that evaluates a string as code and is not on the allowed list makes the build fail.

### Related requirements

- SwRS-MDOKFSTUDIO-EMBED-020: the package works under a strict content policy with no CORS

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
- Relates to:
  - [SwRS-MDOKFSTUDIO-EMBED-020](SwRS-MDOKFSTUDIO-EMBED-020.md): Markdown OKF Studio works under a strict content policy with no CORS
<!-- okf:links:end -->
