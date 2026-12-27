---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-042
uuid: 5417709c-b4a0-4565-bad1-748b6d46de8d
title: The Copilot plugin packages the Studio canvas extension
description: When the Copilot plugin is built or checked, Markdown OKF Studio
  SHALL bundle its canvas manifest, runtime and browser assets, keep them out of
  the VSIX, pass plugin checks, publish release builds on an append-only branch
  outside the default branch, and pin the release catalog to protected plugin tags.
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
  title: Prepare an immutable plugin candidate from the release source
- id: S4
  title: Promote an accepted candidate and verify the release catalog
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- scripts/copilot-canvas.mjs
- scripts/copilot-plugin-publish.mjs
- scripts/copilot-plugin-release-check.mjs
tested_in_files:
- test/build/test_copilot_plugin_publish.py
- test/build/test_plugin_manifests.py
- test/build/test_release_copilot_plugin_job.py
---

## The Copilot plugin packages the Studio canvas extension

### Normative behavior

When the Copilot plugin is built or checked, Markdown OKF Studio SHALL bundle its canvas manifest,
runtime and browser assets, keep them out of the VSIX, pass plugin checks, publish release builds on
an append-only branch outside the default branch, and pin the release catalog to protected plugin tags.

### Scenario S1 (nominal): Plugin build bundles the canvas manifest, runtime entry and browser assets

- GIVEN the repository build outputs for the web host and Copilot canvas runtime
- WHEN the Copilot canvas packaging script builds the plugin extension directory
- THEN the extension folder contains the canvas manifest declaring the Studio canvas and its status, comments and reply actions, the standalone Node runtime entry, and the self-contained Studio browser assets, without shipping unrelated source dependencies

### Scenario S2 (boundary): The Copilot canvas extension stays excluded from the VS Code VSIX

- GIVEN the repository ignore rules for VS Code VSIX packaging and plugin manifest validation
- WHEN the plugin manifest check suite runs
- THEN the Copilot canvas extension directory is excluded from the packaged VSIX while remaining valid for Copilot plugin discovery

### Scenario S3 (boundary): Prepare an immutable plugin candidate from the release source

- GIVEN a clean release source and a built plugin folder whose version matches the release version, with an existing remote `copilot-plugin` branch
- WHEN candidate preparation runs
- THEN it creates a child of that branch with a tree equal byte for byte to the plugin folder, records the actual source candidate commit, and atomically creates a candidate branch and `copilot-plugin-vX.Y.Z` tag, or `copilot-plugin-vX.Y.Z.N` for a packaging revision, without moving the publication branch
- AND a dry run changes no remote ref or catalog; an existing tag with the same tree is reused, while a tag with another tree, version mismatch, dirty source, missing build, symbolic link or Git LFS pointer is refused

### Scenario S4 (nominal): Promote an accepted candidate and verify the release catalog

- GIVEN an open release PR and a candidate tag whose tree matches the rebuilt PR source
- WHEN the candidate workflow prepares the release
- THEN it adds the existing tag to that PR, dispatches CI, and never opens a second PR; by default promotion is a separate manual dispatch, while automatic promotion occurs only when explicitly selected on that preparation dispatch
- AND promotion checks the current PR head, catalog tag and rebuilt tree, updates `copilot-plugin` by fast-forward only, records acceptance in an immutable tag naming that head, and dispatches CI; a changed PR head invalidates acceptance, and an incompatible branch advance stops promotion
- AND the static release check requires the catalog tag to exist, match the rebuilt plugin and already be in the publication branch, with acceptance for the current PR head; the previously published 1.18.0 tag is the sole acceptance-marker exception; no mode approves or merges the PR, and no store publication is a prerequisite
- AND the workflow records actor, trigger, consent and mode, candidate source, build commit and tree, tag, old and new publication refs, guard results and outcome in its log and audit artifact

### Verification notes

- Method: test
- Criteria: plugin manifest and packaging tests verify the canvas and VSIX exclusion; local Git fixture tests cover candidates, immutable tags, refresh, promotion, audit and refusals; workflow tests check explicit modes and independence from store publication.
- The walks of test/embed/copilotCanvasWalks.test.ts run the built plugin copied to a folder of its own; the walk of path S1 of StRS-MDOKFSTUDIO-DELIV-005 also checks the installed canvas files and that the VSIX holds none of them.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-005](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-005.md): A writer opens a workspace Markdown document in a Copilot canvas
<!-- okf:links:end -->
