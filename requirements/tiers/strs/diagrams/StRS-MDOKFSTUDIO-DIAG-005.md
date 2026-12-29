---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-005
uuid: 0f414786-8c1d-4786-8dbb-2443b79926f5
title: "A writer reads charts and drawings in the page"
description: "When a document holds a Vega-Lite or Vega chart as a fence, directive
  or image link, or an inline SVG, Markdown OKF Studio SHALL show it themed in the
  page without executing or fetching anything, and lead from a click on a picture
  to its source."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-003
- SwRS-MDOKFSTUDIO-DIAG-028
scenarios:
- id: S1
  title: Read a chart in the page
- id: S2
  title: Read a drawing in the page
user_need: "A writer needs to put a chart or a drawing in the document, so that it
  shows in the page with nothing executed or fetched."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-020
- SwRS-MDOKFSTUDIO-DIAG-021
- SwRS-MDOKFSTUDIO-DIAG-022
- SwRS-MDOKFSTUDIO-DIAG-023
- SwRS-MDOKFSTUDIO-DIAG-024
- SwRS-MDOKFSTUDIO-DIAG-025
- SwRS-MDOKFSTUDIO-DIAG-026
- SwRS-MDOKFSTUDIO-DIAG-043
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
- test/integration/realInput/liveChart.ts
---

## A writer reads charts and drawings in the page

### Normative behavior

When a document holds a Vega-Lite or Vega chart as a fence, directive or image link, or an inline SVG, Markdown OKF Studio SHALL show it themed in the page without executing or fetching anything, and lead from a click on a picture to its source.

### Preserved stakeholder intent

A writer puts a Vega-Lite or Vega chart (a fence, a `{vega-lite}` or `{vega}` directive with a body or a chart file, or an image link to a `.vl.json` or `.vg.json` file, with inline data or a CSV file next to the chart) or an inline SVG in the document and sees it themed in the page, with nothing executed or fetched, and a click on a picture leads to its source.

### Rationale and constraints

- The page keeps its content security policy: no code is built from a string and no request leaves the page; remote chart data is refused with a message.
- A chart data file is read under the rules of the include directive (document folder or workspace, size bound); for a chart read from a file, next to that file. A chart file and its figure options are those of every diagram kind (StRS-MDOKFSTUDIO-DIAG-007).
- An SVG is rebuilt from an allow-list; nothing that runs script or loads a resource survives.
- The charts and pictures take their colours from the preview theme, in every palette mode.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant F as Local data file
    participant C as Chart runtime
    W->>P: previews a Vega-Lite or Vega fence
    P->>F: read the data from the allowed folders
    alt data read
        P->>C: draw in the page colours
        C-->>P: themed picture
        P-->>W: chart
    else remote url or refused
        P-->>W: message in place of the chart
    end
    W->>P: previews an svg fence
    P-->>W: drawing rebuilt from an allow-list, in the theme colours
    W->>P: clicks the picture in edit mode
    P-->>W: the source editor opens
```

### Main paths

#### Path S1: Read a chart in the page

1. A document holds a Vega-Lite or Vega fence, directive or image link
   - SwRS-MDOKFSTUDIO-DIAG-020: the fence becomes a chart figure with a source section shown only when the chart fails
   - Option SwRS-MDOKFSTUDIO-DIAG-021 (refusal): chart data comes only from a file inside the allowed folders; a remote url shows a message
2. The page has a chart figure
   - SwRS-MDOKFSTUDIO-DIAG-023: the chart runtime loads with the chart and needs no eval
3. The chart is drawn in the colours of the page
   - SwRS-MDOKFSTUDIO-DIAG-022: the chart is a themed live SVG with a hover detail, or the error shows in its place

#### Path S2: Read a drawing in the page

1. A document holds an svg fence or a raw svg block
   - SwRS-MDOKFSTUDIO-DIAG-024: the SVG is rebuilt from an allow-list and drawn inline
2. The drawing is in the page
   - SwRS-MDOKFSTUDIO-DIAG-025: the picture takes its colours from the preview theme
3. The writer clicks the picture in edit mode
   - SwRS-MDOKFSTUDIO-DIAG-026: the source editor of the block opens

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-020](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-020.md): Vega-Lite and Vega fences become chart figures
  - [SwRS-MDOKFSTUDIO-DIAG-021](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-021.md): Chart data files are read through the resource policy
  - [SwRS-MDOKFSTUDIO-DIAG-022](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-022.md): Charts are drawn as live themed SVG with hover detail and errors
  - [SwRS-MDOKFSTUDIO-DIAG-023](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-023.md): Chart expressions are evaluated without eval under an unchanged policy
  - [SwRS-MDOKFSTUDIO-DIAG-024](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-024.md): SVG blocks are drawn inline after the sanitizer rebuilt them
  - [SwRS-MDOKFSTUDIO-DIAG-025](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-025.md): A picture takes its colours from the preview theme
  - [SwRS-MDOKFSTUDIO-DIAG-026](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-026.md): A click on a picture opens its source editor
  - [SwRS-MDOKFSTUDIO-DIAG-043](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-043.md): A standalone page draws each diagram kind from its own inlined engine
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-003](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-003.md): Diagrams are drawn once per source and theme, late results dropped
  - [SwRS-MDOKFSTUDIO-DIAG-028](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-028.md): A diagram engine script loads only when the page holds its figure
<!-- okf:links:end -->
