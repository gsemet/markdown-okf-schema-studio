---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-039
uuid: a9558998-6f93-481e-ab43-9da6df8ad41d
title: The CFM specification is published as pages with Markdown twins
description: When a maintainer builds the Pages site, Markdown OKF Studio SHALL
  write the specification of every version as an HTML page and as its Markdown
  source, byte for byte, with the latest version at the fixed address cfm/.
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
  title: The pages and their twins are written
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/cfmSpec.ts
tested_in_files:
- test/site/cfmSpec.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The CFM specification is published as pages with Markdown twins

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL write the specification of every version as an HTML page and as its Markdown source, byte for byte, with the latest version at the fixed address cfm/.

### Scenario S1 (nominal): The pages and their twins are written

- GIVEN a specification with versions in docs/cfm/
- WHEN the Pages site is built
- THEN cfm/ and cfm/<version>/ each hold an HTML page, its Markdown twin equal to the source byte for byte, and the folders files/ and _schema/; the page links its twin, shows "This page as Markdown", copies its raw text and downloads cfm-<version>.md, names the other address (the fixed one on the latest page, the latest one on the fixed page) and gives each example its own visible link, and no ordinary page is built from docs/cfm/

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
