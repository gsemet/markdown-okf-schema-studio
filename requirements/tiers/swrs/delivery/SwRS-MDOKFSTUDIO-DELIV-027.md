---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-027
uuid: e3e7bfbf-59a5-4a9c-bd49-5cbe20af8b64
title: The package name and version follow the extension
description: "Markdown OKF Studio SHALL name its embed package markdown-okf-schema-studio-embed,
  give it the version of the extension and no dependency, and ship the project licence
  and a third-party notice with one entry per bundled package."
project: markdown-okf-schema-studio
scope: delivery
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
  title: The package carries the name and the version of the extension
- id: S2
  title: The package ships its licences
derived_by: []
implemented_in_files:
- scripts/embed-package.mjs
tested_in_files:
- test/embed/package.test.ts
default_owner_email: gaetan@xeberon.net
---

## The package name and version follow the extension

### Normative behavior

Markdown OKF Studio SHALL name its embed package markdown-okf-schema-studio-embed, give it the
version of the extension and no dependency, and ship the project licence and a third-party notice
with one entry per bundled package.

### Scenario S1 (nominal): The package carries the name and the version of the extension

- GIVEN the packed package
- WHEN its package.json is read
- THEN its name is markdown-okf-schema-studio-embed, its version is the extension's, it declares no dependency and says it is experimental

### Scenario S2 (nominal): The package ships its licences

- GIVEN the packed package
- WHEN its files are listed
- THEN LICENSE and THIRD-PARTY-NOTICES.md are there, the notices holding one entry per bundled package

### Verification notes

- Method: automated tests: the package build (`scripts/embed-package.mjs`) and a test of the packed package (`test/embed/package.test.ts`).
- Criteria: each scenario above has a test or a build check that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
