---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-042
uuid: 5417709c-b4a0-4565-bad1-748b6d46de8d
title: The Copilot plugin packages the Studio canvas extension
description: When the Copilot plugin is built or checked, Markdown OKF Studio
  SHALL bundle the canvas extension manifest, runtime entry and browser assets
  under the Copilot extension folder, keep them out of the VSIX, and pass plugin
  checks, and put a published release's build on an append-only branch outside
  the history of the default branch.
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
- id: S3
  title: Publishing a release tag puts its plugin build on the append-only
    copilot-plugin branch
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- scripts/copilot-canvas.mjs
- scripts/copilot-plugin-publish.mjs
tested_in_files:
- test/build/test_copilot_plugin_publish.py
- test/build/test_plugin_manifests.py
- test/build/test_release_copilot_plugin_job.py
---

## The Copilot plugin packages the Studio canvas extension

### Normative behavior

When the Copilot plugin is built or checked, Markdown OKF Studio SHALL bundle the canvas extension manifest, runtime entry and browser assets under the Copilot extension folder, keep them out of the VSIX, and pass plugin checks, and put a published release's build on an append-only branch outside the history of the default branch.

### Scenario S1 (nominal): Plugin build bundles the canvas manifest, runtime entry and browser assets

- GIVEN the repository build outputs for the web host and Copilot canvas runtime
- WHEN the Copilot canvas packaging script builds the plugin extension directory
- THEN the extension folder contains the canvas manifest declaring the Studio canvas and its status, comments and reply actions, the standalone Node runtime entry, and the self-contained Studio browser assets, without shipping unrelated source dependencies

### Scenario S2 (boundary): The Copilot canvas extension stays excluded from the VS Code VSIX

- GIVEN the repository ignore rules for VS Code VSIX packaging and plugin manifest validation
- WHEN the plugin manifest check suite runs
- THEN the Copilot canvas extension directory is excluded from the packaged VSIX while remaining valid for Copilot plugin discovery

### Scenario S3 (boundary): Publishing a release tag puts its plugin build on the append-only copilot-plugin branch

- GIVEN a built plugin folder whose version is the release tag's version, and a remote that has the `copilot-plugin` branch or not
- WHEN the owner publishes the tag with the publication script (locally as a dry run, or through the release workflow dispatch `publish=copilot-plugin`)
- THEN the first publication is an orphan commit and each later one a child of the previous tip, so the branch only moves forward and `main` never holds the build; the commit's tree is the plugin folder byte for byte, with the canvas manifest, the runtime entry and the built assets; the commit is tagged `copilot-plugin-vX.Y.Z`; a dry run changes no branch or tag and pushes nothing; the same tree twice changes nothing; and a tag already published with another tree, a version that is not the tag's, a missing runtime file or a Git LFS pointer is refused

### Verification notes

- Method: test
- Criteria: plugin manifest and packaging tests verify the generated canvas manifest, bundled assets and VSIX exclusion; the publication tests run the script against a temporary repository and a bare remote and check the parents, the tree, the tag and the refusals; the workflow tests check that only the owner's dispatch runs the publication job, with write access to contents

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-005](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-005.md): A writer opens a workspace Markdown document in a Copilot canvas
<!-- okf:links:end -->
