---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-036
uuid: 63d1a383-b629-4ebc-9fc5-b9e9397ec097
title: The site viewer lists the paths of a use case with their tests
description: When a maintainer builds the Pages site, Markdown OKF Studio SHALL
  list on the page of a use case each declared path with the files that test it
  and accept it, or its acceptance waiver and the reason.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-003
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-DELIV-007
scenarios:
- id: S1
  title: Paths with their tests and acceptances
- id: S2
  title: A waived path
derived_by: []
implemented_in_files:
- test/site/requirementsViewer/pages.ts
tested_in_files:
- test/site/requirementsViewer/model.test.ts
- test/site/requirementsViewer/pages.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site viewer lists the paths of a use case with their tests

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL list on the page of a use case each declared path with the files that test it and accept it, or its acceptance waiver and the reason.

### Scenario S1 (nominal): Paths with their tests and acceptances

- GIVEN an active use case that declares paths S1 and S2, a trace that names a test file for S1 and S2 and an
  acceptance file for S1
- WHEN the site is built
- THEN the use case page lists "S1" and "S2" with their titles, each with its tested files and its accepted files,
  and S2 shows no accepted file; with no trace file the paths are listed without files and the page
  says that the trace file was not generated

### Scenario S2 (boundary): A waived path

- GIVEN an active use case with `acceptance_exemption: true` and a reason
- WHEN the site is built
- THEN each path of its page carries a "waived" badge and the reason, in place of the accepted files,
  with or without a trace file

### Verification notes

  Paths (S3): "a use case page lists each path with its tested and accepted files" in pages.test.ts
  model.test.ts. Waiver (S4): "a waived StRS shows the waiver and its reason on each path" and "a
  waived StRS shows the waiver and its reason on each path without a trace file" in pages.test.ts,
  the files of the trace fixture, and a waived path shows the badge and the reason.

### Related requirements

- SwRS-MDOKFSTUDIO-DELIV-007: the area page and the use case list of the site viewer

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
- Relates to:
  - [SwRS-MDOKFSTUDIO-DELIV-007](SwRS-MDOKFSTUDIO-DELIV-007.md): The site viewer has an area page and a use case list
<!-- okf:links:end -->
