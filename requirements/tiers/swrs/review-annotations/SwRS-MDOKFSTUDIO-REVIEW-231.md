---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-231
uuid: bf48d7e5-3a69-44c5-a65e-9eaa128225a1
title: Selection and comment creation on a large document stay under their
  maximums
description: While the generated issue 547 document is shown in the preview of a
  real VS Code window on the CI runner, the extension SHALL show the Comment
  button after a selection and draw the highlight of a new comment, each within
  a maximum median time, measured over three window launches.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
scenarios:
- id: S1
  title: Text selection
- id: S2
  title: Comment creation
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/commentCompose.ts
- src/session/features/comments.ts
tested_in_files:
- test/build/perfKpi.test.ts
- test/integration/perfKpiCampaign.ts
default_owner_email: gaetan@xeberon.net
---

## Selection and comment creation on a large document stay under their maximums

### Normative behavior

While the generated issue 547 document is shown in the preview of a real VS Code window on the CI runner, the extension SHALL show the Comment button after a selection and draw the highlight of a new comment, each within a maximum median time, measured over three window launches.

### Scenario S1 (nominal): Text selection

- GIVEN the generated issue 547 document (test/probe/perf547Document.ts) in the preview of a real VS Code window on the CI runner (ubuntu-latest, virtual screen)
- WHEN text selections end by a mouse release, over three window launches
- THEN the median time from the release to the Comment button shown is at most 40 ms

### Scenario S2 (nominal): Comment creation

- GIVEN the generated issue 547 document (test/probe/perf547Document.ts) in the preview of a real VS Code window on the CI runner (ubuntu-latest, virtual screen)
- WHEN new comments are saved, over three window launches
- THEN the median time from the click on Save to the new highlight drawn is at most 1170 ms

### Rationale

Each maximum is twice the pooled median of three calibration runs of the `perf` job on the CI runner, rounded up to 10 ms: a wide margin that keeps a noisy hosted runner from turning the job red. The three runs are 47680158592 (AMD EPYC 9V74 80-Core), 47680166332 (AMD EPYC 7763 64-Core) and 47680174332 (AMD EPYC 9V45 96-Core), each with three window launches. The margin is the maximum over the pooled median; the headroom is the maximum over the slowest run median.

- S1, text selection: run medians 17.9, 17.25 and 17.75 ms; pooled median 17.65 ms; maximum 40 ms; margin 2.27; headroom 2.23.
- S2, comment creation: run medians 549.6, 868.7 and 448.1 ms; pooled median 584.5 ms; maximum 1170 ms; margin 2; headroom 1.35. The runs differ by a factor of 1.9 (the 7763 runner is the slowest), so the headroom is the narrowest of the two; a red on this path is first read against the CPU model of the run.

The same figures are in the comment of `PERF_KPIS` (test/shared/perfKpi.ts). A machine other than the CI runner compares, it does not judge.

### Verification notes

- Method: test. The `perf` job of CI runs `just ci-perf`: three launches of the scenario perf-547 (test/integration/perf547.ts), then `test/integration/perfKpiCampaign.ts --enforce` scores the pooled samples of each path with `test/shared/perfKpi.ts`.
- Criteria: `just ci-perf` in the `perf` job; each median is at most its maximum, and the two numbers of this requirement equal the `maximumMs` of `PERF_KPIS`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
