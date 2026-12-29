---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-003
uuid: 1ac757a9-5c21-4fd4-ba10-325a93a0f5ed
title: The agent skills are packaged as an installable agent plugin
description: "When the repository is checked, Markdown OKF Studio SHALL provide the
  plugin and marketplace manifests of Claude Code, Codex and GitHub Copilot, keep one
  source folder for each skill, pin each marketplace to a tag (a protected plugin
  tag for Copilot, the release tag for Claude Code and Codex), and keep the manifests
  out of the VSIX."
project: MDOKFSTUDIO
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-001
scenarios:
- id: S1
  title: One skill tree for every host
- id: S2
  title: Refusals
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/version.py
- skills/writing-for-markdown-okf-schema-studio/SKILL.md
tested_in_files:
- test/build/test_plugin_manifests.py
default_owner_email: gaetan@xeberon.net
---

## The agent skills are packaged as an installable agent plugin

### Normative behavior

When the repository is checked, Markdown OKF Studio SHALL provide the plugin and marketplace
manifests of Claude Code, Codex and GitHub Copilot, keep one source folder for each skill, pin each
marketplace to a tag of the GitHub repository (a protected plugin tag for Copilot, the release tag
for Claude Code and Codex), and keep the manifests out of the VSIX.

### Scenario S1 (nominal): One skill tree for every host

- GIVEN the repository root with `plugin.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.codex-plugin/plugin.json`, `.agents/plugins/marketplace.json` and `.github/plugin/marketplace.json`
- WHEN the manifests are read
- THEN they all name the plugin `markdown-okf-schema-studio`, the Claude Code and GitHub Copilot marketplaces are both named `markdown-okf-schema-studio`, the Claude Code and Codex marketplaces name the release tag `vX.Y.Z` of the `package.json` version in the GitHub repository, the Copilot marketplace names a `copilot-plugin-vX.Y.Z` or `copilot-plugin-vX.Y.Z.N` tag of the GitHub repository, no manifest redirects the skill location, `plugin.json` validates against the pinned Agent Plugins 1.0.0 JSON Schema, and exactly one `skills/writing-for-markdown-okf-schema-studio/SKILL.md` and exactly one `skills/review/SKILL.md` exist in the source tree
- AND the `interface` object of `.codex-plugin/plugin.json` holds non-empty `displayName`, `shortDescription`, `longDescription`, `developerName` and `category` texts, a non-empty `capabilities` list of values among `Interactive`, `Read` and `Write`, `https://` addresses in `websiteURL`, `privacyPolicyURL` and `termsOfServiceURL`, and, in `composerIcon`, `logo` and a non-empty `screenshots` list, paths that start with `./`, stay inside the repository and name tracked files

### Scenario S2 (boundary): Refusals

| Input | Outcome |
| --- | --- |
| `plugin.json` carries a key the Agent Plugins schema does not define | the schema check fails |
| the Copilot catalog lacks `name`, `owner.name` or a plugin `name` or `source`, has a name that is not kebab-case or longer than 64 characters, a plugin description longer than 1024 characters, or a `$schema` key | the check fails (Copilot CLI `marketplace.json` reference) |
| the Copilot source is not the GitHub repository pinned to a plugin publication tag, or the entry has an explicit version | the check fails |
| the Claude Code or Codex source is not this GitHub repository pinned to the tag `v` + the `package.json` version (a folder, a branch, another repository or another version) | the check fails |
| a second `SKILL.md` of the writing skill exists in the repository | the check fails (no copy) |
| a second `SKILL.md` of the review skill exists in the repository | the check fails (no copy) |
| a field of the Codex `interface` object is missing | the check fails, naming the field |
| a Codex capability is not `Interactive`, `Read` or `Write` | the check fails |
| a Codex asset or screenshot path is absolute, leaves the repository, does not start with `./` or names no tracked file | the check fails |
| `.vscodeignore` does not exclude `plugin.json`, `.claude-plugin/**`, `.codex-plugin/**` or `.agents/**` | the check fails (the VSIX would ship them) |

### Verification notes

- Method: test/build/test_plugin_manifests.py validates `plugin.json` against the pinned schema in test/fixtures/agent-plugins/, the Copilot catalog against the fields of the Copilot CLI plugin reference, the Claude Code and Codex catalog sources against the release tag of `package.json`, and the Codex manifest against its required `interface` fields, with refusals on changed copies of the shipped file; `claude plugin validate . --strict` checks the Claude Code plugin and marketplace.
- Criteria: The schema validates, the Codex interface object is complete and its assets are tracked files, the names and paths agree, one tree of each skill exists, and the VSIX excludes the manifests.
- Statement before the rewrite, kept for its details: When the repository is checked, the packaging SHALL provide a Claude Code plugin and marketplace, an Agent Plugins 1.0.0 plugin.json valid against its published JSON Schema, a Codex marketplace, a Codex plugin manifest with a complete interface object and a GitHub Copilot marketplace catalog, all resolving to the single folder of each skill (the writing skill and the review skill) with no copy, and SHALL keep the manifests out of the VSIX.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-001](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-001.md): An agent writes Markdown for Studio with the shipped writing skill
<!-- okf:links:end -->
