---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-217
uuid: e2761fbf-73bd-4e79-a497-55cb06d8b55e
title: A changed API snapshot needs an Embedding API section in the notes of an
  untagged version
description: While the current version has no tag, the release notes check SHALL
  refuse release notes with no Embedding API section when docs/embed/api.d.ts
  differs from its content at the previous version tag.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: A changed snapshot with no Embedding API section is refused
- id: S2
  title: A changed snapshot with the section is accepted
- id: S3
  title: An unchanged snapshot, or a tagged version, needs no section
derived_by: []
implemented_in_files:
- scripts/release_notes.py
tested_in_files:
- test/build/test_release.py
default_owner_email: gaetan@xeberon.net
---

## A changed API snapshot needs an Embedding API section in the notes of an untagged version

### Normative behavior

While the current version has no tag, the release notes check SHALL refuse release notes with no Embedding API section when docs/embed/api.d.ts differs from its content at the previous version tag.

### Scenario S1 (refusal): A changed snapshot with no Embedding API section is refused

- GIVEN docs/embed/api.d.ts differs from its content at the last version tag and the current version has no tag
- WHEN the release notes check runs on notes with no Embedding API section
- THEN it fails and names the section and the tag

### Scenario S2 (nominal): A changed snapshot with the section is accepted

- GIVEN the same snapshot and notes with an Embedding API section
- WHEN the check runs
- THEN it passes

### Scenario S3 (boundary): An unchanged snapshot, or a tagged version, needs no section

- GIVEN an unchanged snapshot, or a current version that has its tag
- WHEN the check runs
- THEN it asks for no Embedding API section

### Verification notes

- Method: automated tests: `scripts/release_notes.py --check` over scratch repositories (`test/build/test_release.py`).
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
