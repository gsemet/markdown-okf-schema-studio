---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-014
uuid: fae00a2f-255b-46fc-b3da-95c9708eb762
title: One or two matching tildes render as struck-through text
description: When prose, a list item or a table cell holds text between one or
  two matching tildes, Markdown OKF Studio SHALL render it struck through, and
  leave a run of three or more tildes, a single tilde between two letters or
  digits, and tildes in code as literal text.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-003
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-GFM-019
- SwRS-MDOKFSTUDIO-GFM-020
scenarios:
- id: S1
  title: Struck text in prose and tables
- id: S2
  title: Three tildes and code
- id: S3
  title: One tilde pairs and mixed runs
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/myst-patches.mjs
- src/core/mapping/rawCopyInline.ts
- src/core/render/mystEngine.ts
- src/core/render/mystTables.ts
- src/core/syntax/gluedTilde.ts
- src/page/modules/cellInlineMarkdown.ts
- src/page/modules/inlineEditActions.ts
tested_in_files:
- test/build/mystStrikethroughPatch.test.ts
- test/core/mapping/rawCopyTildes.test.ts
- test/core/render/gfmSpecExamples.test.ts
- test/core/render/mystFeatures.test.ts
- test/core/render/strikethrough.test.ts
- test/page/cellInlineMarkdown.test.ts
- test/page/modules/toggleStrikethrough.test.ts
- test/visual/gfmClosedGapsScenarios.ts
- test/visual/scenarioAssertions.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## One or two matching tildes render as struck-through text

### Normative behavior

When prose, a list item or a table cell holds text between one or two matching tildes, Markdown OKF Studio SHALL render it struck through, and leave a run of three or more tildes, a single tilde between two letters or digits, and tildes in code as literal text.

### Scenario S1 (nominal): Struck text in prose and tables

- GIVEN ~~old~~ in a paragraph, a list item and a table cell
- WHEN the preview is rendered
- THEN each is rendered struck through

### Scenario S2 (boundary): Three tildes and code

- GIVEN '~~~x~~~' in prose and '~~x~~' in inline code
- WHEN the preview is rendered
- THEN both stay literal text

### Scenario S3 (boundary): One tilde pairs and mixed runs

| Input | Outcome |
| --- | --- |
| `~x~` | struck through |
| `~~x~~` | struck through |
| `~x~~` and `~~x~` | not a pair: the runs differ in length, the text stays literal |
| `~~~` on a line of its own, followed by text and `~~~` | a code fence, unchanged |
| `5~10 and 20~30`, `a~b~c` and `é~ß` (a single tilde with a letter or a digit right before and right after it) | not a pair: every tilde stays literal; this differs from GFM, which strikes "10 and 20" |
| `~x~y` and `a~x~ b` (a tilde of the pair glued between two letters or digits) | not a pair: the glued tilde opens and closes nothing, the text stays literal |
| `x~y~` | not a pair: the same |
| `~x~ b` (no tilde glued) | struck through |
| `(~x~)`, `5~10 and ~x~` and `a~~b~~c` | struck through: the single tildes of `~x~` have no letter or digit on both sides, and a double tilde is not a single one |

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (both scenarios: unit tests on the render pipeline output).
- Method: test/core/render/gfmSpecExamples.test.ts (examples of the GFM spec 0.29-gfm strikethrough section rendered and compared by structure: scenarios S1 and S2; the known deviations are listed in test/core/render/gfm-spec-examples/deviations.json).
- Method: test/core/render/strikethrough.test.ts (scenarios S1 to S3 on both parser paths, the one with and the one without a brace) and test/build/mystStrikethroughPatch.test.ts (the patch of the markdown-it rule, which holds the glued-tilde test of scenario S3).
- Method: test/page/cellInlineMarkdown.test.ts (the rendering of a cell being edited), test/core/mapping/rawCopyTildes.test.ts (the copy as Markdown) and test/page/modules/toggleStrikethrough.test.ts (the Strikethrough button), each with a glued single tilde (scenario S3): the three agree with the renderer on the glued single tilde and on a tilde glued on one side of a pair (`~x~y`, `a~x~ b`, `x~y~`, with `~x~ b` still struck); the button's rows turn such tildes into pairs and render to one `del` holding the word.
- Criteria: Strikethrough elements exist only for prose pairs of one or two tildes of the same length; a single tilde with a letter or a digit on both sides opens and closes nothing, on the page, in a cell being edited and in the copy, so `~x~y` and `a~x~ b`, with one glued tilde, stay literal; the Strikethrough button turns two single tildes around the text, at least one of them glued, into pairs, so the text is struck (SwRS-MDOKFSTUDIO-EDIT-129, scenario S4).

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-019: renders a footnote reference and its footnote text
- SwRS-MDOKFSTUDIO-GFM-020: aligns the columns of a pipe table

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
- Relates to:
  - [SwRS-MDOKFSTUDIO-GFM-019](SwRS-MDOKFSTUDIO-GFM-019.md): A footnote renders as a reference and a footnote text
  - [SwRS-MDOKFSTUDIO-GFM-020](SwRS-MDOKFSTUDIO-GFM-020.md): A pipe table aligns its columns as the delimiter row says
<!-- okf:links:end -->
