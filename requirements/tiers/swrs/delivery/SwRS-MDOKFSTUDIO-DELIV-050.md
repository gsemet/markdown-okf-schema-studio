---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-050
uuid: 5a83ac4a-f20e-4fce-9671-b7559b0a4f42
title: Git ignores a local environment file in every folder
description: While a local environment file sits in any folder of the
  repository, Markdown OKF Studio SHALL have git ignore it, so that it is not
  committed by accident.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
scenarios:
- id: S1
  title: Environment files are ignored
- id: S2
  title: An example file is not ignored
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/security/environmentIgnore.markers.ts
tested_in_files:
- test/build/repositoryFiles.test.ts
default_owner_email: gaetan@xeberon.net
---

## Git ignores a local environment file in every folder

### Normative behavior

While a local environment file sits in any folder of the repository, Markdown OKF Studio SHALL have git ignore it, so that it is not committed by accident.

### Scenario S1 (nominal): Environment files are ignored

- GIVEN the ignore rules of the repository
- WHEN git is asked about .env and .env.local, at the root and in examples/embed-vite/
- THEN it ignores each of them

### Scenario S2 (boundary): An example file is not ignored

- GIVEN the same rules
- WHEN git is asked about a file named example.env
- THEN it does not ignore it, so that an example file can be committed under that name

### Verification notes

- Method: test/build/repositoryFiles.test.ts copies the .gitignore files of the repository into a temporary repository and runs git check-ignore there, with no configuration and no exclude file of the machine (S1, S2).
- Criteria: git ignores the files of S1 and not the file of S2.
- The justfile loads .env, which can hold secrets. A .env file is also left out of the VSIX (SwRS-MDOKFSTUDIO-DELIV-031).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-006.md): A maintainer builds the extension from pinned dependencies
<!-- okf:links:end -->
