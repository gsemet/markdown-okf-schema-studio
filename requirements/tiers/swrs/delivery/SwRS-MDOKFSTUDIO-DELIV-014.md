---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-014
uuid: ecd0e8f3-b55b-4bbe-adf3-0dec895d2863
title: The site requirements viewer shows the use case diagram of a StRS
description: "When a use case has a Use case diagram section with a Mermaid fence,
  Markdown OKF Studio SHALL draw it as an inline SVG in the site's colours under the
  user need, readable without JavaScript, and stop the build naming the use case when
  a fence cannot be drawn."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
scenarios:
- id: S1
  title: A diagram under the user need
- id: S2
  title: No diagram
- id: S3
  title: A fence Mermaid cannot draw
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsSite/theme.ts
tested_in_files:
- test/site/requirementsSite/okfreqChunks.test.ts
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site requirements viewer shows the use case diagram of a StRS

### Normative behavior

When a use case has a Use case diagram section with a Mermaid fence, Markdown OKF Studio SHALL draw
it as an inline SVG in the site's colours under the user need, readable without JavaScript, and stop
the build naming the use case when a fence cannot be drawn.

### Scenario S1 (nominal): A diagram under the user need

- GIVEN a use case whose file has a `### Use case diagram` section with one Mermaid fence
- WHEN the site is built
- THEN the page of the use case shows the diagram as an inline SVG in the site's colours under the user need, before the map, and the page needs no JavaScript to show it

### Scenario S2 (boundary): No diagram

- GIVEN a use case with no `### Use case diagram` section, or a section with no Mermaid fence
- WHEN the site is built
- THEN its page is exactly the page built without this behaviour

### Scenario S3 (refusal): A fence Mermaid cannot draw

- GIVEN a use case whose Mermaid fence Mermaid cannot draw
- WHEN the site is built
- THEN the build stops with an error that names the use case id, its file and Mermaid's message, and writes no diagram of it

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "a use case page draws its map
  and its diagram, the map is never wider than its natural width above a phone, and no page of the
  requirements scrolls sideways at 1280, 800 or 390 px" in test/site/siteLayout.browser.test.ts. S2: "a use
  case with no diagram section, or a section with no fence, has the page it has without this behaviour" in
  test/site/requirementsSite/okfreqChunks.test.ts. S3: "the recipe that writes the chunks has the flags this
  file runs okfreq with" in test/site/requirementsSite/okfreqChunks.test.ts; "a use case diagram that Mermaid
  cannot draw stops okfreq, naming the use case, its file and Mermaid's message, and nothing is written" in
  test/site/requirementsSite/okfreqChunks.test.ts. Where they run: the job `viewer-graph` (`just
  ci-viewer-graph`) runs chunks.test.ts on the real chunks, okfreqChunks.test.ts on scratch bundles and
  siteLayout.browser.test.ts, none of them skipped; `just check` skips chunks.test.ts, where no chunks are
  written.
- Criteria: The use case page draws its diagram; a use case without a diagram section has the page it has
  without this behaviour; a diagram Mermaid cannot draw stops okfreq with a message that names the use case
  id, its file and Mermaid's message, and nothing is written; the recipe the test runs okfreq with is the
  shipped one.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-006.md): A maintainer builds the extension from pinned dependencies
<!-- okf:links:end -->
