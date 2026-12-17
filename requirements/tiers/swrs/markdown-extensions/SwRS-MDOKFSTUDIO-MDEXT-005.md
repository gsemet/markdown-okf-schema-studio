---
type: SwRS
id: SwRS-MDOKFSTUDIO-MDEXT-005
uuid: 071ac112-8c8e-48f4-a499-fcb7ed400fc7
title: A radio choice list renders as a radio group
description: When a list holds at least two consecutive items that start with a
  radio marker, Markdown OKF Studio SHALL render them as one labelled radio
  group with one tab stop, whose controls replace the markers and the bullets.
project: markdown-okf-schema-studio
scope: markdown-extensions
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MDEXT-002
scenarios:
- id: S1
  title: A radio group renders labelled, with one tab stop
- id: S2
  title: Which items form a group
- id: S3
  title: The sanitized webview HTML keeps the group
- id: S4
  title: A patched page keeps the group's identifiers right
annotation_exemption: false
exemption_reason:
derived_by: []
supersedes: []
implemented_in_files:
- src/core/render/attributeShift.ts
- src/core/render/checkboxMarkers.ts
- src/core/render/radioGroups.ts
- src/core/security/html-sanitizer.ts
- src/page/modules/contentMorph.ts
tested_in_files:
- test/core/render/radioGroups.test.ts
- test/page/contentPatchDeltaInChromium.test.ts
- test/page/modules/contentMorph.test.ts
- test/page/runtimeRadioGroups.test.ts
- test/security/html-policy.test.ts
- test/visual/radioPlanScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A radio choice list renders as a radio group

### Normative behavior

When a list holds at least two consecutive items that start with a radio marker, Markdown OKF Studio SHALL render them as one labelled radio group with one tab stop, whose controls replace the markers and the bullets.

### Scenario S1 (nominal): A radio group renders labelled, with one tab stop

- GIVEN the paragraph 'Fix direction:' followed by the list '- (x) A', '- ( ) B', '- ( ) C'
- WHEN the document renders, in any palette mode (Strict, GFM, MyST or Full: the mode changes only the palette buttons)
- THEN the list carries role="radiogroup" and aria-labelledby naming the paragraph, each item shows a round control with role="radio", aria-checked "true" for A and "false" for B and C, its source line and UTF-16 column, and the selected option (else the first) is the only one with tabindex 0; the list, its items and the option paragraphs carry tabindex -1 (focusable by a click or a script, out of the Tab order; the list stays a mapped block), so one Tab from the label paragraph lands on the selected option; the controls replace the markers and the bullets

### Scenario S2 (boundary): Which items form a group

| Input | Outcome |
| --- | --- |
| a single '( )' or '(x)' item in its run | stays plain text '( ) ...' |
| '(X)' | a selected option; it is left as written unless a click selects another option |
| '(x)' with no space or tab after it, '(y)', '(x)' in a paragraph or not at the start of the item | plain text |
| a blank line between two radio items | ends the group; each run of at least two items is a group of its own |
| a heading, a list with another bullet or ordered marker, or a non-radio item between two radio items | ends the group |
| a list that mixes '[ ]' and '( )' items | the '[ ]' items stay checkboxes; a run of at least two '( )' items is a radio group owned by an empty role="radiogroup" element (aria-owns), and only a group that starts the list is labelled by the paragraph above it; the option items and paragraphs carry tabindex -1, the list keeps its own tab stop |
| an ordered list of radio items ('1. ( )', '2. (x)') | one group; each item keeps its number and shows the control after it |
| no '(x)' in the group | every option renders unselected, the first is the tab stop |
| two '(x)' in the group | both render selected, as written |
| a nested list of radio items | forms its own group, labelled by its parent item's text |
| markers in code, in a block quote or after frontmatter, CRLF files | literal in code; elsewhere the line and column are those of the document |

### Scenario S3 (boundary): The sanitized webview HTML keeps the group

- GIVEN a rendered radio group
- WHEN the HTML is sanitized for the webview
- THEN it keeps the roles, the states, the ids, the source attributes and the tabindex -1 of the list, items and option paragraphs (a mapped block that already has a tabindex keeps it)

### Scenario S4 (boundary): A patched page keeps the group's identifiers right

- GIVEN a rendered list that mixes checkbox items and a radio group
- WHEN edits add or remove lines above the list and the preview is patched after each one, whether a patch keeps the list in place or carries it
- THEN after each patch the aria-owns of the group lists exactly the ids of the radios of that group, in order, as in a page loaded after the edit

### Verification notes

- Method: test/core/render/radioGroups.test.ts (rendering, grouping rules, labels, roving tab stop, sanitizer, the list, items and option paragraphs out of the Tab order, also in a mixed list and a nested group); test/security/html-policy.test.ts (a mapped block keeps its tabindex).
- Method: test/page/runtimeRadioGroups.test.ts (palette modes render the same group).
- Method: the screenshot scenarios gfm/v10-radio-plan-cream-900 and gfm/v11-radio-plan-dark-900 (test/visual/radioPlanScenarios.ts: a plan with a bulleted and an ordered group and a task list; the named groups, the selected options with their drawn dot, one tab stop per group, round controls in place of the bullets while the ordered group keeps its numbers, in both themes).
- Method: test/page/modules/contentMorph.test.ts (a kept block renumbers its ids and aria-owns after a line is added then removed above it; a patch that carries the block again at its first lines gives the page a load gives, for a mixed list, a list of radio options and a tab set; a patch that carries it at its new lines keeps its node) and test/page/contentPatchDeltaInChromium.test.ts (two edits one after the other on a long document, with the group in the kept part or in the delta; after each patch aria-owns and the ids are those of a page loaded after the edit).
- Criteria: every run of at least two radio items is one group with one tab stop; the controls carry the source line and column of their marker; a single item stays text; after any sequence of content patches the ids of the options and the aria-owns of their group are those of a page loaded with the same text.

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-016: renders task-list checkboxes, the sibling of this rendering
- SwRS-MDOKFSTUDIO-MDEXT-006: choosing an option of the group

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MDEXT-002](../../strs/markdown-extensions/StRS-MDOKFSTUDIO-MDEXT-002.md): A reviewer picks one option of a plan with one click
<!-- okf:links:end -->
