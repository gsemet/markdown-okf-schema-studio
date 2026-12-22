---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-018
uuid: 40f576c9-d548-4207-bedb-73321a0dd2c2
title: The site requirements viewer names every requirement by its full ID
description: "When the build writes a use case page or a behaviour page, Markdown
  OKF Studio SHALL name the requirements of that page by their full ID in the eyebrow,
  tab title, share title, crumbs, and the accessible name and links of the pager."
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
  title: A use case page
- id: S2
  title: A behaviour page
- id: S3
  title: A long ID on a phone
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

## The site requirements viewer names every requirement by its full ID

### Normative behavior

When the build writes a use case page or a behaviour page, Markdown OKF Studio SHALL name the
requirements of that page by their full ID in the eyebrow, tab title, share title, crumbs, and the
accessible name and links of the pager.

### Scenario S1 (nominal): A use case page

- GIVEN a use case of an area
- WHEN its page is written
- THEN its eyebrow is Use case followed by its full ID and nothing else, its tab title and its share title are Use case, its full ID, a colon and its title, its last crumb is its full ID, and no short ID appears as a text of the page

### Scenario S2 (nominal): A behaviour page

- GIVEN a behaviour of a use case, with a previous and a next behaviour
- WHEN its page is written
- THEN its eyebrow is Behaviour followed by its full ID, its tab title and share title are Behaviour, its full ID, a colon and its title, its crumbs name the use case and the behaviour by their full ID, and the pager has the accessible name Behaviours of the full ID of the use case and links reading the full ID, a colon and the title of the previous and next behaviour

### Scenario S3 (boundary): A long ID on a phone

- GIVEN a use case page and a behaviour page written from the real report
- WHEN they are shown at 1280, 800 and 390 px wide
- THEN the breadcrumb, the eyebrow and the pager stay inside the page, with no horizontal scroll

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "every page has its own share
  title, one picture of its category and its full ID as eyebrow and last crumb" in
  test/site/requirementsSite/chunks.test.ts; "every page of a level has its own tab title: the level and the
  full ID, a colon and the title" in test/site/requirementsSite/frame.test.ts. S2: "every page has its own
  share title, one picture of its category and its full ID as eyebrow and last crumb" in
  test/site/requirementsSite/chunks.test.ts; "every page of a level has its own tab title: the level and the
  full ID, a colon and the title" in test/site/requirementsSite/frame.test.ts; "the breadcrumb of the manifest
  links every crumb but the current page, relative to the page" in test/site/requirementsSite/frame.test.ts.
  S3: "a use case page draws its map and its diagram, the map is never wider than its natural width above a
  phone, and no page of the requirements scrolls sideways at 1280, 800 or 390 px" in
  test/site/siteLayout.browser.test.ts.
- Criteria: The tab title, the eyebrow and the last crumb of each page carry its full ID; no page of the
  requirements scrolls sideways at 1280 px, 800 px or 390 px.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
