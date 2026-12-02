---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-093
uuid: 4a5bb1c8-09ce-46bf-87dc-96f700e82b43
title: The package step refuses a VSIX that holds a secret
description: When the package step has written the VSIX, the package step SHALL
  scan every entry of the VSIX with the vendored gitleaks rules and the two
  marketplace token rules, and SHALL fail on a finding.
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
  title: Every entry of the VSIX is scanned and holds no secret
- id: S2
  title: An entry holding a Google API key fails the package step
- id: S3
  title: Long lines, binary entries and suppression markers are scanned, and a
    changed rules file stops the scan
- id: S4
  title: The files the package ships hold no finding
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/package-extension.mjs
- scripts/package_secret_scan.py
tested_in_files:
- test/build/test_package_secret_scan.py
- test/security/builtPackage.test.ts
default_owner_email: gaetan@xeberon.net
---

## The package step refuses a VSIX that holds a secret

### Normative behavior

When the package step has written the VSIX, the package step SHALL scan every entry of the VSIX with the vendored gitleaks rules and the two marketplace token rules, and SHALL fail on a finding.

### Scenario S1 (nominal): Every entry of the VSIX is scanned and holds no secret

- GIVEN the VSIX written by the package step
- WHEN the package step scans every entry of it with the vendored gitleaks rules at their recorded sha256, without `generic-api-key`, and with the two marketplace token rules
- THEN the scan prints `package secret scan: no finding in <m> files (<k> rules)`, `m` being the number of entries of the VSIX
- AND the package step exits with code 0

### Scenario S2 (refusal): An entry holding a Google API key fails the package step

- GIVEN a VSIX with an entry whose line 3 holds a Google API key
- WHEN the package step scans it
- THEN the scan prints one line naming the rule `gcp-api-key`, the entry and the line, and the secret only by its first three and last three characters
- AND the last line of the scan counts one finding and the package step exits with a non-zero code

### Scenario S3 (boundary): Long lines, binary entries and suppression markers are scanned, and a changed rules file stops the scan

| Input | Outcome |
| --- | --- |
| a key in a font entry, or in a line of 20000 characters with no space | found |
| a key in a line that holds a suppression marker such as `gitleaks:allow` | found |
| a line in the shape of a generic API key, which the scan does not look for | no finding |
| a vendored rules file whose sha256 differs from the recorded one | exit code 2 with no scan, naming the mismatch |

### Scenario S4 (nominal): The files the package ships hold no finding

- GIVEN the files the package ships, built at the head under test
- WHEN `just check` scans them with the same rules
- THEN the scan finds nothing, and the Excalidraw drawer holds no Firebase configuration of excalidraw.com

### Verification notes

- Method: the pytest file `test/build/test_package_secret_scan.py` plants keys built at run time in a VSIX written in a temporary folder and runs the scanner on it (S1, S2, S3); `test/security/builtPackage.test.ts` builds the bundles, lists the files the package ships and runs the scanner on them (S4).
- Criteria: the scanner exit code and its output lines are those of each scenario.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-014](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-014.md): The extension is built from pinned dependencies and ships what it loads
<!-- okf:links:end -->
