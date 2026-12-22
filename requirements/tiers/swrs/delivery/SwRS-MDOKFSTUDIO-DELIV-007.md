---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-007
uuid: 585a10f6-fc4b-4355-a8f9-d5660b84213b
title: "The site viewer has an area page and a use case list"
description: "When a maintainer builds the Pages site from the okfreq report, Markdown
  OKF Studio SHALL write the Requirements home with the three layers, the areas and
  the figures, and one page per active area that lists its use cases with their full
  IDs, and none for a retired requirement."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-003
relates_to:
- SwRS-MDOKFSTUDIO-DELIV-036
scenarios:
- id: S1
  title: Active areas and use cases
- id: S2
  title: Retired use case
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/requirementsSite/write.ts
tested_in_files:
- test/site/requirementsSite/chunks.test.ts
- test/site/requirementsSite/frame.test.ts
- test/site/requirementsSite/manifest.test.ts
- test/site/requirementsSite/write.test.ts
- test/site/siteLayout.browser.test.ts
default_owner_email: gaetan@xeberon.net
---

## The site viewer has an area page and a use case list

### Normative behavior

When a maintainer builds the Pages site from the okfreq report, Markdown OKF Studio SHALL write the
Requirements home with the three layers, the areas and the figures, and one page per active area
that lists its use cases with their full IDs, and none for a retired requirement.

### Scenario S1 (nominal): Active areas and use cases

- GIVEN a report with an active area holding 2 active use cases and 1 superseded one
- WHEN the site is built
- THEN requirements/ holds the home with the 3 layers and the areas, requirements/{area}/ lists the 2 use cases, each link showing the full ID of the use case (StRS-MDOKFSTUDIO-GFM-003, not GFM-001), requirements/{area}/{StRS}/ exists for each active use case and no folder exists for the superseded one; every link is relative and resolves from every depth

### Scenario S2 (refusal): Retired use case

- GIVEN a superseded use case of an area
- WHEN the History button is off
- THEN the area page keeps its row in the page but hides it, and the row names its replacement with a link

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "every active requirement has
  its page, a retired one has none, and the home, the areas and the pages are all written" in
  test/site/requirementsSite/chunks.test.ts; "every relative link of a page resolves to a page of the site,
  from every depth" in test/site/requirementsSite/chunks.test.ts; "the stylesheets and scripts are linked
  relative to the page, the chunks' stylesheet first, from every depth" in
  test/site/requirementsSite/frame.test.ts; "the breadcrumb of the manifest links every crumb but the current
  page, relative to the page" in test/site/requirementsSite/frame.test.ts; "the chunks of a folder are read:
  the manifest, the body of a page and the page of a requirement" in
  test/site/requirementsSite/manifest.test.ts; "a page is written at the folder of its address, the retired
  requirement has none, and the assets sit next to the home" in test/site/requirementsSite/write.test.ts. S2:
  "History shows the retired requirements and the search lists a retired ID only then" in
  test/site/siteLayout.browser.test.ts.
- Criteria: The folders written, the relative links and the counts match the fixture; a retired requirement
  has no page and shows behind the History button.
- Statement before the rewrite, kept for its details: When a maintainer builds the Pages site from the okfreq report, the build SHALL write the Requirements home with the three layers, the areas and the figures, and one page per active area that lists the use cases of the area, each use case shown with its full ID, without a page for a retired requirement. The page of a use case SHALL list each declared path with the files that test it and accept it, or its acceptance waiver and the reason.

### Related requirements

- SwRS-MDOKFSTUDIO-DELIV-036: the paths of a use case with their tests and acceptances

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
- Relates to:
  - [SwRS-MDOKFSTUDIO-DELIV-036](SwRS-MDOKFSTUDIO-DELIV-036.md): The site viewer lists the paths of a use case with their tests
<!-- okf:links:end -->
