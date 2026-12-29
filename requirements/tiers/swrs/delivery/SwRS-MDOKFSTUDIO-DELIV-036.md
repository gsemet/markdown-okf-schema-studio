---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-036
uuid: 63d1a383-b629-4ebc-9fc5-b9e9397ec097
title: The site viewer lists the paths of a use case with their tests
description: When a maintainer builds the Pages site, Markdown OKF Studio SHALL
  list on the page of a use case each declared path with the files that test it
  and accept it, or, in the acceptance-paths coverage mode only, its acceptance
  waiver and the reason in place of both.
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
- test/site/requirementsSite/frame.ts
- test/site/requirementsSite/manifest.ts
tested_in_files:
- test/site/requirementsSite/chunks.test.ts
- test/site/requirementsSite/frame.test.ts
- test/site/requirementsSite/okfreqChunks.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site viewer lists the paths of a use case with their tests

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL list on the page of a use case each declared path with the files that test it and accept it, or, in the acceptance-paths coverage mode only, its acceptance waiver and the reason in place of both.

### Scenario S1 (nominal): Paths with their tests and acceptances

- GIVEN an active use case that declares paths S1 and S2, a `@tests_req` marker that names S1 and a
  `@tests_req` marker that names S2 of the use case, and an `@accepts_req` marker that names S1
- WHEN the site is built
- THEN the use case page lists "S1" and "S2" with their titles, each with its tested files and its accepted files,
  and S2 shows no accepted file; when no marker names a path, the paths are listed with no tested and no
  accepted file

### Scenario S2 (boundary): A waived path

- GIVEN an active use case with `acceptance_exemption: true` and a reason, in the coverage mode
  `linked-swrs-and-acceptance-paths`
- WHEN the site is built
- THEN each path of its page carries a "waived" badge, and its "Tested by" and "Accepted by" columns both
  read "waived" with the badge and the reason, in place of the tested files and of the accepted files,
  whether or not a marker names its paths; in the coverage mode `linked-swrs-and-validation-test`, okfreq
  ignores the exemption and the page shows "Accepted by 0", no badge and no reason; this project uses
  `linked-swrs-and-acceptance-paths` (`strs_test_coverage_mode` of `requirements/config.yml`), and no use
  case of the project uses an exemption today

### Verification notes

- Method: S1, on the real requirements of the project: "each path of a use case page has its tested and its
  accepted files, and the real use cases list files with a link to the repository" in
  test/site/requirementsSite/chunks.test.ts. S1 and S2, on scratch bundles run through okfreq with the
  arguments of the `requirements-chunks` recipe: the tests of test/site/requirementsSite/okfreqChunks.test.ts
  for the paths a marker names, the paths no marker names, a waived path in the acceptance-paths coverage
  mode with and without a marker, as okfreq writes it and as the site shows it, and the same use case in
  the validation-test coverage mode. S1 and S2, on hand-written rows: test/site/requirementsSite/frame.test.ts
  for a page with no waived path, a waived path with and without a tested file, and the rows of another form
  that stop the build.
- Criteria: The path rows list their files and their titles as the markers name them, and the waiver and its
  reason show in place of both the tested and the accepted files, only in the acceptance-paths coverage mode.
  A page with no waived path is the body of the chunks as it is. A waived path whose two columns are not in
  the expected form stops the build, naming the use case.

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
