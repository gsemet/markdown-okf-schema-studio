---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-041
uuid: be6f75e8-70c3-40f4-b201-04c378156c7e
title: The CFM specification pages carry a social card
description: When a maintainer builds the Pages site, Markdown OKF Studio SHALL
  give each page of the Collaborative Flavored Markdown specification its title,
  description and a 1200 by 630 picture of a commented passage for sharing.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-004
scenarios:
- id: S1
  title: The page carries a social card
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/cfmSpec.ts
tested_in_files:
- test/site/cfmSpec.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The CFM specification pages carry a social card

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL give each page of the Collaborative Flavored Markdown specification its title, description and a 1200 by 630 picture of a commented passage for sharing.

### Scenario S1 (nominal): The page carries a social card

- GIVEN the CFM page
- WHEN the Pages site is built
- THEN the page head carries the Open Graph and Twitter tags of the card og/cfm.png, and the card shows the commented Markdown of the first example beside its rendering

### Verification notes

<!-- Name the verification method, evidence, and boundaries. Do not claim
     coverage until implementation and test markers exist. -->

- Method: test
- Criteria: the scenarios above pass in the tests that carry their markers

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-004](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-004.md): A tool author learns the Studio's Markdown from its specification
<!-- okf:links:end -->
