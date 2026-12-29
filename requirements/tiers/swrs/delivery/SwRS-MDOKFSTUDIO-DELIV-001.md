---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-001
uuid: a2e9421c-c951-4722-8aae-bfe2f5528234
title: "The site Requirements home shows the chain and the report figures"
description: "When a maintainer builds the Pages site, Markdown OKF Studio SHALL write
  a Requirements home that draws the chain from use case to test with the place of
  each marker and shows the figures of active requirements, and stop the build,
  naming what is missing, when the requirements chunks are missing or are not an
  okfreq report manifest."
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
  title: Report present
- id: S2
  title: Old address
- id: S3
  title: Chunks missing or not a manifest
- id: S4
  title: Nothing to measure
- id: S5
  title: Paths and scenarios counted
- id: S6
  title: No marker names a path or a scenario
- id: S7
  title: Where each marker sits
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsSite/frame.ts
- test/site/requirementsSite/theme.ts
tested_in_files:
- test/site/requirementsSite/chunks.test.ts
- test/site/requirementsSite/frame.test.ts
- test/site/requirementsSite/manifest.test.ts
- test/site/requirementsSite/okfreqChunks.test.ts
- test/site/requirementsSite/write.test.ts
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site Requirements home shows the chain and the report figures

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL write a Requirements home that
draws the chain from use case to test with the place of each marker and shows the figures of active
requirements, and stop the build, naming what is missing, when the requirements chunks are missing or are
not an okfreq report manifest.

### Scenario S1 (nominal): Report present

- GIVEN a report with 3 active SwRS (2 need markers, 1 is exempt, only 1 of the 2 has a source
  marker) and 2 retired SwRS, whose lifecycle is written in req_lifecycle
- WHEN the site is built
- THEN requirements/ shows the three layers and the areas, explains what the requirements are and
  why they are kept, holds the chain diagram, the statement and a scenario of one real requirement,
  the one the project names in its configuration,
  with the marker comment of its code and the marker comment of its test, each read from a source
  file, captioned with its file and line (`<file>:<line>`) and shown in coloured code with the line
  numbers of the file and the marker line highlighted (a marker
  that names a scenario counts), and the CI checks that keep them in sync,
  shows 50% of the 2 marker targets implemented and 100% tested, counts the retired SwRS apart
  under "Retired requirements", and the Requirements link of every page of the site points to
  requirements/

### Scenario S2 (nominal): Old address

- GIVEN a site built from any report
- WHEN a reader opens requirements.html
- THEN the page redirects to requirements/ with a meta refresh and holds a link and a canonical
  link to it

### Scenario S3 (refusal): Chunks missing or not a manifest

- GIVEN no chunks manifest (`out/requirements-chunks/manifest.json`), or a file that is not an okfreq
  report manifest
- WHEN the site is built
- THEN the build stops (exit 1) with the message "The requirements chunks are missing:
  <path>/manifest.json does not exist (run `just requirements-chunks`)." or "okfreq report manifest:
  this file is not an okfreq report manifest.", and writes no `requirements/`

### Scenario S4 (boundary): Nothing to measure

- GIVEN a report with no SwRS that needs markers
- WHEN the page is rendered
- THEN the coverage figures read "n/a" instead of a percentage

### Scenario S5 (nominal): Paths and scenarios counted

- GIVEN a report built in the coverage mode `linked-swrs-and-validation-test` from requirements and markers
  for 2 active StRS that declare 3 paths (2 tested, 1 accepted) and 1 covered, and 3 SwRS that declare 5
  scenarios (4 tested)
- WHEN the site is built
- THEN the figures show the cards "StRS paths tested 2/3", "StRS paths accepted 1/3", "StRS covered 1/2" and
  "SwRS scenarios tested 4/5", the "StRS covered" card says it follows the coverage mode, the area table has
  the columns "Paths tested" and "Paths accepted" after "Tested", the card "StRS with a stakeholder
  validation test" is gone, and the figures hold ten cards

### Scenario S6 (boundary): No marker names a path or a scenario

- GIVEN a report built from requirements that declare paths and scenarios, and no marker that names one
- WHEN the site is built
- THEN the build succeeds, the declared paths and scenarios are still counted from the `scenarios:` of each
  requirement (the "/N" of the cards), the tested and accepted counts read 0, and no page says that a report
  was not generated

### Scenario S7 (nominal): Where each marker sits

