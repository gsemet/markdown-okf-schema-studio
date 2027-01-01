---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-010
uuid: 28989353-0a2b-4cdd-bf26-95bf60fcb267
title: Labels show an anchor icon on the next block
description: When a document holds a label line, Markdown OKF Studio SHALL show
  a faint anchor icon on the next paragraph or heading without moving the text,
  and make the icon a link target without duplicating an existing id.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-005
depends_on:
- SwRS-MDOKFSTUDIO-MYST-021
scenarios:
- id: S1
  title: The icon sits on the next paragraph or heading
- id: S2
  title: A label before another block or at the end
- id: S3
  title: The icon is not a mapped block and carries its source line
- id: S4
  title: The labelled block keeps its own mapping
- id: S5
  title: A document with thousands of labels
- id: S6
  title: Thousands of consecutive labels before one block
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/fastMystToHtml.ts
- src/core/render/mystInlineTransforms.ts
tested_in_files:
- test/core/render/longLineCost.test.ts
- test/core/render/mystPaletteRendering.test.ts
- test/core/render/nestedTargets.test.ts
- test/core/render/scanCost.test.ts
- test/core/render/scanEquivalence.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Labels show an anchor icon on the next block

### Normative behavior

When a document holds a label line, Markdown OKF Studio SHALL show a faint anchor icon on the next paragraph or heading without moving the text, and make the icon a link target without duplicating an existing id.

### Scenario S1 (nominal): The icon sits on the next paragraph or heading
- GIVEN `(intro)=` before a paragraph or heading
- WHEN the preview renders
- THEN the icon sits in the left margin, the text does not move and the id is the label unless the heading or figure already carries it

### Scenario S2 (boundary): A label before another block or at the end
- GIVEN a label before a list, table, figure, code block or at document end
- WHEN the preview renders
- THEN the icon sits alone in a zero-height row

| Input | Outcome |
| --- | --- |
| Label characters: letters, digits and `_ . : -` | accepted in a label name |
| Consecutive labels | each gets an icon |

### Scenario S3 (nominal): The icon is not a mapped block and carries its source line
- GIVEN a document with frontmatter and a label
- WHEN the preview renders
- THEN the icon has no data-line, data-sphinx-preview-block or tabindex, data-okf-label-line counts the frontmatter lines, and the icon has role img and aria-label Anchor: name

### Scenario S4 (boundary): The labelled block keeps its own mapping
- GIVEN the labelled paragraph or heading
- WHEN the preview renders
- THEN it keeps its own mapping

### Scenario S5 (boundary): A document with thousands of labels
- GIVEN a document with thousands of label lines
- WHEN the preview gives each anchor icon its id
- THEN the work grows in proportion to the size of the document, and an icon does not repeat an id that a heading or figure already carries

### Scenario S6 (boundary): Thousands of consecutive labels before one block
- GIVEN thousands of consecutive labels before one block
- WHEN the preview renders
- THEN the work to place the icons grows in proportion to their number, and the icons and their order do not change

### Verification notes
- Method: test/core/render/mystPaletteRendering.test.ts ("a label before a paragraph renders an anchor icon span that is the link target": scenarios 1, 3 and 4; "a label before a list, a table, a figure or a code block, or at the end, puts the icon in a row of its own": scenario 2)
- Method: visual scenario `figure-anchors-${theme}-${mode ?? "theme"}` in test/visual/scenarioDefinitions2.ts (scenarios 1 and 2: icon in the margin, zero-height row)
- Method: test/core/render/scanCost.test.ts ("CR 686: giving the anchor icons their ids reads no more of each character for 200 labels than for 100": the characters read per character of the page, not a time) and test/core/render/scanEquivalence.test.ts ("an anchor icon gets the id that a search of the whole page for its label gave it") (scenario 5)
- Method: test/core/render/longLineCost.test.ts counts the nodes read per label before a paragraph, a heading and a list at two numbers of labels, and test/core/render/scanEquivalence.test.ts compares the trees with those of placing each label alone (scenario 6)
- Method: test/core/render/nestedTargets.test.ts (a label nested in a list item, a quote, a directive or a footnote).
- Details: a label nested in a block names the next block inside that block. With none, it names no block: the icon keeps the id inside that block.
- Criteria: Label characters are letters, digits and _ . : -; consecutive labels each get an icon. The icon has role img and aria-label Anchor: name.

### Known issues

- Known difference: a Sphinx build may attach a label that ends a nested block to a block outside it; the preview does not.
- Known issue: a label written more than once in a document repeats its id: two such labels before paragraphs give two icons with the same id, and before headings two headings with the same id.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-005](../../strs/myst/StRS-MDOKFSTUDIO-MYST-005.md): A writer sees, links and renames labels safely
- Depends on:
  - [SwRS-MDOKFSTUDIO-MYST-021](SwRS-MDOKFSTUDIO-MYST-021.md): Code fences and front matter are read the same way everywhere
<!-- okf:links:end -->
