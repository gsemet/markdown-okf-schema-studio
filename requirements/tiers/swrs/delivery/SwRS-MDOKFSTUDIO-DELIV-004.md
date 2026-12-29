---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-004
uuid: e6ca9a20-ca0d-448d-adaf-4f9e3f1e208b
title: Plugin manifest versions equal the package version
description: "When a release version is set, Markdown OKF Studio SHALL write the same
  version to package.json, package-lock.json, every plugin manifest and any explicit
  Copilot marketplace entry version, and its tag to the Claude Code and Codex catalog
  sources, in one commit with no Signed-off-by trailer, and fail its check when an
  explicit version or tag differs."
project: MDOKFSTUDIO
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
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

When a release version is set, Markdown OKF Studio SHALL write the same version to package.json,
package-lock.json, every plugin manifest and any explicit Copilot marketplace entry version, and
the tag of that version to the sources of the Claude Code and Codex catalogs, in one commit with no
Signed-off-by trailer, and fail its check when an explicit version or tag differs.

### Scenario S1 (nominal): The version commit updates every manifest

- GIVEN a repository whose `package.json`, `package-lock.json`, `plugin.json`, `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json` hold the same version, whose Copilot catalog has either that version or no version, and whose Claude Code and Codex catalogs (`.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json`) name the tag of that version, with no uncommitted edit in those files
- WHEN `scripts/version.py` sets or computes the next version
- THEN the package and plugin manifests and any explicitly versioned marketplace entry hold the new version with LF line endings, on Windows too; an entry without a version stays without one, the `ref` of the Claude Code and Codex catalog sources is `vX.Y.Z` of the new version with no other key changed, and one commit `chore: version X.Y.Z` with no `Signed-off-by` trailer contains the changed version files, without a tag

### Scenario S2 (boundary): Drift and dirty manifests

| Input | Outcome |
| --- | --- |
| a plugin manifest `version` or the Copilot catalog plugin entry `version` differs from `package.json` | the repository check fails |
| a marketplace plugin entry pins a version other than the package version | the repository check fails |
| the `ref` of the Claude Code or Codex catalog source is not `v` + the package version | the repository check fails |
| a plugin manifest or one of the three catalogs has uncommitted edits when the version is set | the script refuses and changes nothing |

### Verification notes

- Method: test/build/test_release.py runs the script in an isolated repository; test/build/test_plugin_manifests.py compares the manifests of the repository with `package.json`; both run in `just release-tests` and `just check`.
- Criteria: Versioned files change in one commit; absent catalog versions stay absent, and any explicit drift or dirty manifest fails.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
