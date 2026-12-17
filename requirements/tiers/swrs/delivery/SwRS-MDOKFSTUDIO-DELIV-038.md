---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-038
uuid: aa343b43-d9d1-4ea5-80a8-f7ae9523a0f8
title: Every example of the CFM specification gives its stated result
description: When the tests run, Markdown OKF Studio SHALL render every numbered
  example of the latest version of the Collaborative Flavored Markdown
  specification to the result the specification states, and display it in the
  real Studio page.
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
  title: Every example gives its stated result
- id: S2
  title: A rendering that differs from its stated result fails
- id: S3
  title: An example without a stated result, or the reverse, fails
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/cfmSource.ts
tested_in_files:
- test/core/render/cfmSpecExamples.test.ts
default_owner_email: gaetan@xeberon.net
---

## Every example of the CFM specification gives its stated result

### Normative behavior

When the tests run, Markdown OKF Studio SHALL render every numbered example of the latest version of the Collaborative Flavored Markdown specification to the result the specification states, and display it in the real Studio page.

### Scenario S1 (nominal): Every example gives its stated result

- GIVEN the specification of the latest version, with its numbered examples and the expected result of each in a data file
- WHEN the tests run
- THEN each example is rendered by the Studio pipeline and gives the result stated for it (highlights, thread messages, elements and diagnostics), and no example raises an unexpected diagnostic

### Scenario S2 (failure): A rendering that differs from its stated result fails

- GIVEN an example whose rendering no longer gives the stated result
- WHEN the tests run
- THEN the test fails and names the example, the difference and the two ways out: fix the rendering, or change the example, its stated result and the version in the same pull request

### Scenario S3 (boundary): An example without a stated result, or the reverse, fails

- GIVEN an example added to the specification with no stated result, or a stated result with no example
- WHEN the tests run
- THEN the test fails and names the example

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
