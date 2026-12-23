---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-038
uuid: c161871d-6b7b-41e7-a922-94144f866b87
title: Search and navigation unfold the folded section of their target
description: When the browser find reaches text inside a folded section, or the
  page navigates to a target inside one, Markdown OKF Studio SHALL unfold the
  folded sections that contain the target before it is shown.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-011
scenarios:
- id: S1
  title: The browser find opens the section
- id: S2
  title: Navigation opens the section
- id: S3
  title: Only the sections around the target open
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/scrollCore.ts
- src/page/modules/headingFold.ts
tested_in_files:
- test/page/modules/headingFold.test.ts
- test/page/ownScroll.test.ts
- test/page/ownScrollInChromium.test.ts
- test/visual/capture_toolbar_checks.py
default_owner_email: gaetan@xeberon.net
---

## Search and navigation unfold the folded section of their target

### Normative behavior

When the browser find reaches text inside a folded section, or the page navigates to a target inside
one, Markdown OKF Studio SHALL unfold the folded sections that contain the target before it is
shown.

### Scenario S1 (nominal): The browser find opens the section
- GIVEN a folded section whose blocks are hidden="until-found"
- WHEN the browser find (Cmd/Ctrl+F) matches text in one of those blocks and the browser fires beforematch
- THEN the page unfolds every folded section that holds the block, and the match is shown

### Scenario S2 (nominal): Navigation opens the section
- GIVEN a target inside a folded section
- WHEN a same-page link, a table-of-contents entry or an editor-to-preview navigation brings the page to the target
- THEN the folded sections that hold the target are unfolded and the layout is measured again before the page scrolls

### Scenario S3 (boundary): Only the sections around the target open
| Input | Outcome |
| --- | --- |
| A target under a folded h1 and a folded h2 that both hold it | Both open |
| A folded section after the target, or a folded sibling section | It stays folded |
| A target that is not inside a folded section | Nothing changes and no layout pass runs |

### Verification notes

- Method: test/page/modules/headingFold.test.ts (reveal unfolds the sections around a block and leaves the others folded, returns false when nothing was folded; the beforematch event unfolds the section).
- Criteria: after the reveal no block between the opened heading and the target carries data-okf-folded.
- Method: test/visual/capture_toolbar_checks.py, check_find_opens_folded_section on toolbar-navigation/v06 to v21 (The browser find opens the section: with every section folded, a text fragment #:~:text= on a phrase of a hidden block runs Chromium's own find-in-page, which fires beforematch; the block loses data-okf-folded and hidden, its heading is open and the block is in view).
- Boundary: Playwright cannot type into the browser's find bar (Cmd/Ctrl+F) and window.find() fires no beforematch, so the text fragment stands for it; the fixture has one section, so which sections stay folded is the unit test's; the real-window run of CR 143 covers a table-of-contents jump.
- The target is an anchor, a table-of-contents entry or a link target.
- Method: test/page/ownScroll.test.ts (a link followed right after a height change rests where it does with none) and test/page/ownScrollInChromium.test.ts (the same for a heading picked in the contents column, within 1 px).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-011](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-011.md): A reader folds and unfolds the sections of a document
<!-- okf:links:end -->
