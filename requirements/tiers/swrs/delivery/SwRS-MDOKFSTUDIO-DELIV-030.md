---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-030
uuid: 6e3e8b10-abbc-4936-99e1-8e8d82fd4248
title: The extension is built from pinned, official dependencies
description: "Markdown OKF Studio SHALL pin Node.js 24 in its .nvmrc file, resolve
  every package of its lock file over https from the official npm registry with no
  credential, and depend on @plantuml/core at one exact version."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
depends_on: []
scenarios:
- id: S1
  title: Node.js pin
- id: S2
  title: Official registry
- id: S3
  title: Exact engine version
- id: S4
  title: Contract broken
annotation_exemption: true
exemption_reason: "Declarative: the Node version file. No implementation marker is
  possible."
derived_by: []
implemented_in_files: []
tested_in_files:
- test/security/package-contract.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The extension is built from pinned, official dependencies

### Normative behavior

Markdown OKF Studio SHALL pin Node.js 24 in its .nvmrc file, resolve every package of its lock file
over https from the official npm registry with no credential, and depend on @plantuml/core at one
exact version.

### Scenario S1 (nominal): Node.js pin

- GIVEN the file .nvmrc
- WHEN it is read
- THEN it holds 24

### Scenario S2 (nominal): Official registry

- GIVEN every resolved address of the lock file
- WHEN they are parsed
- THEN each is https, on registry.npmjs.org, with no user name and no password
- GIVEN the text of the lock file
- WHEN it is searched for _authToken or a password
- THEN nothing matches

### Scenario S3 (boundary): Exact engine version

- GIVEN the dependencies of the manifest
- WHEN @plantuml/core is read
- THEN its value is three numbers separated by dots, now 1.2026.10, with no range prefix
- GIVEN the pinned version
- WHEN it is compared with 1.2026.6
- THEN it is not older, because earlier versions are licensed under the GPL

### Scenario S4 (refusal): Contract broken

| Input | Outcome |
| --- | --- |
| an .nvmrc that holds 22 | the package contract test fails |
| a dependency on @plantuml/core written with a caret | the package contract test fails |

### Verification notes

- Method: Unit test test/security/package-contract.test.ts (pins Node 24 and keeps the lockfile on the official npm registry; the built-in PlantUML engine ships pinned and the JAR is an explicit opt-in setting; the pin contract fails for an .nvmrc that holds 22, a caret on the engine and an engine older than 1.2026.6) covers the Node.js pin, the registry and credentials check and the exact engine version.
- Criteria: The trimmed content of .nvmrc is 24. The lock file lists at least one resolved address and all of them pass. The engine value is one exact version of three dot-separated numbers, 1.2026.6 or later; the pin exists because versions before 1.2026.6 carry a copyleft licence and the engine internals still change between releases.
- Statement before the rewrite, kept for its details: The repository SHALL pin Node.js 24 in its .nvmrc file, resolve every package of its lock file over https from registry.npmjs.org with no user name, password or token, and depend on @plantuml/core at one exact version, 1.2026.6 or later, and not at a range.

### Known issues

- Known issue: An engine upgrade can change the drawing output; only the visual campaign would show it.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-007: the useJar setting chooses the PlantUML engine

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-006.md): A maintainer builds the extension from pinned dependencies
<!-- okf:links:end -->
