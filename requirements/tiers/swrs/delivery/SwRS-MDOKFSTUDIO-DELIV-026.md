---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-026
uuid: 4af7f910-d520-44c1-ac73-159f96d5b068
title: The published site renders no performance report
description: "When a maintainer builds the Pages site, Markdown OKF Studio SHALL render
  no page from a Markdown file under docs/performance/ and still render the other
  Markdown files of docs/."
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
scenarios:
- id: S1
  title: A performance report is not a page
- id: S2
  title: The other docs pages are still rendered
derived_by: []
implemented_in_files:
- test/site/siteClips.ts
tested_in_files:
- test/site/siteClips.test.ts
default_owner_email: gaetan@xeberon.net
---

## The published site renders no performance report

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL render no page from a Markdown
file under docs/performance/ and still render the other Markdown files of docs/.

### Scenario S1 (nominal): A performance report is not a page

- GIVEN a Markdown file under `docs/performance/`, such as a dated performance report
- WHEN the site is built
- THEN the build lists no page for it, and no site file holds its content

### Scenario S2 (boundary): The other docs pages are still rendered

- GIVEN Markdown files of `docs/` outside `docs/performance/` and the clip sources, such as `docs/user/settings.md` and `docs/how-we-test.md`
- WHEN the site is built
- THEN the build renders each of them as a page

### Verification notes

- Method: test (`test/site/siteClips.test.ts`) on the list of Markdown files the build renders.
- Criteria: the list holds no path under `docs/performance/` and holds `docs/user/settings.md` and `docs/how-we-test.md`.
- Out of scope: the site's Performance page (`performance.html`, SwRS-MDOKFSTUDIO-DELIV-025), which is generated from CI figures, not from Markdown.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
