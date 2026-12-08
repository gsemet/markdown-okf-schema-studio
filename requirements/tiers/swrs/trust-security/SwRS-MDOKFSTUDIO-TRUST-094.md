---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-094
uuid: 7f28b322-fe37-4277-b86a-094427c599ad
title: The security scan runs the pinned gitleaks on the committed files and the
  packaged extension
description: When the security scan runs, the security scan SHALL run the pinned
  gitleaks binary on the committed files and on the unpacked VSIX, and SHALL
  fail on a finding that no allowance of the gitleaks configuration names by
  file and rule.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-014
scenarios:
- id: S1
  title: A Google API key in a bundle of the VSIX fails the scan
- id: S2
  title: A finding that no allowance names fails the scan
- id: S3
  title: A finding allowed by its file and rule passes
- id: S4
  title: An allowance that no finding uses fails the scan
- id: S5
  title: A scan with no trusted result fails
- id: S6
  title: A downloaded archive that is not the pinned one is refused
- id: S7
  title: The pinned binaries are of the version of the vendored rules
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/gitleaks_scan.py
- scripts/install_gitleaks.py
- scripts/security_scan_summary.py
tested_in_files:
- test/build/test_gitleaks_binary.py
- test/build/test_gitleaks_pin.py
- test/build/test_security_scan_summary.py
default_owner_email: gaetan@xeberon.net
---

## The security scan runs the pinned gitleaks on the committed files and the packaged extension

### Normative behavior

When the security scan runs, the security scan SHALL run the pinned gitleaks binary on the committed files and on the unpacked VSIX, and SHALL fail on a finding that no allowance of the gitleaks configuration names by file and rule.

### Scenario S1 (refusal): A Google API key in a bundle of the VSIX fails the scan

- GIVEN a VSIX whose `extension/out/bundle/x.js` holds a Google API key, on a line that also holds `gitleaks:allow`
- WHEN the gitleaks step unpacks it and runs the installed gitleaks on the unpacked files
- THEN the verdict fails with one blocking line naming `out/bundle/x.js`, the line and the rule `gcp-api-key`
- AND neither the output nor the report holds the key

### Scenario S2 (refusal): A finding that no allowance names fails the scan

- GIVEN a finding whose file and rule no allowance of `.gitleaks.toml` names together
- WHEN the summary judges the report of the committed files or of the unpacked VSIX
- THEN it prints `BLOCKING gitleaks (<scope>): <file>:<line>: <rule>, secret redacted` and exits with a non-zero code

### Scenario S3 (nominal): A finding allowed by its file and rule passes

- GIVEN findings whose file and rule an allowance names, each allowance having its reason, its rules and its anchored paths
- WHEN the summary judges the reports
- THEN it prints `gitleaks: <n> findings in <scope>, <n> allowed` and the findings do not fail the scan

### Scenario S4 (refusal): An allowance that no finding uses fails the scan

- GIVEN an allowance that no finding of the committed files nor of the unpacked VSIX uses
- WHEN the summary of the security scan judges both reports
- THEN it fails, naming the path and the rule as a stale allowance

### Scenario S5 (failure): A scan with no trusted result fails

- GIVEN a scope with no report, or a gitleaks exit status other than 0 (no finding) and 3 (findings)
- WHEN the summary judges the scan
- THEN it fails, naming the missing report or the status

### Scenario S6 (refusal): A downloaded archive that is not the pinned one is refused

| Input | Outcome |
| --- | --- |
| the pinned size and sha256 | only the gitleaks file is written, into `.venv/gitleaks/bin/` |
| another size or another sha256 | exit code 2, nothing written |
| an archive with no gitleaks file, or with a member that would leave the destination folder | exit code 2, nothing written |

### Scenario S7 (boundary): The pinned binaries are of the version of the vendored rules

- GIVEN `vendor/gitleaks/SOURCE.json`
- WHEN its `binaries` are read
- THEN Windows x64, Linux x64 and arm64 and macOS x64 and arm64 each name the official release archive of the version of its `tag`, with a size and a sha256

### Verification notes

- Method: `test/build/test_gitleaks_binary.py` plants a key built at run time in a VSIX written in a temporary folder and runs the installed gitleaks (S1); `just security-scan` runs it, so the CI job `security` does. `test/build/test_security_scan_summary.py` judges written reports (S2 to S5) and `test/build/test_gitleaks_pin.py` installs from archives built at run time and reads the pin (S6, S7); both run with no gitleaks binary.
- Criteria: the exit codes and output lines are those of each scenario.
- Boundary: gitleaks' default configuration reads no font, image, lock file or `node_modules` content; the package step's scan (SwRS-MDOKFSTUDIO-TRUST-093) reads every entry of the VSIX.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-014](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-014.md): The extension is built from pinned dependencies and ships what it loads
<!-- okf:links:end -->
