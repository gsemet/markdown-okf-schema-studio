---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-021
uuid: c6976dc3-0663-4a3b-89b8-e1067fe4283a
title: "Chart data files are read through the resource policy"
description: "When a Vega-Lite or Vega chart names a relative data url, Markdown OKF
  Studio SHALL read that file under the include rules, hand its text to the page with
  the chart, and refuse every remote url with a message."
project: MDOKFSTUDIO
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-005
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-008
scenarios:
- id: S1
  title: A relative data file
- id: S2
  title: A remote url
- id: S3
  title: A file outside the folders, missing, too large or of another format
- id: S4
  title: A chart read from a file reads its data next to the file
- id: S5
  title: The contents of a data file are data
- id: S6
  title: A long run of digits in a data cell
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/chartData.ts
- src/core/render/chartInline.ts
- src/core/render/diagramKindSteps.ts
- src/page/modules/vegaChart.ts
tested_in_files:
- test/core/render/chartData.test.ts
- test/core/render/chartRendering.test.ts
- test/core/render/diagramFileLimits.test.ts
- test/core/render/diagramKindsShipped.test.ts
- test/core/render/linearScans.test.ts
- test/core/render/scanEquivalence.test.ts
- test/page/chartCsp.test.ts
- test/page/modules/vegaChart.test.ts
default_owner_email: gaetan@xeberon.net
---

## Chart data files are read through the resource policy

### Normative behavior

When a Vega-Lite or Vega chart names a relative data url, Markdown OKF Studio SHALL read that file under the include rules, hand its text to the page with the chart, and refuse every remote url with a message.

### Scenario S1 (nominal): A relative data file

- GIVEN a document in a workspace folder and a vega-lite chart with data.url data/rows.csv, a file next to the document
- WHEN the preview renders
- THEN the chart element carries the text of the file in data-myst-chart-files under the url as written, the file is a dependency of the render (the preview renders again when it changes), and the page draws the rows of the file; a CSV or TSV file is parsed by the extension without evaluating code, a JSON file as JSON

### Scenario S2 (refusal): A remote url

- GIVEN a chart whose data url starts with https:, http:, file: or //
- WHEN the preview renders and the page draws the chart
- THEN nothing is read and no request is made (connect-src stays none), and the chart shows the message Remote chart data is not loaded followed by the url

### Scenario S3 (refusal): A file outside the folders, missing, too large or of another format

- GIVEN a data url that the allowed-roots rule (SwRS-MDOKFSTUDIO-TRUST-008) refuses, names a missing file, an absolute path or a file larger than 5 MiB, or names a format other than csv, tsv or json
- WHEN the preview renders
- THEN no file text is handed to the page, a warning diagnostic names the refusal, and the chart shows the same message in place of the chart

| Input | Outcome |
| --- | --- |
| data.url with a relative path inside the roots | the text is read, at most 16 files per chart, charged to the include budget |
| a format type of topojson or another unknown type | refused with a message naming the format |
| a csv or tsv file | the first record names the columns; numbers and true or false are typed |

### Scenario S4 (nominal): A chart read from a file reads its data next to the file

- GIVEN a `{vega-lite}` directive or an image link that names a chart file in another folder than the document, and a data url relative to that file
- WHEN the preview renders
- THEN the data file is read next to the chart file (under the same rules as S1 to S3), its text reaches the page in `data-myst-chart-files` with the chart, a data file that is missing is reported with the chart as for a fence, and both files are dependencies of the render

### Scenario S5 (boundary): The contents of a data file are data

- GIVEN a JSON data file whose rows hold a `data` field with a `url`, the file's own name included
- WHEN the preview renders
- THEN the rows are given to the chart as written, no further file is inlined and the preview does not hang

| Input | Outcome |
| --- | --- |
| A JSON data file whose rows name a `data` `url`, itself included | The rows are given to the chart as written; no further file is inlined; the preview does not hang |

### Scenario S6 (boundary): A long run of digits in a data cell

- GIVEN a data file with a cell made of a long run of digits followed by a letter
- WHEN the preview renders the document
- THEN the cell stays text, in time proportional to the text

### Verification notes

- Method: test/core/render/chartData.test.ts (a data file that names itself and a row field that looks like a data source are kept as written)
- Method: test/core/render/chartRendering.test.ts (a relative file is read, a remote url is not, a file outside the folders, a missing file and an absolute path are refused, Restricted Mode)
- Method: test/core/render/chartData.test.ts (the data urls of a specification, remote urls, the CSV reader, the refusal messages)
- Method: test/page/modules/vegaChart.test.ts (a chart draws the rows of a CSV file with new Function refused, the loader serves only what it was given)
- Method: test/page/chartCsp.test.ts (the Vega chart of a real page draws data/series.csv)
- Method: test/core/render/linearScans.test.ts (scenario S6)
- Criteria: A relative data file inside the roots is drawn; every remote url and every refused file shows a message and loads nothing.
- Detail: the data file is limited to 5 MiB and a symbolic link out of the allowed folders is not followed.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-008: the allowed-roots rule, which the chart data files follow

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-005](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-005.md): A writer reads charts and drawings in the page
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-008](../trust/SwRS-MDOKFSTUDIO-TRUST-008.md): A resource reference resolves only to an existing file inside a root
<!-- okf:links:end -->
