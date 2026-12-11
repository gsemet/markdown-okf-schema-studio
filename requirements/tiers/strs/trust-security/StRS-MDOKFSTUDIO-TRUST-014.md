---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-014
uuid: 990ec609-5092-4d66-ad24-ba2bfa037350
title: The extension is built from pinned dependencies and ships what it loads
description: When a maintainer installs, builds and packages the Studio, the
  Studio SHALL be built from pinned, official dependencies and keep in its
  package the bundles the preview loads.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Install and package from pinned dependencies
user_need: As a maintainer, I install on the pinned Node.js version from the
  official registry, and when I package the Studio the bundles the preview loads
  are in the package.
derived_by:
- SwRS-MDOKFSTUDIO-CORE-087
- SwRS-MDOKFSTUDIO-CORE-090
- SwRS-MDOKFSTUDIO-TRUST-075
- SwRS-MDOKFSTUDIO-TRUST-092
- SwRS-MDOKFSTUDIO-TRUST-093
- SwRS-MDOKFSTUDIO-TRUST-094
- SwRS-MDOKFSTUDIO-TRUST-095
default_owner_email: gaetan@xeberon.net
---

## The extension is built from pinned dependencies and ships what it loads

### Normative behavior

When a maintainer installs, builds and packages the Studio, the Studio SHALL be built from pinned, official dependencies and keep in its package the bundles the preview loads.

### Preserved stakeholder intent

As a maintainer, I install on the pinned Node.js version from the official registry, and when I package the Studio the bundles the preview loads are in the package.

### Rationale and constraints

- The built-in PlantUML engine is an exact dependency version because earlier versions carry a copyleft licence.
- The built-in PlantUML engine and the page runtime are files of the bundle folder, not inline code.
- The package keeps the folder out/bundle, with the built-in engine bundle and its licence, and leaves out only build leftovers (SwRS-MDOKFSTUDIO-TRUST-092); the pinned dependencies are SwRS-MDOKFSTUDIO-TRUST-075.
- SwRS-MDOKFSTUDIO-CORE-090 (the requirements lint parses every use case diagram) and SwRS-MDOKFSTUDIO-CORE-087 (the Pages site draws each diagram) derive from this need as the maintainer's build-time checks of the bundle; they are not a step of the install and package path, so no path cites them.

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
   - SwRS-MDOKFSTUDIO-TRUST-075: Node.js 24 is pinned, the lock file resolves from the official registry and the built-in PlantUML engine has one exact version
2. The Studio is built from pinned, official dependencies
   - SwRS-MDOKFSTUDIO-TRUST-092: the package keeps out/bundle, with the engine bundle and its licence, and leaves out only build leftovers
3. The package holds the bundles the preview loads

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-CORE-087](../../swrs/rendering-core/SwRS-MDOKFSTUDIO-CORE-087.md): The site requirements viewer shows the use case diagram of a StRS
  - [SwRS-MDOKFSTUDIO-CORE-090](../../swrs/rendering-core/SwRS-MDOKFSTUDIO-CORE-090.md): The requirements lint parses every use case diagram
  - [SwRS-MDOKFSTUDIO-TRUST-075](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-075.md): The extension is built from pinned, official dependencies
  - [SwRS-MDOKFSTUDIO-TRUST-092](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-092.md): The package keeps the built-in engine bundle in the VSIX
  - [SwRS-MDOKFSTUDIO-TRUST-093](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-093.md): The package step refuses a VSIX that holds a secret
  - [SwRS-MDOKFSTUDIO-TRUST-094](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-094.md): The security scan runs the pinned gitleaks on the committed files and the packaged extension
  - [SwRS-MDOKFSTUDIO-TRUST-095](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-095.md): The package step refuses a VSIX entry that is not on the allowlist
<!-- okf:links:end -->