- GIVEN the site built
- WHEN a reader reads "How it works" on requirements/
- THEN the diagram, titled "How a requirement is anchored to the code and to its tests", shows the StRS,
  the SwRS derived from it, the cross-cutting rules, the code with `@implements_req` pointing at the SwRS,
  a `@tests_req` box at the SwRS saying a test of any level checks one scenario of the behaviour, a
  `@tests_req` box at the StRS saying a test walks a path of the use case through its behaviours, and an
  `@accepts_req` box at the StRS saying a test walks a path of the use case end to end in the real product,
  with the boxes of a row sharing the same top and no arrow crossing a box, a text or another arrow; no
  arrow leads from the code to a test; the hint above the diagram names the three markers and the
  description of the diagram says that three markers say where a requirement is anchored

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "the requirements home carries
  the title of the project, not the folder the chunks were generated in" in
  test/site/siteLayout.browser.test.ts; "the home shows the requirement report_example names, with its code
  and test excerpts in coloured code, numbered as in their files and with the marker line highlighted" in
  test/site/requirementsSite/chunks.test.ts; "the excerpts of the real example on the requirements home: the
  marker line stands out, the code is coloured and every colour is readable" in
  test/site/siteLayout.browser.test.ts; "the home takes the title of the project in place of the name of the
  folder the chunks were written in" in test/site/requirementsSite/frame.test.ts; "the footer names the commit
  and when the chunks were written, or only the commit" in test/site/requirementsSite/frame.test.ts; "a
  manifest of the format this site reads is accepted" in test/site/requirementsSite/manifest.test.ts. S2:
  "requirements.html redirects to requirements/ with a link, the canonical address and the tags of the home"
  in test/site/requirementsSite/write.test.ts. S3: "a manifest of another format version is refused with the
  message of the okfreq embedding guide" in test/site/requirementsSite/manifest.test.ts; "a file that is not a
  manifest, or whose links are not folder links, is refused" in test/site/requirementsSite/manifest.test.ts;
  "missing chunks stop the build and say how to write them; the lenient reader returns nothing" in
  test/site/requirementsSite/manifest.test.ts; "a manifest the site cannot read, or chunks that are missing,
  stop the writing before any page and any search index" in test/site/requirementsSite/write.test.ts. S4:
  "with no SwRS that needs markers, the coverage figures of the home read n/a instead of a percentage" in
  test/site/requirementsSite/okfreqChunks.test.ts. S5: "the requirements home shows ten cards in two rows of
  five" in test/site/siteLayout.browser.test.ts; "markers that name 2 of 3 paths, 1 accepted, 1 of 2 covered
  and 4 of 5 scenarios give the cards 2/3, 1/3, 1/2 and 4/5, ten of them, and two area columns" in
  test/site/requirementsSite/okfreqChunks.test.ts. S6: "with no marker that names a path or a scenario, the
  declared counts stay, the tested and accepted counts read 0, and no page says that a report was not
  generated" in test/site/requirementsSite/okfreqChunks.test.ts. S7: "the diagram of How it works draws the
  StRS, the SwRS, the cross-cutting rules, the code and the three test and acceptance markers, in rows of
  boxes with the same top and arrows that cross nothing" in test/site/siteLayout.browser.test.ts. Where they
  run: the job `viewer-graph` (`just ci-viewer-graph`) runs chunks.test.ts on the real chunks,
  okfreqChunks.test.ts on scratch bundles and siteLayout.browser.test.ts, none of them skipped; `just check`
  skips chunks.test.ts, where no chunks are written.
- Criteria: The home names the project and shows one real requirement, the one `report_example` of
  requirements/config.yml names (SwRS-MDOKFSTUDIO-MDEXT-005, the radio choice list; when okfreq cannot show
  it, it warns and shows another), with the excerpt of its code marker and of its test marker, each
  captioned with its file and line, in coloured code with the line numbers of the file and the marker line
  highlighted on the site's code background; the ten cards give the
  counts the markers name, the figures read n/a when no SwRS needs markers, and the declared counts stay with
  tested counts at 0 when no marker names a path or a scenario; the diagram of How it works has its three
  labelled rows; the build stops with the messages of the manifest check when the chunks are missing, are not
  an okfreq report manifest or are in another format or links.
- Statement before the rewrite, kept for its details: When a maintainer builds the Pages site, the build SHALL write the Requirements home at requirements/ that draws the chain from use case to test and where each marker sits (@implements_req in the code, @tests_req with a SwRS scenario in a test of any level, @tests_req with a StRS path on the simulated VS Code host and @accepts_req with a StRS path in real VS Code) and shows the figures of active requirements from the okfreq report, or states that the report was not generated when it is missing or unreadable, without failing the build, and SHALL keep requirements.html as a redirect to it. The figures SHALL include the StRS paths tested and accepted, the StRS covered and the SwRS scenarios tested; without the trace file the tested and accepted counts of paths and scenarios SHALL read n/a.

### Known issues

- Known issue: the page counts a lifecycle other than superseded, deprecated and archived as
  active, so a new lifecycle value is counted active until the page is updated.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
