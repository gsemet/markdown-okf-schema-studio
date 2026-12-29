---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-053
uuid: 6e5b4dcf-9b84-4d82-aef0-b141842344fa
title: The requirements lint refuses a path or a scenario with no test
description: When a maintainer runs the requirements lint, Markdown OKF Studio
  SHALL fail and name each use case path with no test or no acceptance, unless
  the use case is waived, and each behaviour scenario with no test, unless the
  behaviour is exempt from markers.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: Everything is marked
- id: S2
  title: A path with no "Tested by"
- id: S3
  title: A path with no "Accepted by"
- id: S4
  title: A scenario with no test
- id: S5
  title: A waived use case and an exempt behaviour pass
- id: S6
  title: A blank reason does not count
- id: S7
  title: A use case that declares no path
- id: S8
  title: Another coverage mode, or an input that cannot be read
derived_by: []
implemented_in_files:
- scripts/check_scenario_coverage.py
tested_in_files:
- test/build/test_check_scenario_coverage.py
default_owner_email: gaetan@xeberon.net
---

## The requirements lint refuses a path or a scenario with no test

### Normative behavior

When a maintainer runs the requirements lint, Markdown OKF Studio SHALL fail and name each use case path with no test or no acceptance, unless the use case is waived, and each behaviour scenario with no test, unless the behaviour is exempt from markers.

### Scenario S1 (nominal): Everything is marked

- GIVEN a bundle in the coverage mode `linked-swrs-and-acceptance-paths` whose live use cases each have a
  test and an acceptance for every declared path, whose live behaviours each have a test for every declared
  scenario, and a retired requirement with no marker
- WHEN the requirements lint runs
- THEN the check passes and ends with `scenario coverage: <n> use cases, <p> paths tested and accepted, <w>
  waived; <s> scenarios tested`, the retired requirement not counted

### Scenario S2 (refusal): A path with no "Tested by"

- GIVEN a use case that is not waived, with a declared path no `@tests_req` marker names
- WHEN the requirements lint runs
- THEN it fails and prints `<file>: <StRS-ID>: paths with no "Tested by": <paths>`, one line for the use
  case

### Scenario S3 (refusal): A path with no "Accepted by"

- GIVEN a use case that is not waived, with a declared path no `@accepts_req` marker names
- WHEN the requirements lint runs
- THEN it fails and prints `<file>: <StRS-ID>: paths with no "Accepted by": <paths>`, one line for the use
  case

### Scenario S4 (refusal): A scenario with no test

- GIVEN a behaviour that is not exempt, with a declared scenario no `@tests_req` marker names
- WHEN the requirements lint runs
- THEN it fails and prints `<file>: <SwRS-ID>: scenarios with no test: <scenarios>`, one line for the
  behaviour

### Scenario S5 (boundary): A waived use case and an exempt behaviour pass

- GIVEN a use case with `acceptance_exemption: true` and a reason, and a behaviour with
  `annotation_exemption: true` and a reason, none of them named by a marker
- WHEN the requirements lint runs
- THEN the check passes, counts the use case as waived and counts neither its paths nor the scenarios of
  the behaviour

### Scenario S6 (refusal): A blank reason does not count

- GIVEN a use case or a behaviour whose waiver or exemption has no reason, or a blank one, and no marker
- WHEN the requirements lint runs
- THEN it fails and names its paths or its scenarios, as for any other requirement

### Scenario S7 (refusal): A use case that declares no path

- GIVEN a live use case with no `scenarios:`, waived or not
- WHEN the requirements lint runs
- THEN it fails and prints `<file>: <StRS-ID>: no scenarios: declared`

### Scenario S8 (failure): Another coverage mode, or an input that cannot be read

- GIVEN a `config.yml` in another coverage mode, a trace that is missing or cannot be read, or a
  requirement file that cannot be read, such as one whose frontmatter is never closed
- WHEN the check runs
- THEN it exits 2 with one line that says why and names the file, and never passes

### Verification notes

- Method: test/build/test_check_scenario_coverage.py, on small prepared bundles and traces, since the
  shipped bundle holds no refusal; the shipped bundle is checked by `just requirements-lint` itself, and a
  case reads the justfile for the two lines of the recipe.
- Criteria: scripts/check_scenario_coverage.py reads the coverage mode and the requirements of the bundle
  and the `scenario_markers` of `okfreq trace --json`. It exits 1 when it prints a refusal, 2 when it
  cannot judge and 0 otherwise. It names no requirement and no test folder: where a marker may sit is held
  by `just check-markers`. The count of tested scenarios is that of the live behaviours that are not
  exempt.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
