---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-015
uuid: 55b9b832-e250-4bbe-89f9-b6241bb721c0
title: The extension collects no data and makes no network call of its own
description: The extension SHALL collect no data and make no network call of its
  own.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-11T00:00:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-11T00:00:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Read a document with no network call of the extension
user_need: As a user, I rely on the extension to collect no data and make no
  network call of its own, so that what I write stays on my machine.
derived_by:
- SwRS-MDOKFSTUDIO-TRUST-103
default_owner_email: gaetan@xeberon.net
---

## The extension collects no data and makes no network call of its own

### Normative behavior

The extension SHALL collect no data and make no network call of its own.

### Preserved stakeholder intent

As a user, I rely on the extension to collect no data and make no network call of its own, so that what I write stays on my machine.

### Rationale and constraints

- The wording was approved by the owner on 2026-12-11 (the date is recorded; the time of day is not).
- The code the extension runs outside the preview page is held to it by the build check of SwRS-MDOKFSTUDIO-TRUST-103; the preview page is bounded by its Content Security Policy.
- The opt-in external PlantUML starts a program on the user's machine; what that program does is decided by PlantUML (SECURITY.md, "Privacy").

### Main paths

#### Path S1: Read a document with no network call of the extension

1. A user installs the Studio and opens a document in the preview
   - SwRS-MDOKFSTUDIO-TRUST-103: the code the extension ships outside the preview page loads no network module and calls no network API
2. The extension makes no network call of its own

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TRUST-103](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-103.md): The code the extension ships outside the preview page loads no network module and calls no network API
<!-- okf:links:end -->
