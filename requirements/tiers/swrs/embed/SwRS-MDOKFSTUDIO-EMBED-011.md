---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-011
uuid: a35ac008-fa59-4a61-9e01-8c617f3f6fbe
title: "Markdown OKF Studio applies new files and settings in place"
description: "When the application asks a Studio to read its files again or changes
  its theme, its mode or its list of hidden comments, Markdown OKF Studio SHALL read
  the files again, repaint, apply the new mode or render the document again, without
  recreating the page."
project: markdown-okf-schema-studio
scope: embed
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EMBED-001
scenarios:
- id: S1
  title: Refresh reads the files again
- id: S2
  title: A theme change repaints the page
- id: S3
  title: A mode change reaches the page
- id: S4
  title: An unknown mode or theme is refused
- id: S5
  title: A change of the list of hidden comments renders the document again
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webFiles.ts
- src/host-web/webHost.ts
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/editing.test.ts
- test/embed/rendering.test.ts
- test/host-web/hiddenComments.test.ts
- test/host-web/webFiles.test.ts
- test/host-web/webStudio.test.ts
- test/page/plantUmlFileInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio applies new files and settings in place

### Normative behavior

When the application asks a Studio to read its files again or changes its theme, its mode or its list
of hidden comments, Markdown OKF Studio SHALL read the files again, repaint, apply the new mode or render
the document again, without recreating the page.

### Scenario S1 (nominal): Refresh reads the files again

- GIVEN files the Studio has read and the application has changed
- WHEN refresh is called
- THEN the next ask of a file, a folder or an image address goes to the application, the page renders again, and the PlantUML diagrams that include files are drawn again from them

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
- WHEN setMode is given an unknown mode, setTheme an unknown theme, or setHiddenComments a value that is not a list of strings
- THEN setMode rejects with a TypeError, setTheme and setHiddenComments do nothing, and the mode, the theme and the list stay

### Scenario S5 (nominal): A change of the list of hidden comments renders the document again

- GIVEN a Studio showing a document with HTML comments
- WHEN setHiddenComments is called with another list
- THEN the page shows the chips of the new list without being created again, onChange is not called, the same list renders nothing, and another Studio keeps its own list

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Method: test/host-web/hiddenComments.test.ts (`CR-720 C23` and `CR-720 C25`) and test/embed/rendering.test.ts (scenario 15, in Chromium).
- Method: test/host-web/webStudio.test.ts (`refresh tells the page to read the files its PlantUML diagrams include again`) and, in Chromium with the built-in engine, test/page/plantUmlFileInChromium.test.ts (`CR 734 C9`: a changed included file is drawn after refresh).
- Criteria: each scenario above has a test that names it.
- API names of the statement: refresh is the call that asks for the files to be read again, setTheme, setMode and setHiddenComments the calls that change the theme, the mode and the list of hidden comments.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
