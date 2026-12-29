---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-005
uuid: 8ed6bc89-a9fe-4588-a922-17ff65bf8a69
title: A reader sees text and an icon that speak of the product
description: When a reader reads a text of the preview or looks for the
  extension in the Extensions view, Markdown OKF Studio SHALL speak of the
  product, never name its internal build tool, and show its own icon.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Read a text of the preview
- id: S2
  title: Find the Studio in the Extensions view
user_need: A reader needs messages that speak of the preview, not of the tools
  that built it, and the own icon of the product in the Extensions view, so that
  the Studio is recognised there.
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-029
- SwRS-MDOKFSTUDIO-TRUST-014
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/security/installAndPackage.test.ts
- test/walks/trust.test.ts
accepted_in_files:
- test/integration/acceptance/trust-security.vsix.acceptance.ts
---

## A reader sees text and an icon that speak of the product

### Normative behavior

When a reader reads a text of the preview or looks for the extension in the Extensions view,
Markdown OKF Studio SHALL speak of the product, never name its internal build tool, and show its own
icon.

### Preserved stakeholder intent

A reader needs messages that speak of the preview, not of the tools that built it, and the own icon
of the product in the Extensions view, so that the Studio is recognised there.

### Rationale and constraints

- The opt-in behaviour of the Studio, which leaves the built-in Markdown preview untouched, is specified in the lifecycle-sync scope.
- Messages to the reader speak of the preview and the Studio, not of the build tool, and the package shows one icon: images/logo.png, a 256 by 256 pixel PNG (SwRS-MDOKFSTUDIO-DELIV-029).

### Use case diagram

```mermaid
flowchart LR
    R[Reader] -->|reads| M[Messages of the preview]
    R -->|looks at| X[Extensions view]
    M --> S[Speak of the product, never of the build tool]
    X --> I[The Studio own icon]
```

### Main paths

#### Path S1: Read a text of the preview

1. The Studio shows a text to the reader
   - SwRS-MDOKFSTUDIO-TRUST-014: the text never mentions the build tool
2. The reader reads a text that speaks of the preview

#### Path S2: Find the Studio in the Extensions view

1. The Studio appears in the Extensions view
   - SwRS-MDOKFSTUDIO-DELIV-029: the package declares its 256 pixel PNG icon
2. The reader recognises the Studio by its own icon

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-029](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-029.md): The package declares its PNG icon
  - [SwRS-MDOKFSTUDIO-TRUST-014](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-014.md): Visible text speaks of the product, not of its build tool
<!-- okf:links:end -->
