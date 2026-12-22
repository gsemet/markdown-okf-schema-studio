---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-016
uuid: bc668feb-9316-4584-b18b-bd2d1a5f9da1
title: The site requirements viewer plays a path of a use case map
description: "When the reader presses Play path N on a use case map, Markdown OKF
  Studio SHALL light, in path order, every step of path N and the states at their
  ends, with a token in the colour of path N, and do nothing when the reader asked
  for reduced motion."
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
  title: Play a path through joined states
- id: S2
  title: Reduced motion
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsSite/theme.ts
tested_in_files:
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site requirements viewer plays a path of a use case map

### Normative behavior

When the reader presses Play path N on a use case map, Markdown OKF Studio SHALL light, in path
order, every step of path N and the states at their ends, with a token in the colour of path N, and
do nothing when the reader asked for reduced motion.

### Scenario S1 (nominal): Play a path through joined states

- GIVEN the map of a use case with three paths, where path 2 shares its last two states and its last two steps with path 1, and Chromium with motion allowed
- WHEN the reader presses "Play path 2"
- THEN the three steps of path 2 are lit, in the order of path 2, shared ones included, with the four states at their ends, and a token in the colour of path 2 walks them

### Scenario S2 (boundary): Reduced motion

- GIVEN the same map, and the reader's system asking for reduced motion
- WHEN the reader presses "Play path 2"
- THEN no step and no state is lit and no token moves

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "Play path 1 lights the steps of
  the path and walks a token; reduced motion lights nothing" in test/site/siteLayout.browser.test.ts. S2:
  "Play path 1 lights the steps of the path and walks a token; reduced motion lights nothing" in
  test/site/siteLayout.browser.test.ts.
- Criteria: With motion allowed the steps of path 1 are lit and a token walks them; with reduced motion
  nothing is lit.
- Statement before the rewrite, kept for its details: When the reader presses Play path N on a use case map, the viewer SHALL light, in path order, every step of path N and every state at their ends, the steps and states that path N shares with other paths included, with a token in the colour of path N, and when the reader has asked for reduced motion it SHALL do nothing.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
