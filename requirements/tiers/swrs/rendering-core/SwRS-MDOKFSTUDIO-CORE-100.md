---
type: SwRS
id: SwRS-MDOKFSTUDIO-CORE-100
uuid: b8fb20eb-0fea-4271-ae93-eb08385930b8
title: The published site shows the performance KPI scores of its heavy run
description: When a maintainer builds the Pages site, the site SHALL hold a
  Performance page that shows, for each KPI of the latest heavy run's kpi.json,
  the median time, the maximum, their ratio and whether the maximum is met.
project: markdown-okf-schema-studio
scope: rendering-core
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-CORE-008
scenarios:
- id: S1
  title: The scores of a heavy run
- id: S2
  title: No performance run
- id: S3
  title: A KPI over its maximum
- id: S4
  title: A report the page cannot read
verification_method: test
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- test/site/buildSite.ts
- test/site/perfPage.ts
tested_in_files:
- test/site/perfPage.test.ts
- test/site/videoGalleryPage.test.ts
default_owner_email: gaetan@xeberon.net
---

## The published site shows the performance KPI scores of its heavy run

### Normative behavior

When a maintainer builds the Pages site, the site SHALL hold a Performance page that shows, for each KPI of the latest heavy run's kpi.json, the median time, the maximum, their ratio and whether the maximum is met.

### Scenario S1 (nominal): The scores of a heavy run

- GIVEN reports whose `perf/kpi.json`, of schema 1, holds every KPI of `PERF_KPIS`
- WHEN the site is built
- THEN `performance.html` shows the short commit, the run id linked to its Actions run (plain text for a `local` run), the date and the machine, then one row per KPI in `PERF_KPIS` order with its median, its maximum, its ratio with two decimals and "met", its title linked to the page of its requirement when the requirements report holds that requirement as active

### Scenario S2 (boundary): No performance run

- GIVEN reports without `perf/kpi.json`
- WHEN the site is built
- THEN the build passes, `performance.html` says "No performance run in these reports." and `site-manifest.json` holds `"performance": false`

### Scenario S3 (boundary): A KPI over its maximum

- GIVEN a `perf/kpi.json` where one KPI is over its maximum
- WHEN the site is built
- THEN the row of that KPI reads "over its maximum" and is marked

### Scenario S4 (refusal): A report the page cannot read

- GIVEN a `perf/kpi.json` that is not JSON, has another schema, names a KPI that `PERF_KPIS` does not have, lists a KPI twice, lacks one it has, or holds a `medianMs`, `maximumMs` or `ratio` that is not a number (`null` included) or a `met` that is not a boolean
- WHEN the site is built
- THEN the build fails with an error that names `perf/kpi.json` and the reason

### Verification notes

- Method: test
- Criteria: the unit tests of `test/site/perfPage.test.ts`, on a `kpi.json` written by the shipped campaign from the shipped `PERF_KPIS`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-CORE-008](../../strs/rendering-core/StRS-MDOKFSTUDIO-CORE-008.md): A reviewer reads the published site and its requirements
<!-- okf:links:end -->
