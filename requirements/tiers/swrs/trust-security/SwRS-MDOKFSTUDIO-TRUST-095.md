---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-095
uuid: b00613e0-a84f-4c3e-b143-5953739c3752
title: The package step refuses a VSIX entry that is not on the allowlist
description: When the package step has written the VSIX, the package step SHALL
  fail and name each entry of the VSIX that matches no pattern of the package
  content allowlist.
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
  title: A VSIX whose entries are all on the allowlist passes
- id: S2
  title: An entry that is on no pattern fails the package step and is named
- id: S3
  title: The content check and the secret scan both run
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/package-extension.mjs
- scripts/package_content_check.py
tested_in_files:
- test/build/marketplaceReadme.test.ts
- test/build/test_package_content_check.py
default_owner_email: gaetan@xeberon.net
---

## The package step refuses a VSIX entry that is not on the allowlist

### Normative behavior

When the package step has written the VSIX, the package step SHALL fail and name each entry of the VSIX that matches no pattern of the package content allowlist.

### Scenario S1 (nominal): A VSIX whose entries are all on the allowlist passes

- GIVEN a VSIX written by the package step whose entries each match a pattern of `scripts/package-content-allowlist.txt`
- WHEN the package step checks its entries
- THEN the check prints `package content check: <n> entries checked, all on the allowlist`, `n` being the number of entries of the VSIX
- AND the check does not fail the package step

### Scenario S2 (refusal): An entry that is on no pattern fails the package step and is named

- GIVEN a VSIX with an entry outside `extension/out/` that matches no pattern of the allowlist
- WHEN the package step checks its entries
- THEN the check prints one line naming that entry, then the count of unexpected entries
- AND the package step exits with a non-zero code

### Scenario S3 (boundary): The content check and the secret scan both run

| Outcome of the secret scan | Outcome of the content check | Package step |
| --- | --- | --- |
| no finding | every entry on the allowlist | exits with code 0 |
| a finding | every entry on the allowlist | the content check still runs; non-zero exit |
| no finding | an unexpected entry | the secret scan still runs; non-zero exit |

A VSIX or an allowlist the check cannot read makes it exit with code 2.

### Verification notes

- Method: the pytest file `test/build/test_package_content_check.py` runs the check on VSIX files written in a temporary folder (S1, S2, unreadable inputs); `test/build/marketplaceReadme.test.ts` runs the package step with both checks replaced by scripts that record their arguments and exit with a chosen code (S3).
- Criteria: the exit codes and output lines are those of each scenario.
- A pattern is the full name of an entry; `*` stays inside one folder, `**` does not, and every other character stands for itself.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-014](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-014.md): The extension is built from pinned dependencies and ships what it loads
<!-- okf:links:end -->
