---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-074
uuid: c0c17c77-0815-45ce-b932-4fd68dd19171
title: Fold all and Unfold all fold every section of the preview
description: When the reader presses the Fold button or runs the Fold All or
  Unfold All Sections in Preview command, Markdown OKF Studio SHALL fold every
  section that has content, or unfold every section, in the preview that has the
  focus.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-011
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-036
scenarios:
- id: S1
  title: Fold all and unfold all from the toolbar
- id: S2
  title: Fold all and unfold all from the command palette
- id: S3
  title: No preview, wrong command, open editor
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/previewToolbar.ts
- src/core/protocol/hostToPage.ts
- src/host-vscode/activation.ts
- src/page/features/hostHandlers.ts
- src/session/previewManager.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/page/modules/headingFold.test.ts
- test/security/package-contract.test.ts
- test/session/editCommands.test.ts
default_owner_email: gaetan@xeberon.net
---

## Fold all and Unfold all fold every section of the preview

### Normative behavior

When the reader presses the Fold button or runs the Fold All or Unfold All Sections in Preview command, Markdown OKF Studio SHALL fold every section that has content, or unfold every section, in the preview that has the focus.

### Scenario S1 (nominal): Fold all and unfold all from the toolbar
- GIVEN a document with several sections and none folded
- WHEN the reader presses the Fold button in row 3 of the toolbar
- THEN every heading that has a section is folded, the button reads Unfold all sections with aria-pressed true; pressing it again unfolds every section and the button reads Fold all sections again

### Scenario S2 (nominal): Fold all and unfold all from the command palette
- GIVEN a preview or the custom editor has the focus
- WHEN the reader runs Markdown OKF-Schema Studio: Fold All Sections in Preview or Unfold All Sections in Preview
- THEN the host posts previewFoldCommand with foldAll or unfoldAll to that preview and the page folds or unfolds every section

### Scenario S3 (refusal): No preview, wrong command, open editor
| Input | Outcome |
| --- | --- |
| No preview has the focus | The command does nothing and returns false |
| A previewFoldCommand with a command other than foldAll or unfoldAll | The page refuses it |
| A block editor or the frontmatter editor is open | The page does not fold or unfold |
| The command palette while a text editor has the focus | The two entries are not offered (when: activeWebviewPanelId or activeCustomEditorId is the Studio's) |

### Verification notes

- Method: unit tests of the fold commands and the toolbar Fold button, and the real-window checks of the folded sections.
- Criteria: every section that has content is folded or unfolded in the preview that has the focus, and a missing preview, a wrong command or an open editor is refused.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-036: the fold of every section from the toolbar or the command palette, which stays in the requirement it was split from.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-011](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-011.md): A reader folds and unfolds the sections of a document
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-036](SwRS-MDOKFSTUDIO-PREVIEW-036.md): A chevron folds the section under a heading and unfolds it again
<!-- okf:links:end -->
