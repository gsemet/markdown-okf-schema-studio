---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-046
uuid: 21ab5c39-7c1e-4b8d-bf76-014d5ab06607
title: The repository check refuses an unallowed detect-secrets finding
description: When the repository check runs, Markdown OKF Studio SHALL run
  detect-secrets on the tracked files of the working tree and on the untracked
  files that git does not ignore, and fail on a finding that the committed
  secrets baseline does not allow.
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
  title: A working tree with no new finding passes
- id: S2
  title: A finding that the baseline does not allow fails the check
- id: S3
  title: An allowed finding passes and the excluded files are not scanned
- id: S4
  title: An allowance that no finding uses is reported only
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/security_scan_summary.py
tested_in_files:
- test/build/test_check_runner.py
- test/build/test_security_scan_summary.py
default_owner_email: gaetan@xeberon.net
---

## The repository check refuses an unallowed detect-secrets finding

### Normative behavior

When the repository check runs, Markdown OKF Studio SHALL run detect-secrets on the tracked files of the working tree and on the untracked files that git does not ignore, and fail on a finding that the committed secrets baseline does not allow.

### Scenario S1 (nominal): A working tree with no new finding passes

- GIVEN a working tree whose detect-secrets findings are all allowed by `.secrets.baseline`, and no untracked file that git does not ignore holds one
- WHEN `just check-secrets` runs, alone or as a step of `just check`
- THEN it prints the summary line `detect-secrets <version>: <n> high (new 0, allowed <n>, stale allowances <n>)` and `check-secrets: passed (blocking findings 0, failures 0)`
- AND it exits with code 0, and the committed `.secrets.baseline` is not rewritten

### Scenario S2 (refusal): A finding that the baseline does not allow fails the check

- GIVEN a finding in a tracked file as it is in the working tree, or in an untracked file that git does not ignore, that `.secrets.baseline` does not allow
- WHEN `just check-secrets` runs
- THEN it prints one line `BLOCKING detect-secrets: <file>:<line>: <type> (not allowed)` for each finding, with `/` in the path on every system
- AND it prints `check-secrets: FAILED (blocking findings <n>, failures <n>)` and exits with a non-zero code
- AND a missing or unreadable report, or a detect-secrets run that exits with a non-zero status, fails it the same way with a `FAILURE detect-secrets:` line

### Scenario S3 (boundary): An allowed finding passes and the excluded files are not scanned

- GIVEN a finding that `.secrets.baseline` lists with `"is_secret": false`, in whatever line of its file
- WHEN `just check-secrets` runs
- THEN the finding is counted as allowed and does not block
- AND the files under `vendor/drawio/` and `vendor/gitleaks/`, and `.secrets.baseline` itself, are not scanned

### Scenario S4 (boundary): An allowance that no finding uses is reported only

- GIVEN an entry of `.secrets.baseline` that no finding of the scan uses
- WHEN `just check-secrets` runs
- THEN it prints `stale allowance (reported): detect-secrets: <file>: <type>`
- AND the allowance does not fail the check

### Verification notes

- Method: `test/build/test_security_scan_summary.py` judges written reports of the working-tree mode of `scripts/security_scan_summary.py` (S1, S2 with a finding found only in the untracked-files report, S3, S4); `test/build/test_check_runner.py` holds the placement of the step in `check`, its exclusion pattern against the one of the committed baseline, and its absence from the static CI jobs; a red case in a tracked file and in a new untracked file shows the `BLOCKING` line in a run of `just check-secrets`.
- Criteria: the exit codes and output lines are those of each scenario.
- The full scan of the committed tree (`just security-scan`) is a separate requirement, judged by the same function; the static CI jobs leave this step to the `security` job.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-006.md): A maintainer builds the extension from pinned dependencies
<!-- okf:links:end -->
