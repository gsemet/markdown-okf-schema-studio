---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-201
uuid: 397efda5-b7ad-4879-8e45-9590586c2258
title: The Anchor button of the Studio pane links scrolling and document
  following
description: When the reader presses the Anchor button in the Studio pane of the
  source/Studio pair, the extension SHALL switch scrolling together and document
  following at once, keep the button enabled while the pair exists, and show the
  Studio pane's document in the source pane when the link is turned on.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-024
scenarios:
- id: S1
  title: The anchor button links the pair
- id: S2
  title: Boundary cases
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/navigation/sourceStudioPair.ts
- src/host-vscode/sourceStudioPair.ts
- src/page/features/anchorMode.ts
- src/session/features/scrollSync.ts
tested_in_files:
- test/core/navigation/sourceStudioPair.test.ts
- test/host/sourceStudioPair.test.ts
- test/integration/sourceStudioPair.test.ts
- test/page/toolbarReq.runtime.requirements.test.ts
- test/security/package-contract.test.ts
- test/session/lifeReq.requirements.test.ts
---

## The Anchor button of the Studio pane links scrolling and document following

### Normative behavior

When the reader presses the Anchor button in the Studio pane of the source/Studio pair, the extension SHALL switch scrolling together and document following at once, keep the button enabled while the pair exists, and show the Studio pane's document in the source pane when the link is turned on.

### Scenario S1 (nominal): The anchor button links the pair

- GIVEN a pair whose Studio pane shows a.md and whose source pane shows a.md as text
- WHEN the reader turns the Anchor button off, opens b.md in the source pane, then turns the Anchor button on
- THEN with the button off the panes neither scroll together nor follow, the button stays enabled and its tooltip reads "Source and Studio scroll and navigate independently"; turning it on makes the source pane show a.md, the Studio pane's document, as text, and its tooltip reads "Source and Studio scroll together and follow the same document"

### Scenario S2 (boundary): Boundary cases

| Input | Outcome |
| --- | --- |
| the source pane shows another document or a non-Markdown file | the button stays enabled in the Studio pane |
| the setting `scrollPreviewWithEditor` changes while the pair exists | the pair's link is unchanged; the setting is the starting link of the next pair |
| the button is pressed | the user setting is not written; previews outside the pair keep their own anchor |
| a dirty document in each pane, then a following or a relink | both keep their unsaved changes |
| a preview outside the pair | the button and its tooltips are as before |

### Verification notes

- Method: test/page/anchorModePair.test.ts, test/core/navigation/sourceStudioPair.test.ts and test/integration/sourceStudioPair.test.ts.
- Criteria: each outcome of the scenarios holds.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-024](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-024.md): A writer splits a Studio tab into source and Studio, and both panes follow the next Markdown document
<!-- okf:links:end -->
