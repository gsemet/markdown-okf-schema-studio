---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-005
uuid: cded7006-5260-4b08-b9bd-c5ae8b434973
title: Context tags render as titled panels
description: When a document holds a lower-case context tag alone on its line
  with a matching closing tag, Markdown OKF Studio SHALL render a no-icon
  admonition panel titled with the tag around the Markdown between the tags,
  mapped from opening to closing line.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-007
depends_on: []
scenarios:
- id: S1
  title: Standalone context tags render as titled panels
- id: S2
  title: Only the context tag pattern becomes a panel
- id: S3
  title: Nested context tags render as nested panels
- id: S4
  title: Unpaired tags stay visible as text
- id: S5
  title: Non-context tags are never grouped
- id: S6
  title: Context tags group inside containers and split raw HTML blocks
- id: S7
  title: A raw HTML block with tags and Markdown is split
- id: S8
  title: Deeply nested context tags in one HTML block
- id: S9
  title: A tag name followed by a long run of spaces
- id: S10
  title: A closing tag under an opening tag that is a line of a paragraph shows nothing
- id: S11
  title: Context tags nested in another layout render without an error
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystContextTags.ts
- src/core/render/mystGithubAlerts.ts
tested_in_files:
- test/core/comments/inFilePlacement.test.ts
- test/core/render/contextTagDepth.test.ts
- test/core/render/contextTagSplit.test.ts
- test/core/render/linearScans.test.ts
- test/core/render/mystFeatures.test.ts
- test/core/render/mystScenarios.test.ts
- test/core/render/scanEquivalence.test.ts
- test/security/trustReq.pageBuild.requirements.test.ts
- test/session/alertBlockEditOpen.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Context tags render as titled panels

### Normative behavior

When a document holds a lower-case context tag alone on its line with a matching closing tag, Markdown OKF Studio SHALL render a no-icon admonition panel titled with the tag around the Markdown between the tags, mapped from opening to closing line.

### Scenario S1 (nominal): Standalone context tags render as titled panels

- GIVEN an opening and a closing context tag named context around links, bold and a fenced YAML block
- WHEN the preview renders
- THEN a panel titled with the tag holds the rendered Markdown and maps to both lines

### Scenario S2 (boundary): Only the context tag pattern becomes a panel

- GIVEN an inline tag in a sentence
- WHEN the preview renders
- THEN the raw tag is not rendered as HTML and no panel is made, since only the pattern `[a-z][a-z0-9_-]*` (lower-case letters, digits, hyphens and underscores) alone on its line with a matching closing tag becomes a panel

### Scenario S3 (nominal): Nested context tags render as nested panels

- GIVEN an outer tag pair around an inner one
- WHEN the preview renders
- THEN two panels are shown, the inner inside the outer, with distinct source ranges, each pair mapping to its own lines

### Scenario S4 (refusal): Unpaired tags stay visible as text

- GIVEN a context tag with a missing or mismatched closing tag, a tag with attributes, a self-closing tag, or an inner pair with a missing closing tag
- WHEN the preview renders
- THEN the tag and its body show as literal text and no panel is made, the unpaired inner tag staying literal text inside the outer panel; a closing tag whose opening tag is a line of a paragraph above it is the case of S10

### Scenario S5 (refusal): Non-context tags are never grouped

- GIVEN `div`, `details`, `summary`, `table`, `script`, inline XML or fenced `xml` code, or an upper-case or dotted tag
- WHEN the preview renders
- THEN they are never grouped into a panel

### Scenario S6 (nominal): Context tags group inside containers and split raw HTML blocks

- GIVEN a context tag pair inside a block quote, list item, definition list or directive container, or a raw HTML block kept whole by the parser
- WHEN the preview renders
- THEN the pair is grouped as a panel inside its container (for a list item, the panel appears inside the list item) and its Markdown is parsed

### Scenario S7 (boundary): A raw HTML block with tags and Markdown is split

- GIVEN a raw HTML block with tags and Markdown without blank lines holding a GitHub alert
- WHEN the preview renders
- THEN the block is split and the alert is rendered

### Scenario S8 (boundary): Deeply nested context tags in one HTML block

- GIVEN context tag pairs nested in one raw HTML block with no blank line between them
- WHEN the preview renders
- THEN at most 256 levels are split into panels, the content deeper than that is cut by the page's nesting marker, and nesting of 256 levels or less renders as before

