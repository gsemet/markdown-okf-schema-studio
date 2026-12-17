---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-044
uuid: 73fc7e2b-eca3-48ed-886b-2d7d0c4646b2
title: "The line marker shows the hidden tabs that hold the line"
description: "When the line marker is requested on a line inside a tab item that is
  not shown, the page SHALL select every hidden tab around the line, outermost first,
  as a click does, and mark the exact line inside the shown tab."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-009
scenarios:
- id: S1
  title: A line in the second tab
- id: S2
  title: Nested, folded and later cases
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/lineMarkerPlacement.ts
- src/page/modules/tabs.ts
tested_in_files:
- test/page/runtimeLineMarkerPlacement.test.ts
- test/visual/lineMarkerScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The line marker shows the hidden tabs that hold the line

### Normative behavior

When the line marker is requested on a line inside a tab item that is not shown, the page SHALL
select every hidden tab around the line, outermost first, as a click does, and mark the exact line
inside the shown tab.

### Scenario S1 (nominal): A line in the second tab

- GIVEN a tab set whose second tab is not shown and holds a soft-wrapped paragraph
- WHEN the page receives previewRevealLine for the third wrapped line of that paragraph
- THEN the second tab is shown (aria-selected true, its panel not hidden) and one arrow and band are drawn on that wrapped line

### Scenario S2 (boundary): Nested, folded and later cases

| Input | Outcome |
| --- | --- |
| a tab set nested in a hidden tab | both tabs are selected, the outer one first |
| a tab set in a closed dropdown or a folded section | the dropdown or section opens first, then the tab is selected |
| a code line in the hidden tab | the marker sits on that code line |
| the tab-set line | the top of the set is marked and no tab is selected |
| the tab is selected by the marker | the sets of its sync group follow, the choice is kept after a content patch, the focus does not move |
| the reader shows another tab (keyboard or sync group) | the marker is not drawn until its tab shows again, and a later placement selects no tab |

### Verification notes

- Method: test/page/runtimeLineMarkerPlacement.test.ts (real tab sets wired to the page's tab control), test/page/modules/tabs.test.ts (reveal, sync group, onChange, the later choice after a patch) and the CR-457 visual scenarios (they run on Linux and macOS CI, not on Windows).
- Criteria: each outcome of the tables above holds.
- Statement details moved here (scenario S2): the sets of the sync group follow and the focus does not move; a folded section or a closed dropdown around the tab set is unfolded first; no tab is selected for the tab-set line, nor for a later placement of the marker.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-009](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-009.md): A reader sees a jump marked and opens Studio at a line or the raw text
<!-- okf:links:end -->
