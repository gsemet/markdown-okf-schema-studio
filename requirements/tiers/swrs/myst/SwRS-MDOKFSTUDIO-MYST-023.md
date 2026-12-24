---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-023
uuid: d5fe7c18-0144-46f7-9e9a-3c9586b464a5
title: Tabs follow the keyboard and the click
description: When a writer clicks a tab or presses an arrow, Home or End key on
  a focused tab, Markdown OKF Studio SHALL select that tab, show only its panel
  and select the tabs with the same sync key in the other tab sets of the group.
project: MDOKFSTUDIO
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-008
scenarios:
- id: S1
  title: The arrow, Home and End keys select a tab and move the focus
- id: S2
  title: A click selects a tab
- id: S3
  title: The selection wraps around
- id: S4
  title: Other keys change nothing
- id: S5
  title: Tabs with the same sync key follow each other
- id: S6
  title: A nested tab set selects within its own set
- id: S7
  title: A re-render keeps the chosen tabs
- id: S8
  title: The line marker selects a tab the way a click does
- id: S9
  title: After a patch each set shows its latest choice
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/tabs.ts
tested_in_files:
- test/integration/mystBlocksWindow.ts
- test/page/modules/stateByPosition.test.ts
- test/page/modules/tabs.test.ts
- test/page/ownScroll.test.ts
- test/page/runtimeLineMarkerPlacement.test.ts
- test/visual/cardsTabsScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Tabs follow the keyboard and the click

### Normative behavior

When a writer clicks a tab or presses an arrow, Home or End key on a focused tab, Markdown OKF Studio SHALL select that tab, show only its panel and select the tabs with the same sync key in the other tab sets of the group.

### Scenario S1 (nominal): The arrow, Home and End keys select a tab and move the focus

- GIVEN a tab set with the tabs Python, Node and Shell and the focus on the Node tab
- WHEN ArrowRight, ArrowLeft, Home and End are pressed in turn
- THEN the selection and the focus go to Shell, Node, Python and Shell, only the panel of the selected tab is shown, and the keys are consumed

### Scenario S2 (nominal): A click selects a tab

- GIVEN a tab set with the tabs Python, Node and Shell
- WHEN the reader clicks the Shell tab
- THEN the Shell tab is selected and only its panel is shown, without moving the focus by script

### Scenario S3 (boundary): The selection wraps around

- GIVEN a tab set whose last tab has the focus
- WHEN ArrowRight is pressed, then ArrowLeft on the first tab
- THEN the selection wraps around to the first tab, then to the last

### Scenario S4 (refusal): Other keys change nothing

| Input | Outcome |
| --- | --- |
| ArrowUp, ArrowDown, a letter, or any key with Shift, Alt, Ctrl or Meta, or during composition | nothing changes and the key is not consumed |
| ArrowLeft or ArrowRight pressed in a panel or in text outside a tab | no tab changes and the key is not consumed |

### Scenario S5 (nominal): Tabs with the same sync key follow each other

- GIVEN two tab sets of the same sync group whose tabs carry the sync keys `py` and `js`, and a third set of another group
- WHEN the reader selects the `js` tab of the first set
- THEN the `js` tab of the second set is selected too, without taking the focus, and the set of the other group is untouched

### Scenario S6 (boundary): A nested tab set selects within its own set

- GIVEN a tab set inside a panel of another tab set
- WHEN a tab of the inner set is selected
- THEN only the inner set changes

### Scenario S7 (boundary): A re-render keeps the chosen tabs

- GIVEN a reader who selected tabs in several sets
- WHEN a content patch renders the sets again
- THEN the page puts back the choices it remembers, by position of the set, unless the set lost tabs

### Scenario S8 (nominal): The line marker selects a tab the way a click does

- GIVEN a tab set whose second tab is not shown
- WHEN the line marker is requested on a line of that tab item
- THEN the tab is selected as a click selects it (the sets of its sync group follow, the choice is remembered, the focus does not move) and the layout is measured again

### Scenario S9 (boundary): After a patch each set shows its latest choice

- GIVEN a set the reader selected by click and a sync choice made later in its group
- WHEN a content patch renders the sets again
- THEN each set shows the later of its own selection and its group's sync choice

### Verification notes

- Method: test/page/modules/tabs.test.ts (keys, wrap, modifiers, click, nesting, sync groups, re-apply after a patch) the screenshot scenario myst/v43-tabs-keyboard-light-900 (a real click, Home, ArrowRight and End in the page bundle) and the real-window scenario test/integration/mystBlocksWindow.ts (a real click, ArrowRight, ArrowLeft, Home and End in the window)
- Method: test/page/ownScroll.test.ts (scenario 1, an arrow key in the frame of a height change: the tab that takes the focus stays in view).
- Criteria: the attributes and the shown panel after each key match the scenarios above, and the focused element is the selected tab.

### Related requirements

- SwRS-MDOKFSTUDIO-MYST-022: the markup of the tab set the page works on.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-008](../../strs/myst/StRS-MDOKFSTUDIO-MYST-008.md): A writer lays out grids, cards and tabs in the preview
<!-- okf:links:end -->
