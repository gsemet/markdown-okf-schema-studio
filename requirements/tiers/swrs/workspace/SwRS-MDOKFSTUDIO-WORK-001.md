---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-001
uuid: 17d05bcd-1f17-46dd-91d8-0ebe90496ad2
title: "Markdown OKF Studio activates only on its own entry points"
description: "When VS Code loads the extension manifest, Markdown OKF Studio SHALL
  declare as its only activation events its two commands, its Open With editor, its
  preview panel serializer and the Markdown language, and start only its registrations
  and the editor association restore at activation."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-001
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-WORK-056
scenarios:
- id: S1
  title: A Studio command runs
- id: S2
  title: A Markdown file alone
- id: S3
  title: Manifest contract
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/extension.ts
- src/host-vscode/activation.ts
tested_in_files:
- test/host/openAtLine.test.ts
- test/security/lifeReq.requirements.test.ts
- test/security/package-contract.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Markdown OKF Studio activates only on its own entry points

### Normative behavior

When VS Code loads the extension manifest, Markdown OKF Studio SHALL declare as its only activation
events its two commands, its Open With editor, its preview panel serializer and the Markdown
language, and start only its registrations and the editor association restore at activation.

### Scenario S1 (nominal): A Studio command runs

- GIVEN VS Code started and no Studio entry point used yet
- WHEN the reader runs Open Preview to Side from the Command Palette
- THEN the extension activates and the command runs

### Scenario S2 (boundary): A Markdown file alone

- GIVEN VS Code started with a Markdown file open in a text editor and no Studio entry point used
- WHEN the reader only reads and edits the file
- THEN the extension activates through onLanguage:markdown but starts no service: no engine warm-up, no stem-root or conf.py watcher and no diagnostics until the first Studio preview (host test "an activation with no preview starts no service, the first preview starts them once, a second one does not again"); package.json lists the five activation events, onLanguage:markdown is the only language event and there is no workspaceContains event

### Scenario S3 (boundary): Manifest contract

| Input | Outcome |
| --- | --- |
| engines field of the manifest | engines.vscode is ^1.95.0 |
| a VS Code older than 1.95, a reader tries to install the extension | VS Code refuses the install because the engine range is not met (deduced from VS Code behaviour, not run) |
| contributes section serialized | no markdown. identifier among the contributed commands (unit test "contributes only opt-in Markdown OKF-Schema Studio commands") |
| built-in Markdown extension, its commands read | the Studio command id is not among them (integration test test/integration/stockCoexistence.test.ts) |
| contributes section read | no languages key and no grammars key (unit test "contributes only opt-in Markdown OKF-Schema Studio commands") |
| the Studio installed beside the built-in Markdown extension | the built-in Markdown language and grammar are untouched, because the Studio contributes none |

### Verification notes

- Method: test/security/lifeReq.requirements.test.ts, unit test "the extension activates only on its commands, its Open With editor, panel restore and Markdown files" (A Studio command runs, A Markdown file alone: reads package.json activationEvents, onCommand for the two commands, onCustomEditor, onLanguage:markdown, onWebviewPanel) and "the extension declares VS Code 1.95 as its minimum version" (Manifest contract, engine row and older-VS-Code row: reads package.json).
- Method: test/security/package-contract.test.ts, unit test "contributes only opt-in Markdown OKF-Schema Studio commands" (Manifest contract: no markdown. identifier, no languages and no grammars key).
- Method: test/integration/stockCoexistence.test.ts (Manifest contract: the Studio command id is not among the built-in Markdown commands).
- Criteria: package.json activationEvents holds exactly five entries, onLanguage:markdown the only language one; engines.vscode equals ^1.95.0; no contributed command id starts with markdown.; contributes.languages and contributes.grammars are undefined.
- Statement details moved here (scenarios S1, S2, S3): the manifest declares VS Code 1.95 as the lowest supported version; at activation the preview engine, the watchers and the diagnostics wait for the first Studio preview; the extension contributes no command whose identifier starts with markdown. and no language and no grammar, so the built-in Markdown support is neither activated nor replaced.
- Statement detail moved out: the Agents window support is the behaviour of SwRS-MDOKFSTUDIO-WORK-056.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-056: the declaration that the extension supports the Agents window

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-001](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-001.md): A writer opens previews beside the editor or as tabs
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-056](SwRS-MDOKFSTUDIO-WORK-056.md): Markdown OKF Studio declares support for the Agents window
<!-- okf:links:end -->
