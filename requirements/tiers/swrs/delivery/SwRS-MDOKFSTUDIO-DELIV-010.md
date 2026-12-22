---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-010
uuid: 8ff29f73-7b4e-4f45-b937-6b3637980e5b
title: The site requirements viewer keeps retired requirements behind History
description: "When a requirement is superseded, deprecated or archived, Markdown OKF
  Studio SHALL list it on the page of its parent with a link to its replacement, hide
  it until the History button is on, and write no page for it."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-003
scenarios:
- id: S1
  title: Retired behaviour
- id: S2
  title: History off
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsSite/frame.ts
tested_in_files:
- test/site/requirementsSite/chunks.test.ts
- test/site/requirementsSite/frame.test.ts
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site requirements viewer keeps retired requirements behind History

### Normative behavior

When a requirement is superseded, deprecated or archived, Markdown OKF Studio SHALL list it on the
page of its parent with a link to its replacement, hide it until the History button is on, and write
no page for it.

### Scenario S1 (nominal): Retired behaviour

- GIVEN a SwRS superseded by an active one
- WHEN the use case page is written
- THEN the row of the retired SwRS names "superseded by" with a link to its replacement showing the replacement full ID, carries the retired class and has no page of its own

### Scenario S2 (refusal): History off

- GIVEN a page with retired rows
- WHEN the History box is not checked
- THEN the stylesheet hides the rows of the retired class and a checked box shows them

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "a retired behaviour is a row of
  its use case that says superseded by, links the full ID of its replacement and has no page of its own" in
  test/site/requirementsSite/chunks.test.ts. S2: "History shows the retired requirements and the search lists
  a retired ID only then" in test/site/siteLayout.browser.test.ts; "the header holds the History box and
  button and the Search button, and the page the search box and its controls" in
  test/site/requirementsSite/frame.test.ts.
- Criteria: A retired behaviour has no page of its own, its row names the requirement that supersedes it with
  a link to its full ID, and History shows the retired requirements, which the search lists only then.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
