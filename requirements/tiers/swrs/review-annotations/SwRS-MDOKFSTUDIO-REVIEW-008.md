---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-008
uuid: 511de4c1-902d-4f50-b6af-c9d088e587f6
title: The Side-by-side button switches the diff and is disabled in edit mode
description: When the reader presses the Side-by-side button of toolbar row 4,
  the page SHALL toggle the side-by-side diff, set the button pressed state and
  label to match, post the new state to the host, and, while edit mode is on,
  disable the button, show no diff and leave the green change bars as they are;
  the choice belongs to the preview panel, so a page the panel loads starts with
  it (off in a new panel) and the diff stays on or off while the reader moves
  between documents.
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
  title: The button
- id: S2
  title: Edit mode
- id: S3
  title: The choice belongs to the panel
- id: S4
  title: Moving between documents
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/editMode.ts
- src/page/modules/sideBySide.ts
- src/session/features/incomingChanges.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/integration/realWindowGaps.ts
- test/page/runtimePageControls.test.ts
- test/page/sideBySideCards.test.ts
- test/session/reviewReqIncoming.requirements.test.ts
- test/session/sideBySideBootContext.requirements.test.ts
- test/visual/capture_sbs_checks.py
default_owner_email: gaetan@xeberon.net
---

## The Side-by-side button switches the diff and is disabled in edit mode

### Normative behavior

When the reader presses the Side-by-side button of toolbar row 4, the page SHALL toggle the side-by-side diff, set the button pressed state and label to match, post the new state to the host, and, while edit mode is on, disable the button, show no diff and leave the green change bars as they are; the choice belongs to the preview panel, so a page the panel loads starts with it (off in a new panel) and the diff stays on or off while the reader moves between documents.

### Scenario S1 (nominal): The button

| Input | Outcome |
| --- | --- |
| A page just loaded in a panel whose choice is off (a new panel) | the button is not pressed, labelled Show side-by-side changes since last commit, and the page attribute data-sphinx-preview-sbs is off |
| A page just loaded in a panel whose choice is on | the button is pressed, labelled Hide side-by-side changes since last commit, the attribute is on, the cards of the baseline are drawn when it arrives, and previewSideBySideChanged with on false is never posted |
| The reader presses the button | pressed, labelled Hide side-by-side changes since last commit, the attribute is on, and previewSideBySideChanged with on true is posted |
| The reader presses it again | the state goes back and on false is posted |

### Scenario S2 (boundary): Edit mode

| Input | Outcome |
| --- | --- |
| Edit mode on | the button is disabled and its tooltip says it is not available in edit mode; a click posts nothing; no card is shown and the green bars stay |
| Edit mode off again | the button is enabled and the diff state is as it was |

### Scenario S3 (nominal): The choice belongs to the panel

| Input | Outcome |
| --- | --- |
| The reader presses the button | the host keeps the choice for the preview panel, not for the page or the session of one document |
| A new session of the same panel (a switch to a document of another root) | its first page starts with the panel's choice |
| A new preview panel | the choice is off |
| The panel's boot context | carries initialSideBySide, which is not part of the startup settings that force a full reload: a toggle never reloads the page |

### Scenario S4 (nominal): Moving between documents

| Input | Outcome |
| --- | --- |
| The diff on, the reader follows a link to another document | the page of that document starts on, and the host posts the baseline of that document with no click |
| Back to the first document | the page starts on and shows the baseline of the first document, not the other's |
| The diff off, the same moves | the diff stays off and no baseline is posted |
| The reader turns the diff off in the second document | the documents after it start off |

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-214: the Diff button next to it.
- SwRS-MDOKFSTUDIO-TOOLBAR-001: the toolbar rows.
- SwRS-MDOKFSTUDIO-REVIEW-006: the message it posts.

### Verification notes

- Method: test/page/sideBySideCards.test.ts and test/page/runtimePageControls.test.ts (`CR147: the Side-by-side button toggles the diff, posts the state and is disabled in edit mode`; `CR579: a page booted with the panel's choice on starts pressed and never tells the host it is off`, `CR579: a page booted with the choice off or absent starts as before and answers a baseline with off`), test/core/preview/previewStyles.test.ts (`CR147: the toolbar offers a Side-by-side button after the Diff button, not pressed at first`, `CR147: the side-by-side cards are two columns, switch off with the page attribute and never show in edit mode`), test/session/reviewReqIncoming.requirements.test.ts (`CR579: the side-by-side choice belongs to the panel and a new session of it starts with it`, `CR579: with the mode on, a link to another document and Back each post the baseline of that document`, `CR579: with the mode off, a link and Back leave it off and post no baseline`), test/session/sideBySideBootContext.requirements.test.ts (`CR579: showPreview hands the panel's side-by-side choice to the page, on and off, and a move to another document keeps it`, `CR579: a new session of the same panel boots on, another panel boots off`) and test/core/preview/contentPatch.test.ts (the runtime context key leaves the choice out); real window: the scenario incoming-changes of test/integration/realInput covers the button and, in `sideBySideNavigationSteps` of test/integration/realWindowGaps.ts, the move between documents (written for CR 579, not run: see the notes of the change).
- Criteria: The attributes, labels and posted messages equal the expected values in both states; the disabled attribute follows edit mode; the CSS shows no card in edit mode. A page booted on is pressed and never posts off; the choice of a panel is read by each of its sessions and by showPreview for each document; each move posts the baseline of the document it shows; the runtime context key does not change with the choice.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-018](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-018.md): A writer compares each changed block with its last-commit version side by side
<!-- okf:links:end -->
