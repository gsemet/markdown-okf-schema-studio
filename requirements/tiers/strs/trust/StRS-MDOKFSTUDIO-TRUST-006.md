---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-006
uuid: 990ec609-5092-4d66-ad24-ba2bfa037350
title: A maintainer builds the extension from pinned dependencies
description: When a maintainer installs, builds and packages the extension,
  Markdown OKF Studio SHALL be built from pinned, official dependencies and keep
  in its package the bundles the preview loads.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Install and package from pinned dependencies
user_need: A maintainer needs to install on the pinned Node.js version from the
  official registry and to package the extension with the bundles the preview
  loads, so that what ships is what was built from pinned dependencies.
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-014
- SwRS-MDOKFSTUDIO-DELIV-015
- SwRS-MDOKFSTUDIO-DELIV-030
- SwRS-MDOKFSTUDIO-DELIV-031
- SwRS-MDOKFSTUDIO-DELIV-032
- SwRS-MDOKFSTUDIO-DELIV-033
- SwRS-MDOKFSTUDIO-DELIV-034
- SwRS-MDOKFSTUDIO-DELIV-046
- SwRS-MDOKFSTUDIO-DELIV-050
- SwRS-MDOKFSTUDIO-DELIV-051
- SwRS-MDOKFSTUDIO-DELIV-052
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/security/installAndPackage.test.ts
accepted_in_files:
- test/security/installAndPackage.test.ts
---

## A maintainer builds the extension from pinned dependencies

### Normative behavior

When a maintainer installs, builds and packages the extension, Markdown OKF Studio SHALL be built
from pinned, official dependencies and keep in its package the bundles the preview loads.

### Preserved stakeholder intent

A maintainer needs to install on the pinned Node.js version from the official registry and to
package the extension with the bundles the preview loads, so that what ships is what was built from
pinned dependencies.

### Rationale and constraints

- The built-in PlantUML engine is an exact dependency version because earlier versions carry a copyleft licence.
- The built-in PlantUML engine and the page runtime are files of the bundle folder, not inline code.
- The package keeps the folder out/bundle, with the built-in engine bundle and its licence, and leaves out only build leftovers (SwRS-MDOKFSTUDIO-DELIV-031); the pinned dependencies are SwRS-MDOKFSTUDIO-DELIV-030.
- SwRS-MDOKFSTUDIO-DELIV-015 (the requirements lint parses every use case diagram) and SwRS-MDOKFSTUDIO-DELIV-014 (the Pages site draws each diagram) derive from this need as the maintainer's build-time checks of the bundle; they are not a step of the install and package path, so no path cites them.

### Use case diagram

```mermaid
flowchart LR
    M[Maintainer] -->|installs on the pinned Node.js| N[Official registry]
    N --> B[Build from pinned dependencies]
    B -->|packages| K[Extension package]
    K --> O[Bundles the preview loads]
```

### Main paths

#### Path S1: Install and package from pinned dependencies

1. A maintainer installs the Studio on the pinned Node.js version
   - SwRS-MDOKFSTUDIO-DELIV-030: Node.js 24 is pinned, the lock file resolves from the official registry and the built-in PlantUML engine has one exact version
2. The Studio is built from pinned, official dependencies
   - SwRS-MDOKFSTUDIO-DELIV-031: the package keeps out/bundle, with the engine bundle and its licence, and leaves out only build leftovers
3. The package holds the bundles the preview loads

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-014](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-014.md): The site requirements viewer shows the use case diagram of a StRS
  - [SwRS-MDOKFSTUDIO-DELIV-015](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-015.md): The requirements lint parses every use case diagram
  - [SwRS-MDOKFSTUDIO-DELIV-030](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-030.md): The extension is built from pinned, official dependencies
  - [SwRS-MDOKFSTUDIO-DELIV-031](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-031.md): The package keeps the built-in engine bundle in the VSIX
  - [SwRS-MDOKFSTUDIO-DELIV-032](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-032.md): The package step refuses a VSIX that holds a secret
  - [SwRS-MDOKFSTUDIO-DELIV-033](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-033.md): The security scan runs the pinned gitleaks on the files and the VSIX
  - [SwRS-MDOKFSTUDIO-DELIV-034](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-034.md): The package step refuses a VSIX entry that is not on the allowlist
  - [SwRS-MDOKFSTUDIO-DELIV-046](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-046.md): The repository check refuses an unallowed detect-secrets finding
  - [SwRS-MDOKFSTUDIO-DELIV-050](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-050.md): Git ignores a local environment file in every folder
  - [SwRS-MDOKFSTUDIO-DELIV-051](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-051.md): Git shows a change to a vendored pin as a text diff
  - [SwRS-MDOKFSTUDIO-DELIV-052](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-052.md): The audit covers every shipped npm package
<!-- okf:links:end -->
