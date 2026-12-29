---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-007
uuid: 55b9b832-e250-4bbe-89f9-b6241bb721c0
title: A writer's text stays local, with no data collected or sent
description: Markdown OKF Studio SHALL collect no data and make no network call
  of its own.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-17T22:30:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-17T22:30:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Read a document with no network call of the extension
user_need: A writer needs the extension to collect no data and make no network
  call of its own, so that what the writer writes stays on the machine.
derived_by:
- SwRS-MDOKFSTUDIO-TRUST-021
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/trust.test.ts
accepted_in_files:
- test/integration/acceptance/trust-security.vsix.acceptance.ts
---

## A writer's text stays local, with no data collected or sent

### Normative behavior

Markdown OKF Studio SHALL collect no data and make no network call of its own.

### Preserved stakeholder intent

A writer needs the extension to collect no data and make no network call of its own, so that what the writer writes stays on the machine.

### Rationale and constraints

- The wording was approved by the owner on 2026-12-11 (the date is recorded; the time of day is not).
- The code the extension runs outside the preview page is held to it by the build check of SwRS-MDOKFSTUDIO-TRUST-021; the preview page is bounded by its Content Security Policy.
- The opt-in external PlantUML starts a program on the writer's machine; what that program does is decided by PlantUML (SECURITY.md, "Privacy").

### Use case diagram

```mermaid
flowchart LR
    U[Writer] -->|writes and previews| E[Extension]
    E --> L[Everything stays on the machine]
    E -.->|no data collected, no network call of its own| X[Outside world]
```

### Main paths

#### Path S1: Read a document with no network call of the extension

1. A writer installs the Studio and opens a document in the preview
   - SwRS-MDOKFSTUDIO-TRUST-021: the code the extension ships outside the preview page loads no network module and calls no network API
2. The extension makes no network call of its own

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TRUST-021](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-021.md): The shipped code outside the preview page uses no network
<!-- okf:links:end -->
