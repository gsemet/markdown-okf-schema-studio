---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-004
uuid: d02093c6-70d2-494a-bc0f-194a5342ee02
title: Admonitions nest and map as one block
description: When an admonition directive contains another directive, Markdown
  OKF Studio SHALL render the inner panel inside its parent panel, keep inner
  fences as literal code under a longer outer fence, and map each admonition as
  one block from its opening line to its closing fence.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-007
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-MYST-027
scenarios:
- id: S1
  title: Admonitions nest inside each other
- id: S2
  title: The fence length decides which fence closes the directive
- id: S3
  title: An admonition is one mapped block over its whole directive
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/directives/admonition.ts
- src/core/render/mystNormalize.ts
tested_in_files:
- test/core/render/mystFeatures.test.ts
- test/core/render/mystScenarios.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Admonitions nest and map as one block

### Normative behavior

When an admonition directive contains another directive, Markdown OKF Studio SHALL render the inner panel inside its parent panel, keep inner fences as literal code under a longer outer fence, and map each admonition as one block from its opening line to its closing fence.

### Scenario S1 (nominal): Admonitions nest inside each other

- GIVEN `::::{note}` around `:::{tip}`, and a palette-written warning around a note
- WHEN the preview renders
- THEN the tip panel sits inside the note panel and the note panel stays inside the warning panel, the inner panel being a descendant of the outer one

### Scenario S2 (boundary): The fence length decides which fence closes the directive

- GIVEN a four-colon admonition holding a literal `markdown` code fence, and an outer fence not longer than the inner one
- WHEN the preview renders
- THEN the outcomes of the table hold

| Outer fence | Inner fence | Outcome |
| --- | --- | --- |
| longer than the inner one | `markdown` code fence or inner admonition | the inner fence shows as literal code inside the panel |
| not longer than the inner one | any | the inner fence closes the outer one as Markdown defines |

### Scenario S3 (nominal): An admonition is one mapped block over its whole directive

- GIVEN a three-line admonition at lines 5 to 7, and an admonition nested in another
- WHEN the preview renders
- THEN the panel carries data-line 5 and data-end-line 7, and the outer panel of the nested pair spans the whole outer directive

### Verification notes

- Method: test/core/render/mystScenarios.test.ts ("an admonition written inside another is inside its panel, a palette warning around a note too": nesting)
- Method: test/core/render/mystFeatures.test.ts (nesting and fence length: "nested backtick and colon delimiters preserve their enclosing Markdown"; mapped block: "MyST admonitions retain the directive range through the closing fence")
- Method: test/visual/scenarioDefinitions1.ts (admonition gallery, visual scenario admonitions-dark-titled: in dark and light themes at 900 px each admonition has exactly one title line, a source line and a panel colour distinct from the page, the paragraph after it keeps the body text colour and the page does not scroll sideways; at 460 px, scrolled to a titled block or to the end, the same holds and the scrolled-to block stays inside the frame)
- Criteria: The inner panel is a descendant of the outer panel; the fence length decides which fence closes the directive; data-line and data-end-line match the directive's source lines; the admonition gallery passes the shared checks in two themes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-007](../../strs/myst/StRS-MDOKFSTUDIO-MYST-007.md): A writer reads admonitions and context tags as distinct callouts
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-027](SwRS-MDOKFSTUDIO-MYST-027.md): Dropdown admonitions collapse under their title
<!-- okf:links:end -->
