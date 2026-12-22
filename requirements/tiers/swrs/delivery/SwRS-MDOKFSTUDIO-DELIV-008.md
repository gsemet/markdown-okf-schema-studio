---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-008
uuid: 5d019fec-35bd-40d1-bc5e-118fc2154b08
title: "The site viewer draws the map of a use case from its Main paths"
description: "When a use case has a Main paths section, Markdown OKF Studio SHALL
  draw its page as a joined map in SVG, with each shared state drawn once and each
  path told apart, with a legend, a phone list and a sentence comparing the paths
  with the behaviours tested."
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
  title: Use case with Main paths
- id: S2
  title: Two paths share states
- id: S3
  title: Use case without Main paths
- id: S4
  title: A map wider than the page
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsSite/theme.ts
tested_in_files:
- test/site/requirementsSite/chunks.test.ts
- test/site/requirementsSite/okfreqChunks.test.ts
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site viewer draws the map of a use case from its Main paths

### Normative behavior

When a use case has a Main paths section, Markdown OKF Studio SHALL draw its page as a joined map in
SVG, with each shared state drawn once and each path told apart, with a legend, a phone list and a
sentence comparing the paths with the behaviours tested.

### Scenario S1 (nominal): Use case with Main paths

- GIVEN a use case whose Main paths hold 3 states, one step behaviour per state and a refusal option
- WHEN the use case page is written
- THEN the page holds the SVG map, the phone list of the same states and a sentence giving the number of ways through the map (4 on the fixture) against the behaviours and scenarios tested one by one, and the line above the map says the use case is reached by one path

### Scenario S2 (nominal): Two paths share states

- GIVEN a use case with two paths that share their last two states and one step, and a behaviour with a full ID such as SwRS-MDOKFSTUDIO-GFM-102
- WHEN the use case page is written
- THEN each shared state is one circle drawn once (the class join) with both paths through it, the shared step is one group with one stroke per path in that path's colour and the step index of each path, the pill shows the full ID on its first line and the test count on its second, the line above the map says "2 paths" and "Where paths meet, they share the circle or the step", and the legend names "path S2" with its title

### Scenario S3 (boundary): Use case without Main paths

- GIVEN a use case with no Main paths section
- WHEN the use case page is written
- THEN the page says the paths are not written yet and lists its behaviours, without a map

### Scenario S4 (boundary): A map wider than the page

- GIVEN a use case with three paths whose map is wider than an 800 px window
- WHEN the page is shown at 1280 px and at 800 px
- THEN the SVG is never wider than its natural width and at least 85 % of it, rounded to the pixel, the box of the map scrolls sideways at 800 px, and no text box (widened by 5 % on each side) overlaps another text or a pill, nor runs past the SVG

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "a use case page draws its map
  and its diagram, the map is never wider than its natural width above a phone, and no page of the
  requirements scrolls sideways at 1280, 800 or 390 px" in test/site/siteLayout.browser.test.ts. S2: "on every
  use case page, each state shared by two paths is drawn once and each shared step is one group with one
  stroke and one step index per path" in test/site/requirementsSite/chunks.test.ts; "two paths that share
  states draw each shared state once and the shared step as one group with one stroke per path, with the line
  above the map and the legend" in test/site/requirementsSite/okfreqChunks.test.ts. S3: "a use case with no
  Main paths says the paths are not written yet and lists its behaviours, without a map" in
  test/site/requirementsSite/okfreqChunks.test.ts. S4: "every use case map is at most its natural width and at
  least 85 % of it, rounded to the pixel, at 1280 px and at 800 px" in test/site/siteLayout.browser.test.ts; it
  checks the width and the sideways scroll of the box, and no test covers the clause on overlapping texts
  (see Known issues). Where they run: the job
  `viewer-graph` (`just ci-viewer-graph`) runs chunks.test.ts on the real chunks, okfreqChunks.test.ts on
  scratch bundles and siteLayout.browser.test.ts, none of them skipped; `just check` skips chunks.test.ts,
  where no chunks are written.
- Criteria: One node per shared state and one stroke per path on a shared step; a use case without Main paths
  shows no map and says the paths are not written yet; on every use case page the map is at most its natural
  width and at least 85 % of it, rounded to the pixel, at 1280 px and 800 px (tested); no text overlapping
  another text or a pill and none running past the SVG is a known issue, not tested.
- Statement before the rewrite, kept for its details: When a use case has a Main paths section, the viewer SHALL draw its page as a joined map in SVG at its natural size, with each state shared by several paths drawn once, one stroke per path on a shared step, a pill showing the full ID and the test count of each behaviour, a line above the map saying what a path, a situation and a step are, a legend naming each path, a phone list of the same states and behaviours, and a sentence comparing the ways through the map with the behaviours tested one by one, with no text or pill overlapping another, and when it has no Main paths the page SHALL say the paths are not written yet.

### Known issues

- Known issue: the map is drawn by okfreq, which does not check that its texts do not overlap; no test covers
  the overlap clause of S4. At the pushed head on Linux CI, 4 labels overlap a state circle (on
  StRS-MDOKFSTUDIO-EDIT-015, PREVIEW-005, TABLE-001 and TABLE-005) and 14 texts run past the map, on 12 pages
  (DELIV-007, EDIT-002, EDIT-006 twice, EDIT-011, FM-003, FM-006, PREVIEW-003, PREVIEW-006, PREVIEW-012,
  REVIEW-003, REVIEW-004, TABLE-002, TRUST-004); no okf-schema version fixes it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