| Input | Outcome |
| --- | --- |
| 4,000 nested context tag pairs with no blank line between them | The document renders; at most 256 levels are split into panels; the content deeper than that is cut by the page's nesting marker |
| Nested context tag pairs 256 deep or less | Rendered as today: same page |
| A heading, a label, an `include` directive and an unknown directive nested deeper than 256 levels | Not parsed: the heading is not in the outline, the label does not resolve, the include is not read, no warning is reported for them |

### Scenario S9 (boundary): A tag name followed by a long run of spaces

- GIVEN an HTML block holding `<a`, a long run of spaces and no `>`
- WHEN the preview renders the document
- THEN it is read as no context tag, in time proportional to the text

### Scenario S10 (boundary): A closing tag under an opening tag that is a line of a paragraph shows nothing

- GIVEN a context tag opening line written directly under a line of text, where it is part of the paragraph and shows nothing, and its closing tag alone on its line further down in the same container
- WHEN the preview renders
- THEN neither tag shows, the content between them shows without a panel, and the tags are paired in time proportional to the text

| Input | Outcome |
| --- | --- |
| The same in a block quote, a list item, an included document, around a card or with nested tags | The closing tag shows nothing |
| A closing tag whose opening tag is inside a sentence, in another container or below it, or missing | The closing tag stays visible as text |
| A second closing tag for one opening line | The second one stays visible as text |
| A well-formed pair later in the document | It still makes its panel |
| A review thread marker on the line of the opening tag | The closing tag shows nothing |

### Scenario S11 (boundary): Context tags nested in another layout render without an error

- GIVEN context tags nested in any layout other than the one raw HTML block of S8
- WHEN the preview renders
- THEN the document renders without an error

### Verification notes

- Method: test/core/render/contextTagDepth.test.ts (4,000 nested pairs render with at most 257 parses; 5, 100 and 256 levels give one panel per level; Markdown below level 256 is not parsed); test/security/trustReq.pageBuild.requirements.test.ts (the page of a 4,000-deep block holds the depth marker)
- Method: test/core/render/contextTagDepth.test.ts (scenario S11: "context tag document A renders without an error", "context tag document A2 renders without an error")
- Method: test/core/render/mystFeatures.test.ts (standalone, tag pattern and inline tag: "standalone hyphenated context tags render as mapped Markdown admonitions"; nested and nested unpaired inner tag: "nested context tags preserve each wrapper range"; unpaired and non-context tags: "unsupported context boundaries stay literal and fenced XML stays code")
- Method: test/core/render/mystScenarios.test.ts ("context tags in a list item, a block quote or a definition make their panel inside it": containers; "an upper-case or dotted tag, or an HTML tag, never makes a panel"; "a raw HTML block of context tags around a GitHub alert is split and the alert is rendered"; "a GitHub alert between context tags hides nothing, however the tag lines are written"; "no line between or after context tags is hidden by what it means at the start of a document"; "the parts of a split HTML block that holds an HTML element all stay visible"; "context tags around a GitHub alert make a panel in an included document too"; "the blank line after a GitHub alert still ends the HTML block around the alert")
- Method: test/visual/scenarioDefinitions1.ts (grouping inside containers: visual scenario `context-tags-${theme}-wide`)
- Method: test/core/render/linearScans.test.ts (scenario S9; scenario S10: 20,000 unclosed tags are rendered within three seconds)
- Method: test/core/render/mystScenarios.test.ts (scenario S10: "a closing context tag shows nothing when its opening tag is a line of a paragraph above"; scenarios S4 and S10: "a closing context tag with no such opening line stays visible, and a later pair still makes its panel")
- Method: test/core/comments/inFilePlacement.test.ts (scenario S10: "a comment in text between context tags under a line of text is written and deleted")
- Method: test/core/render/contextTagDepth.test.ts (scenario S3: sibling tag pairs make panels down to the depth the tree keeps)
- Criteria: Only the pattern `[a-z][a-z0-9_-]*` with a matching closing tag becomes a panel; each pair maps to its own lines; grouping works in all listed containers.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-007](../../strs/myst/StRS-MDOKFSTUDIO-MYST-007.md): A writer reads admonitions and context tags as distinct callouts
<!-- okf:links:end -->
