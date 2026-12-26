---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-051
uuid: 9778cf72-e975-4449-82e9-c2e6dd904731
title: Git shows a change to a vendored pin as a text diff
description: When git compares two versions of a vendored file, Markdown OKF
  Studio SHALL have git show the old and new lines of every file but the large
  minified ones.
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
  title: Only the minified files are without a diff
- id: S2
  title: A changed pin shows its lines
- id: S3
  title: A changed minified file
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/security/vendorAttributes.markers.ts
tested_in_files:
- test/build/repositoryFiles.test.ts
default_owner_email: gaetan@xeberon.net
---

## Git shows a change to a vendored pin as a text diff

### Normative behavior

When git compares two versions of a vendored file, Markdown OKF Studio SHALL have git show the old and new lines of every file but the large minified ones.

### Scenario S1 (nominal): Only the minified files are without a diff

- GIVEN the attribute rules of the repository
- WHEN git reads the attributes of every tracked file of vendor/
- THEN the diff attribute is unset for vendor/drawio/stencils.min.js and vendor/drawio/viewer-static.min.js and for no other file
- AND every file has the text attribute unset, so that no line ending is converted, and is marked as vendored

### Scenario S2 (nominal): A changed pin shows its lines

- GIVEN a repository with the attribute rules, where vendor/drawio/SOURCE.json and vendor/gitleaks/SOURCE.json are tracked
- WHEN a line of each changes and git compares the two versions
- THEN each diff is a text diff with the old line and the new line

### Scenario S3 (boundary): A changed minified file

- GIVEN the same repository, where vendor/drawio/viewer-static.min.js is tracked
- WHEN its content changes and git compares the two versions
- THEN git reports that the binary files differ and shows no line of the file

### Verification notes

- Method: test/build/repositoryFiles.test.ts reads the .gitattributes of the repository: it asks git for the diff, text and linguist-vendored attributes of every tracked file of vendor/ (S1), and compares two versions of the two pin files and of a minified viewer in a temporary repository (S2, S3). The configuration and attribute files of the machine are left out.
- Criteria: the attributes and the diff output are those of each scenario.
- Boundary: the evidence covers git only, not how a forge displays a diff.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-006.md): A maintainer builds the extension from pinned dependencies
<!-- okf:links:end -->
