---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-041
uuid: bf0870c9-173a-4aed-beee-fe6b036a5ccd
title: A span of removed lines gets a red marker with a tooltip
description: When lines were removed since the last commit with no line left in
  their place, the page SHALL show a red marker with a tooltip of the removed
  lines between the blocks around the removal; in edit mode it stays visible but
  inert (no click, no tooltip), and with Diff off or malformed data there is
  none.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-006
scenarios:
- id: S1
  title: A removed span between two blocks
- id: S2
  title: Where the marker sits
- id: S3
  title: Inert marker in edit mode, no marker with Diff off or for malformed data
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-034
- SwRS-MDOKFSTUDIO-REVIEW-035
- SwRS-MDOKFSTUDIO-REVIEW-040
derived_by: []
implemented_in_files:
- src/core/preview/styles/incomingChangeStyles.ts
- src/page/modules/incomingChanges.ts
tested_in_files:
- test/core/preview/changeBarTooltipStyles.test.ts
- test/page/modules/incomingChanges.test.ts
- test/page/runtimePageControls.test.ts
- test/session/reviewReqIncoming.requirements.test.ts
- test/visual/changeBarCardScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A span of removed lines gets a red marker with a tooltip

### Normative behavior

When lines were removed since the last commit with no line left in their place, the page SHALL show
a red marker in the change column between the blocks around the removal, with a tooltip of the
removed lines; in edit mode the marker stays visible but inert (no click, no tooltip), and with the
Diff button off or for malformed data there is no marker.

### Scenario S1 (nominal): A removed span between two blocks

- GIVEN the Diff button on, a tracked file where the last commit had lines 12 to 14 that the shown text no longer has, and no line in their place
- WHEN the preview renders
- THEN a red marker sits in the change column between the blocks around the removal, and its tooltip reads Removed lines 12–14 since last commit (Removed line 12 since last commit for one line), from the line numbers of the last commit

### Scenario S2 (boundary): Where the marker sits

| Input | Outcome |
| --- | --- |
| A removal before a mapped block | the marker sits just above that block |
| A removal after the last mapped block | the marker sits just below it |
| A removal of one line | the singular form, Removed line N since last commit |
| A removal that also replaces lines | no removed marker: the replacing block carries a green bar |

### Scenario S3 (refusal): Inert marker in edit mode, no marker with Diff off or for malformed data

| Input | Outcome |
| --- | --- |
| Edit mode on | the marker stays visible, like every change-column mark; a click does nothing and no tooltip shows |
| The Diff button pressed off | no marker is shown |
| A removed entry that is not made of whole numbers from 1, or whose end is before its start | no marker is shown for it |

### Verification notes

- Method: test/page/modules/incomingChanges.test.ts (unit tests on the removed marker: label, position, tooltip, malformed entries, end of page, marker kept and click ignored in edit mode).
- Method: test/page/runtimePageControls.test.ts (pressing the Diff button off sets the page attribute that the stylesheet hides the layer on).
- Method: test/session/reviewReqIncoming.requirements.test.ts (the host posts the removed spans of the last commit).
- Method: test/core/preview/changeBarTooltipStyles.test.ts (the marker is red and clickable; hidden with the layer when Diff is off; in edit mode visible, with no pointer and no tooltip).
- Method: visual scenarios review-annotations/v33-removed-marker-light-900 and v34-removed-marker-dark-900.
- Criteria: the marker exists only for a pure removal, carries the Removed line(s) label of the last commit, stays visible with no click and no tooltip in edit mode, and is absent with Diff off or for malformed data.
- Detail: The tooltip is in the style of the page tooltips and reads Removed lines 12–14 since last commit, or Removed line 12 since last commit for a single line, from the line numbers of the last commit.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-034: the green bars the marker sits beside.
- SwRS-MDOKFSTUDIO-REVIEW-035: the Diff button that hides the marker.
- SwRS-MDOKFSTUDIO-REVIEW-040: the tooltip style the marker reuses.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-006](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-006.md): A writer sees which blocks changed since the last commit
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-034](SwRS-MDOKFSTUDIO-REVIEW-034.md): Changed blocks get a thin change bar that moves nothing
  - [SwRS-MDOKFSTUDIO-REVIEW-035](SwRS-MDOKFSTUDIO-REVIEW-035.md): The Diff button and its setting hide and show the change bars
  - [SwRS-MDOKFSTUDIO-REVIEW-040](SwRS-MDOKFSTUDIO-REVIEW-040.md): A change bar shows its changed lines in a tooltip
<!-- okf:links:end -->
