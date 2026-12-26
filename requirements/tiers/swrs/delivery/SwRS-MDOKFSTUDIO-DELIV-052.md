---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-052
uuid: f4875c95-ea41-44f9-8d3b-cd39c57c1f0f
title: The audit covers every shipped npm package
description: When the dependency audit runs, Markdown OKF Studio SHALL fail on
  each high or critical advisory of an npm package version whose code is in the
  VSIX, the embed package or the Copilot canvas plugin, development dependencies
  included, and on each record of the audit that is no longer right.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
scenarios:
- id: S1
  title: The lists hold what ships
- id: S2
  title: A JavaScript file that no recorded build accounts for
- id: S3
  title: A high or critical advisory on a shipped version
- id: S4
  title: An advisory that does not block
- id: S5
  title: A record that is no longer right
- id: S6
  title: No answer to judge
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/audit-shipped.mjs
- scripts/shipped-list.mjs
tested_in_files:
- test/build/auditShipped.test.ts
- test/embed/shippedLists.test.ts
default_owner_email: gaetan@xeberon.net
---

## The audit covers every shipped npm package

### Normative behavior

When the dependency audit runs, Markdown OKF Studio SHALL fail on each high or critical advisory of an npm package version whose code is in the VSIX, the embed package or the Copilot canvas plugin, development dependencies included, and on each record of the audit that is no longer right.

### Scenario S1 (nominal): The lists hold what ships

- GIVEN the three builds of the current sources: the VSIX, the embed package and the Copilot canvas plugin
- WHEN each writes its list from its esbuild metafiles
- THEN each list names, by name and version, the npm packages whose code is in its output, development dependencies included
- AND a package that only one of the three holds is in that list alone

### Scenario S2 (refusal): A JavaScript file that no recorded build accounts for

- GIVEN a JavaScript file a build writes for one of the three that no recorded build accounts for
- WHEN the audit reads the lists
- THEN it fails and names the file

### Scenario S3 (nominal): A high or critical advisory on a shipped version

- GIVEN a high or critical advisory whose range holds a version that ships
- WHEN the audit judges the advisories
- THEN it fails, whether or not the advisory is recorded, and names the advisory, its severity and link, the package and version and where it ships

### Scenario S4 (nominal): An advisory that does not block

| Advisory | Outcome |
| --- | --- |
| below high, on a shipped version | printed, passes |
| recorded, on the recorded version, which does not ship | printed as recorded, passes |
| below high, new on a recorded package that does not ship | printed, passes |
| any severity, on a package that neither ships nor has a record | printed, passes |
| none for a record that matches no advisory any more | the record is printed, passes |

### Scenario S5 (refusal): A record that is no longer right

| Case | Outcome |
| --- | --- |
| a new high or critical advisory on a recorded package that does not ship | fails |
| the recorded advisory applies to a version that no record names, whatever its severity | fails |
| the recorded advisory still applies and the recorded package version now ships | fails: the proof is false |

A failure on a record names the record and what to correct.

### Scenario S6 (boundary): No answer to judge

- GIVEN a registry that gives no usable report, or an advisory range or a version that semver cannot read
- WHEN the audit runs
- THEN it fails: it says that the audit did not run, or names the advisory and the range or version, and never skips it

### Verification notes

- Method: test/build/auditShipped.test.ts runs the judgement on prepared npm reports and lists (S3, S4, S5, S6) and the list step on temporary folders (S2); test/embed/shippedLists.test.ts reads the lists the real builds of the embed test wrote (S1).
- Criteria: the failure and printed lines are those of each scenario.
- Semver reads ranges with `includePrerelease` and `loose`, so an installed pre-release inside a range is affected.
- Only the advisories of a package itself count: an entry of the report that only names the dependency that carries one adds nothing.
- Boundary: the lists hold npm packages; the vendored draw.io viewer is unknown to npm.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-006.md): A maintainer builds the extension from pinned dependencies
<!-- okf:links:end -->
