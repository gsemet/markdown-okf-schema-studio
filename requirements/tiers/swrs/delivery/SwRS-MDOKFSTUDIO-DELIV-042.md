---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-042
uuid: 5417709c-b4a0-4565-bad1-748b6d46de8d
title: The Copilot plugin packages the Studio canvas extension
description: When the Copilot plugin is built or checked, Markdown OKF Studio
  SHALL bundle the canvas extension manifest, runtime entry and browser assets
  under the Copilot extension folder, keep them out of the VSIX, and pass plugin
  checks.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-005
scenarios:
- id: S1
  title: Plugin build bundles the canvas manifest, runtime entry and browser
    assets
- id: S2
  title: The Copilot canvas extension stays excluded from the VS Code VSIX
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- scripts/copilot-canvas.mjs
tested_in_files:
- test/build/test_plugin_manifests.py
---

## The Copilot plugin packages the Studio canvas extension

### Normative behavior

When the Copilot plugin is built or checked, Markdown OKF Studio SHALL bundle the canvas extension manifest, runtime entry and browser assets under the Copilot extension folder, keep them out of the VSIX, and pass plugin checks.

### Scenario S1 (nominal): Plugin build bundles the canvas manifest, runtime entry and browser assets

- GIVEN the repository build outputs for the web host and Copilot canvas runtime
- WHEN the Copilot canvas packaging script builds the plugin extension directory
- THEN the extension folder contains the canvas manifest declaring the Studio canvas and its status, comments and reply actions, the standalone Node runtime entry, and the self-contained Studio browser assets, without shipping unrelated source dependencies

### Scenario S2 (boundary): The Copilot canvas extension stays excluded from the VS Code VSIX

- GIVEN the repository ignore rules for VS Code VSIX packaging and plugin manifest validation
- WHEN the plugin manifest check suite runs
- THEN the Copilot canvas extension directory is excluded from the packaged VSIX while remaining valid for Copilot plugin discovery

### Verification notes

- Method: test
- Criteria: plugin manifest and packaging tests verify the generated canvas manifest, bundled assets and VSIX exclusion

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-005](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-005.md): A writer opens a workspace Markdown document in a Copilot canvas
<!-- okf:links:end -->
