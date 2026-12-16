---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-015
uuid: 11be02fb-2adf-45ee-b980-141cbf2f746a
title: The host accepts a warning banner close with a bounded key only
description: When the host receives the close of a warning banner, the host
  SHALL accept it only if its key has at most 32 characters, made of lower-case
  letters and digits, a hyphen and eight hexadecimal digits.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-004
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
scenarios:
- id: S1
  title: Valid key
- id: S2
  title: Invalid key
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host accepts a warning banner close with a bounded key only

### Normative behavior

When the host receives the close of a warning banner, the host SHALL accept it only if its key has at most
32 characters, made of lower-case letters and digits, a hyphen and eight hexadecimal digits.

### Scenario S1 (nominal): Valid key

- GIVEN a previewWarningBannerClosed message with key abc12-0123abcd
- WHEN it is checked
- THEN it is accepted

### Scenario S2 (refusal): Invalid key

| Input | Outcome |
| --- | --- |
| a key of 33 characters | refused |
| a key without the hyphen | refused |
| a key with upper-case letters | refused |

A refused message is ignored without a visible change (see SwRS-MDOKFSTUDIO-TRUST-011).

### Verification notes

- Method: Unit test test/core/protocol/pageToHost.test.ts (CR 050: the warning banner messages are registered with a bounded key) covers the valid key and the invalid keys.
- Criteria: The key matches ^[0-9a-z]+-[0-9a-f]{8}$ and has at most 32 characters.
- Criteria: The message is previewWarningBannerClosed.

### Related requirements

- SwRS-MDOKFSTUDIO-MYST-019: the banner close sends the key of its warning set

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-004](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-004.md): A writer sees only checked, current page and host messages applied
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
<!-- okf:links:end -->
