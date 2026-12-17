---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-001
uuid: a2e9421c-c951-4722-8aae-bfe2f5528234
title: "The site Requirements home shows the chain and the report figures"
description: "When a maintainer builds the Pages site, Markdown OKF Studio SHALL write
  a Requirements home that draws the chain from use case to test with the place of
  each marker, and shows the figures of active requirements from the okfreq report
  or states that the report was not generated."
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
  title: Report missing or unreadable
- id: S4
  title: Nothing to measure
- id: S5
  title: Paths and scenarios counted
- id: S6
  title: Trace file missing
- id: S7
  title: Where each marker sits
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsViewer/home.ts
- test/site/requirementsViewer/model.ts
tested_in_files:
- test/site/requirementsViewer/home.test.ts
- test/site/requirementsViewer/model.test.ts
- test/site/requirementsViewer/write.test.ts
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site Requirements home shows the chain and the report figures

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL write a Requirements home that
draws the chain from use case to test with the place of each marker, and shows the figures of active
requirements from the okfreq report or states that the report was not generated.

### Scenario S1 (nominal): Report present

- GIVEN a report with 3 active SwRS (2 need markers, 1 is exempt, only 1 of the 2 has a source
  marker) and 2 retired SwRS, whose lifecycle is written in req_lifecycle
- WHEN the site is built
- THEN requirements/ shows the three layers and the areas, explains what the requirements are and
  why they are kept, holds the chain diagram, the statement and a scenario of one real requirement
  with the marker comment of its code and the marker comment of its test, each read from a source
  file and shown in coloured code with the line numbers of the file and the marker line
  highlighted (a marker that names a scenario counts), and the CI checks that keep them in sync,
  shows 50% of the 2 marker targets implemented and 100% tested, counts the retired SwRS apart
  under "Retired requirements", and the Requirements link of every page of the site points to
  requirements/

### Scenario S2 (nominal): Old address

- GIVEN a site built from any report
- WHEN a reader opens requirements.html
- THEN the page redirects to requirements/ with a meta refresh and holds a link and a canonical
  link to it

### Scenario S3 (refusal): Report missing or unreadable

- GIVEN no report file, or a file that is not a requirements report
- WHEN the site is built
- THEN the build still succeeds and requirements/ holds the diagram and the text "The
  requirements report was not generated", with no figures and no area page; a marker file that
  cannot be read, or that holds no marker of the requirement, is left out with its caption, and no
  sentence takes its place, and the statement and the scenario stay

### Scenario S4 (boundary): Nothing to measure

- GIVEN a report with no SwRS that needs markers
- WHEN the page is rendered
- THEN the coverage figures read "n/a" instead of a percentage

### Scenario S5 (nominal): Paths and scenarios counted

- GIVEN a report and a `requirements-trace.json` (`okfreq trace requirements --json`) for 2 active StRS
  that declare 3 paths (2 tested, 1 accepted) and 1 covered, and 3 SwRS that declare 5 scenarios (4 tested)
- WHEN the site is built
- THEN the figures show the cards "StRS paths tested 2/3", "StRS paths accepted 1/3", "StRS covered 1/2" and
  "SwRS scenarios tested 4/5", the "Paths tested" card says a path counts as tested only where a simulated
  walk exists, the "StRS covered" card says it follows okfreq's current coverage mode, the area table has the
  columns "Paths tested" and "Paths accepted" after "Tested", and the card "StRS with a stakeholder validation
  test" is gone, the figures hold ten cards and none counts the known issues; the counts do not depend on the
  coverage mode

### Scenario S6 (refusal): Trace file missing

- GIVEN a report and no `requirements-trace.json` next to it
- WHEN the site is built
- THEN the build succeeds, the declared paths and scenarios are still counted from the `scenarios:` of each
  requirement (the "/N" of the cards), the tested and accepted counts read "n/a", and the page says that the
  trace file was not generated

### Scenario S7 (nominal): Where each marker sits

- GIVEN the site built, with or without a report
- WHEN a reader reads "How it works" on requirements/
- THEN the diagram has three labelled rows, Requirements, Code and Tests, with the boxes of a row
  sharing the same top and no arrow crossing a box, a label or another arrow, and shows the StRS, the
  SwRS derived from it, the cross-cutting rules, the code with
  `@implements_req` pointing at the SwRS, a `@tests_req` box at the SwRS saying a test of any level (unit,
  contract, simulated VS Code host or integration) checks one scenario, a `@tests_req` box at the StRS saying a
  test walks a path on the simulated VS Code host, and an `@accepts_req` box at the StRS saying a test walks
  the path end to end in real VS Code; no arrow leads from the code to a test; the hint above the diagram and
  the diagram's description name the three markers

### Verification notes

- Method: Unit tests "home: layers, areas, sections and figures", "home degrades without a report"
  and "an empty report shows n/a" in test/site/requirementsViewer/home.test.ts, and "the site
  navigation links requirements/", "requirements.html redirects to requirements/" and "a missing
  report writes the home and the redirect only" in test/site/requirementsViewer/write.test.ts.
  Paths and scenarios (S5, S6): "home: the cards of paths, StRS covered and scenarios, and the area
  columns" and "home: without the trace file the path and scenario counts read n/a" in home.test.ts,
  "paths and scenarios are read from the frontmatter and joined with the trace markers" and "without
  the trace the declared counts stay and no file is listed" in model.test.ts, and "the trace file
  next to the report feeds the path and scenario counts; without it the build still passes" in
  write.test.ts. Markers (S7): "home: the diagram shows where each marker sits" and "home: the diagram
  has three labelled rows, straight arrows that cross nothing and heads on their targets" in
  home.test.ts. The example (S1, S3): the code excerpt comes from the file the page prefers
  (src/core/render/radioGroups.ts, the constant EXAMPLE_CODE_FILE in model.ts) and, when that file
  holds no marker, from the first listed file that holds one; the test excerpt comes from the first
  listed test file that holds a marker. The tests "marker snippets: an id alone or with a fragment is a
  marker, a longer id or a marker after code is not", "home: the example shows the code from the
  preferred file and the test from the first listed file that holds a marker", "home: the shipped
  example shows the radio list requirement with its two excerpts in coloured code", "home: every
  colour of the excerpts reads on the code block and on the band", "home: a file of an unknown type
  shows plain escaped code with the file's line numbers and the marker line highlighted", "home: an
  excerpt that is missing, unreadable or without marker is left out and the rest of the example stays"
  and "marker snippets come from the repository files and an excerpt that cannot be read is left
  out" are in home.test.ts. In a real browser, at 1128 px and 600 px, "the requirements home shows the
  radio example in coloured code with a numbered gutter and a full-width band" in
  test/site/siteLayout.browser.test.ts checks the band, the gutter, the colour and the sideways scroll. The
  ten cards in two rows of five at a 1128 px window (S5): "the requirements home shows ten cards in two rows
  of five" in test/site/siteLayout.browser.test.ts.
- Criteria: The counts, the percentages and the degraded text match the fixture; the navigation of
  every page links requirements/ (it linked requirements.html before the viewer replaced the
  page). The published look is cream only and is asserted by
  the tests of SwRS-MDOKFSTUDIO-DELIV-013.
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
