---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-040
uuid: 9a675d2c-0961-4772-a2c8-0793bdfd2f1a
title: The CFM specification shows each example beside its rendering
description: When a maintainer builds the Pages site, Markdown OKF Studio SHALL
  show each example of the specification as its Markdown beside a capture of the
  real Studio page, and stop the build when an example cannot be displayed.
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
  title: Each example is shown beside its rendering
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/cfmCapture.ts
tested_in_files:
- test/site/cfmSpec.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The CFM specification shows each example beside its rendering

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL show each example of the specification as its Markdown beside a capture of the real Studio page, and stop the build when an example cannot be displayed.

### Scenario S1 (nominal): Each example is shown beside its rendering

- GIVEN an example of the specification
- WHEN the site is built
- THEN the page shows the example's Markdown beside a picture of the Studio displaying it, taken in Chromium in the Cream theme with its diagrams drawn, and the build stops, naming the example, when a diagram cannot be drawn, an image is broken, a thread has no highlight or does not open, the element of a diagram a thread names has no highlight, a frames example draws another number of frames than stated, or the page shows a warning that is not its subject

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
