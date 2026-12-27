---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-013
uuid: b6e3bd5b-f665-46e9-9c92-787702a9e195
title: The published site has one cream look on every page and picture
description: "When a maintainer builds the Pages site, Markdown OKF Studio SHALL give
  every page and social picture the cream palette of the extension and every page
  the one site header, with no dark palette or theme switch, and every table the width
  of its column."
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
  title: A main page
- id: S2
  title: A requirements page
- id: S3
  title: A social card
- id: S4
  title: A token drifts from the extension
- id: S5
  title: A table of a page
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/buildSite.ts
- test/site/siteTheme.ts
tested_in_files:
- test/site/requirementsSite/chunks.test.ts
- test/site/requirementsSite/frame.test.ts
- test/site/requirementsSite/write.test.ts
- test/site/siteLayout.browser.test.ts
- test/site/siteLinks.test.ts
- test/site/siteTheme.test.ts
default_owner_email: gaetan@xeberon.net
---

## The published site has one cream look on every page and picture

### Normative behavior

When a maintainer builds the Pages site, Markdown OKF Studio SHALL give every page and social
picture the cream palette of the extension and every page the one site header, with no dark palette
or theme switch, and every table the width of its column.

### Scenario S1 (nominal): A main page

- GIVEN a page of the site written from Markdown (home, Contributing, How we ship, How we test), the CFM specification at cfm/, cfm/0.1/ and cfm/0.2/, the Gallery, the Videos page, the Performance page or the Reports index
- WHEN the page is written
- THEN it takes the cream tokens (background #f5f1e8, text #2b2a27, link #a14e32, border #d6cdbd), carries the site header with the logo and the nine links Home, Contributing, How we ship, How we test, CFM, Gallery, Videos, Performance and Requirements in that order, and has no dark palette, no prefers-color-scheme dark rule and no theme attribute

### Scenario S2 (nominal): A requirements page

- GIVEN a page of the requirements viewer
- WHEN the page is written
- THEN its stylesheet starts with the same cream tokens as the main pages, its header holds the same logo and nine links followed by the breadcrumb, the History checkbox and the Search button, and it has no Theme button, no theme script and no stored theme choice

### Scenario S3 (nominal): A social card

- GIVEN a social picture of a main page, or of the index or of a category of the viewer
- WHEN the picture is drawn
- THEN its page uses the cream tokens, the headline is in the serif font, and none of the former teal values appears

### Scenario S4 (boundary): A token drifts from the extension

- GIVEN a site token whose value differs from its variable in the cream block of the extension's page chrome
- WHEN the unit tests run
- THEN the token drift test fails and names the token

### Scenario S5 (nominal): A table of a page

- GIVEN a table of a page written from Markdown whose first-column labels are all short text (the "Who does what" table of How we ship), a table with a long first-column label (the feature table of `docs/user/comparison.md`), and the area table of the requirements home
- WHEN they are shown in a 1128 px wide window
- THEN each spans the width of its text column with its headers aligned left; in the short-label tables each first-column label ("Chief of Staff", "Release driver", "1. Pick and grill", an area title) fits on one line; a long first-column label, a first-column cell holding an image and the cells of a scenario table wrap; and in a 420 px wide window a table wider than the column scrolls in its own box while the page does not scroll sideways

### Verification notes

- Method: the tests that carry the markers of the scenarios, by scenario. S1: "the main page stylesheet uses
  the site tokens and the viewer's typography" in test/site/siteTheme.test.ts; "the site header links How we
  ship then How we test from root and nested pages" in test/site/siteLinks.test.ts; "a viewer page brands and
  links the site relative to its own folder" in test/site/siteLinks.test.ts; "no page or stylesheet has a dark
  mode, a theme switch or a former palette" in test/site/siteTheme.test.ts; "a main page and a viewer page
  carry the same brand and the nine links, only the viewer has a breadcrumb" in test/site/siteTheme.test.ts;
  "the stylesheet keeps wide content and the breadcrumb inside the page" in test/site/siteTheme.test.ts; "the
  stylesheets and scripts are linked relative to the page, the chunks' stylesheet first, from every depth" in
  test/site/requirementsSite/frame.test.ts. S2: "the stylesheet the pages load has the cream tokens of the
  site and each settings rule of the chunks is overridden by the site's" in
  test/site/requirementsSite/chunks.test.ts; "a viewer page brands and links the site relative to its own
  folder" in test/site/siteLinks.test.ts; "no page or stylesheet has a dark mode, a theme switch or a former
  palette" in test/site/siteTheme.test.ts; "the stylesheet keeps wide content and the breadcrumb inside the
  page" in test/site/siteTheme.test.ts; "the stylesheet of the chunks has no dark mode and no theme switch" in
  test/site/requirementsSite/chunks.test.ts. S3: "the social card documents are cream" in
  test/site/siteTheme.test.ts. S4: "every site token equals its variable in the cream block of the extension"
  in test/site/siteTheme.test.ts; "every setting of the requirements bodies equals its site token, its font or
  its scope colour" in test/site/siteTheme.test.ts; "more product scopes than scope colours stop the writing
  and say where to add a colour" in test/site/requirementsSite/write.test.ts. S5: "How we ship: its tables
  span the column, headers sit left and short labels stay on one line" in
  test/site/siteLayout.browser.test.ts; "the comparison page: its feature table spans main and a long first
  cell wraps" in test/site/siteLayout.browser.test.ts; "guard: the README's Cream and Dark picture table wraps
  and its pictures stay in their column" in test/site/siteLayout.browser.test.ts; "guard: the requirements
  home's area table spans its box and its area titles stay on one line" in
  test/site/siteLayout.browser.test.ts; "a wide table scrolls in its own box at 420 px, not the page" in
  test/site/siteLayout.browser.test.ts; "tables span their column, with left headers, and only short
  first-column labels do not wrap" in test/site/siteTheme.test.ts.
- Criteria: Every site token equals its extension variable; no page, stylesheet or script has a dark rule, a
  theme attribute, a stored theme choice or a Theme button; a main page and a viewer page carry the same brand
  and links in the same order; tables span their column with left headers and scroll in their own box when
  wider.
- Statement before the rewrite, kept for its details: When a maintainer builds the Pages site, every page and every social picture SHALL use the cream palette of the extension, every page SHALL carry the one site header (the logo and the links Home, Contributing, How we ship, How we test, Gallery, Videos, Performance and Requirements, plus the breadcrumb on the requirements pages), and no page SHALL have a dark palette, a prefers-color-scheme dark rule or a theme switch, and every table SHALL span the width of its column with its headers aligned left, scrolling in its own box when it is wider than the column.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-003](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-003.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
