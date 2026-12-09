---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-236
uuid: 433b9f15-38b7-4272-bea6-184f9672bcf8
title: A document with no comparison with its last commit says so while the
  side-by-side diff is on
description: While the side-by-side diff is on, in read mode, for a document of
  which the host posts a baseline marked unavailable, the page SHALL show one
  status message at the top of the content that says that no comparison with the
  last commit is available for this document, and no card.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-018
scenarios:
- id: S1
  title: The message shows
- id: S2
  title: The message goes
- id: S3
  title: The message is never copied
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/chromeMarks.ts
- src/core/preview/styles/incomingChangeStyles.markers.ts
- src/page/modules/sideBySide.ts
tested_in_files:
- test/integration/realWindowGaps.ts
- test/page/runtimePageControls.test.ts
- test/page/sideBySideCards.test.ts
- test/visual/capture_sbs_checks.py
- test/visual/changeBarCardScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A document with no comparison with its last commit says so while the side-by-side diff is on

### Normative behavior

While the side-by-side diff is on, in read mode, for a document of which the host posts a baseline marked unavailable, the page SHALL show one status message at the top of the content that says that no comparison with the last commit is available for this document, and no card.

### Scenario S1 (nominal): The message shows

| Input | Outcome |
| --- | --- |
| The diff on, in read mode, a baseline of the current render with available false | one element with data-okf-sbs-unavailable and role status is the first child of the content, with the text "No comparison with the last commit is available for this document."; no card, and the original blocks as they are |
| Another unavailable baseline of the same render | still one message, kept in place |
| A page that starts on, before its first baseline | no message |

### Scenario S2 (boundary): The message goes

| Input | Outcome |
| --- | --- |
| A baseline with available true for the current render | the message is removed and the cards are drawn |
| The diff switched off, or edit mode on | the message is removed or hidden: the page shows none |
| The setting preview.showIncomingChanges goes off while the diff is on | the message is removed, and comes back with the setting |
| The page content is replaced (a patch) | the message is removed until the baseline of the new render arrives |
| A baseline of another render | nothing is drawn, no message either |
| The diff off | a baseline with available false shows no message |

### Scenario S3 (boundary): The message is never copied

| Input | Outcome |
| --- | --- |
| A raw copy of the content, or the HTML export | neither carries the message: it is page chrome, removed by the same rule as the cards' labels |

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-006: the host that marks a baseline unavailable.
- SwRS-MDOKFSTUDIO-REVIEW-008: the diff choice the message depends on.
- SwRS-MDOKFSTUDIO-REVIEW-009: the cards it replaces when no comparison exists.

### Verification notes

- Method: test/page/sideBySideCards.test.ts (`CR579: an unavailable baseline while on shows one status message at the top of the content and no card`, `CR579: the message goes when an available baseline arrives, the mode goes off, edit mode starts or the content is replaced`, `CR579: replaced content takes the message back until the baseline of its render arrives`, `CR579: a page that is off shows no message, and a message of another render draws nothing`, `CR579: with preview.showIncomingChanges off, no message and no card show, and both come back with the setting`, `CR579: the message is page chrome: no copy and no export carries it`) and test/page/runtimePageControls.test.ts (`CR579: an unavailable baseline of a page that is on shows one status message at the top of the content`, `CR579: the message goes when preview.showIncomingChanges goes off while the page is on, and comes back with it`); a visual capture, light and dark, in test/visual/capture_sbs_checks.py (`check_unavailable_message`) and the scenarios v38 and v39 of test/visual/changeBarCardScenarios.ts, run for CR 579.
- Criteria: The message exists once, first in the content, with role status and the exact text, and only while the diff is on, in read mode and for an unavailable baseline of the current render; it is absent from the copy and the export.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-018](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-018.md): A writer compares each changed block with its last-commit version side by side
<!-- okf:links:end -->
