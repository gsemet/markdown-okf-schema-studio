---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-206
uuid: a35ac008-fa59-4a61-9e01-8c617f3f6fbe
title: refresh, theme and mode changes of a running Studio reach the page
description: When the application refreshes a Studio, changes its theme or
  changes its mode, the Studio SHALL read the files it shows again, SHALL
  repaint with the new theme, or SHALL apply the new mode, without recreating
  the page.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: Refresh reads the files again
- id: S2
  title: A theme change repaints the page
- id: S3
  title: A mode change reaches the page
- id: S4
  title: An unknown mode or theme is refused
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webFiles.ts
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/editing.test.ts
- test/host-web/webFiles.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## refresh, theme and mode changes of a running Studio reach the page

### Normative behavior

When the application refreshes a Studio, changes its theme or changes its mode, the Studio SHALL read the files it shows again, SHALL repaint with the new theme, or SHALL apply the new mode, without recreating the page.

### Scenario S1 (nominal): Refresh reads the files again

- GIVEN files the Studio has read and the application has changed
- WHEN refresh is called
- THEN the next ask of a file, a folder or an image address goes to the application, and the page renders again

### Scenario S2 (nominal): A theme change repaints the page

- GIVEN a Studio in the light theme
- WHEN setTheme is called with dark
- THEN the page is told the new theme kind and nothing else is rendered again

### Scenario S3 (nominal): A mode change reaches the page

- GIVEN a Studio in read-write mode
- WHEN setMode is called with limited
- THEN the page is told the new mode and the mode of the session is the new one

### Scenario S4 (refusal): An unknown mode or theme is refused

- GIVEN a running Studio
- WHEN setMode is given an unknown mode, or setTheme an unknown theme
- THEN setMode rejects with a TypeError, setTheme does nothing, and the mode and theme stay

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
