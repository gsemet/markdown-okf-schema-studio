---
type: SwRS
id: SwRS-MDOKFSTUDIO-CORE-075
uuid: e6ca9a20-ca0d-448d-adaf-4f9e3f1e208b
title: Plugin manifest versions equal the package version
description: When a release version is set, the version script SHALL write the
  same version to package.json, package-lock.json, every plugin manifest and the
  plugin entry of the GitHub Copilot marketplace catalog in one commit with no
  Signed-off-by trailer, and the repository check SHALL fail when any of these
  versions differs from package.json.
project: MDOKFSTUDIO
scope: rendering-core
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-CORE-007
scenarios:
- id: S1
  title: The version commit updates every manifest
- id: S2
  title: Drift and dirty manifests
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/version.py
tested_in_files:
- test/build/test_plugin_manifests.py
- test/build/test_release.py
default_owner_email: gaetan@xeberon.net
---

## Plugin manifest versions equal the package version

### Normative behavior

When a release version is set, the version script SHALL write the same version to package.json, package-lock.json, every plugin manifest and the plugin entry of the GitHub Copilot marketplace catalog in one commit `chore: version X.Y.Z` with no `Signed-off-by` trailer, and the repository check SHALL fail when any of these versions differs from package.json.

### Scenario S1 (nominal): The version commit updates every manifest

- GIVEN a repository whose `package.json`, `package-lock.json`, `plugin.json`, `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json` and the plugin entry of `.github/plugin/marketplace.json` hold the same version and have no uncommitted edit
- WHEN `scripts/version.py` sets or computes the next version
- THEN the six files hold the new version with LF line endings, on Windows too, and one commit `chore: version X.Y.Z` with no `Signed-off-by` trailer contains exactly those six files, without a tag

### Scenario S2 (boundary): Drift and dirty manifests

| Input | Outcome |
| --- | --- |
| a plugin manifest `version` or the Copilot catalog plugin entry `version` differs from `package.json` | the repository check fails |
| a marketplace plugin entry pins a version other than the package version | the repository check fails |
| a plugin manifest or the Copilot catalog has uncommitted edits when the version is set | the script refuses and changes nothing |

### Verification notes

- Method: test/build/test_release.py runs the script in an isolated repository; test/build/test_plugin_manifests.py compares the manifests of the repository with `package.json`; both run in `just release-tests` and `just check`.
- Criteria: All six files change in one commit; any drift or dirty manifest fails.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-CORE-007](../../strs/rendering-core/StRS-MDOKFSTUDIO-CORE-007.md): A maintainer ships a version only after green checks and reviewed release notes
<!-- okf:links:end -->
