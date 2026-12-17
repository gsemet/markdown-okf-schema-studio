---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-056
uuid: ad8bcf52-75cd-40bb-805e-503d7fc03cc2
title: Markdown OKF Studio declares support for the Agents window
description: When VS Code loads the extension manifest, Markdown OKF Studio
  SHALL declare that it supports the VS Code Agents window, so that VS Code
  enables it there without a user setting.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-001
annotation_exemption: true
exemption_reason: "Declarative: the capabilities.agentsWindow.supported field of package.json.
  No implementation marker is possible; a unit test checks the declaration."
relates_to:
- SwRS-MDOKFSTUDIO-WORK-001
scenarios:
- id: S1
  title: Studio in the Agents window
- id: S2
  title: What VS Code reads
derived_by: []
implemented_in_files: []
tested_in_files:
- test/security/trustReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio declares support for the Agents window

### Normative behavior

When VS Code loads the extension manifest, Markdown OKF Studio SHALL declare that it supports the VS Code Agents window, so that VS Code enables it there without a user setting.

### Scenario S1 (nominal): Studio in the Agents window

- GIVEN the packaged extension installed in VS Code, and no user setting about the Agents window
- WHEN the reader opens the Agents window (the companion window for agent sessions)
- THEN VS Code enables the extension there, because `capabilities.agentsWindow.supported` in package.json is true, and Open With offers Markdown OKF-Schema Studio for a Markdown file

### Scenario S2 (boundary): What VS Code reads

| Input | Outcome |
| --- | --- |
| capabilities.agentsWindow.supported in package.json | true |
| A manifest without the declaration, or with another value | The check fails (VS Code then disables the installed extension in the Agents window unless the user lists it in the extensions.supportAgentsWindow setting) |
| The extension loaded from a development path | Not a test of the declaration: VS Code enables a development extension in the Agents window either way |

### Verification notes

- Method: Unit test "the manifest declares support for the Agents window" in test/security/trustReq.requirements.test.ts, which asserts the declaration in package.json for an extension with a main entry point.
- Method: Manual demonstration on VS Code 1.144: a VSIX without the declaration is absent from the Agents window, the same VSIX with it is enabled and opens a Markdown file through Open With. Not automated: a test host loads the extension from its development path, which skips the gate.
- Criteria: package.json declares capabilities.agentsWindow.supported as true.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-001: the activation events and the manifest contract of the extension

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-001](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-001.md): A writer opens previews beside the editor or as tabs
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-001](SwRS-MDOKFSTUDIO-WORK-001.md): Markdown OKF Studio activates only on its own entry points
<!-- okf:links:end -->
