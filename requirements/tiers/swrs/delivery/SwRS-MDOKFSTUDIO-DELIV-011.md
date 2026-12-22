---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-011
uuid: ecbb7f66-80d7-47e4-9c33-ebb39f0865eb
title: The site requirements viewer has a search index
description: "When a maintainer builds the Pages site, Markdown OKF Studio SHALL write
  a search index of the areas, use cases, behaviours and files, flagging retired requirements
  so the page shows them only when History is on."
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
  title: Index entries
- id: S2
  title: No chunks
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsSite/write.ts
tested_in_files:
- test/site/requirementsSite/chunks.test.ts
- test/site/requirementsSite/write.test.ts
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site requirements viewer has a search index

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL write a search index of the
areas, use cases, behaviours and files, flagging retired requirements so the page shows them only
when History is on.

### Scenario S1 (nominal): Index entries

- GIVEN a report with an area, a use case, a behaviour and a retired behaviour
- WHEN the site is built
- THEN requirements/search-index.js holds one entry for each of them and one per file, a file entry giving the count of behaviours that carry it, the retired entry is flagged, and the entry of a use case or a behaviour carries the full ID of the requirement, shown in its result line

### Scenario S2 (boundary): No chunks

- GIVEN no chunks manifest, or a file that is not an okfreq report manifest
- WHEN the site is built
- THEN the build stops (exit 1) with the message "The requirements chunks are missing: <path>/manifest.json
  does not exist (run `just requirements-chunks`)." or "okfreq report manifest: this file is not an okfreq
  report manifest.", and writes no search index

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "the search finds a requirement
  by its full ID, its short ID and its number, the use case first, and Enter opens the first" in
  test/site/siteLayout.browser.test.ts; "the search index holds an entry for each area, use case and behaviour
  with its full ID, and flags the retired ones" in test/site/requirementsSite/chunks.test.ts. S2: "a manifest
  the site cannot read, or chunks that are missing, stop the writing before any page and any search index" in
  test/site/requirementsSite/write.test.ts.
- Criteria: The search index holds an entry for each area, use case and behaviour with its full ID and flags
  the retired ones; the search finds a requirement by its full ID, its short ID and its number; the build
  writes no search index when the chunks are missing or are not an okfreq report manifest.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
