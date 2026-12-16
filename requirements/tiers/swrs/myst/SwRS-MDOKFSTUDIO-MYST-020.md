---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-020
uuid: 482c1fbd-58b7-4b2a-933e-629e21977a6e
title: A construct the parser cannot build shows as source code
description: When a document holds a directive or fence the parser cannot build,
  Markdown OKF Studio SHALL render the raw source lines of that construct as a
  code block and render the rest of the document instead of failing the render.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-002
relates_to:
- SwRS-MDOKFSTUDIO-MYST-029
- SwRS-MDOKFSTUDIO-MYST-030
scenarios:
- id: S1
  title: An unclosed or empty directive shows its source
- id: S3
  title: Nested constructs and frontmatter
- id: S4
  title: Labels and includes are not touched
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystDirectiveErrors.ts
tested_in_files:
- test/core/render/renderReq.syntaxErrors.requirements.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A construct the parser cannot build shows as source code

### Normative behavior

When a document holds a directive or fence the parser cannot build, Markdown OKF Studio SHALL render the raw source lines of that construct as a code block and render the rest of the document instead of failing the render.

### Scenario S1 (nominal): An unclosed or empty directive shows its source
The parser reports a directive without its required body as an error the HTML writer cannot emit; the construct is shown as written instead.
- GIVEN a document ending with a ```` ```{list-table} ```` line, or holding a `:::{table} Caption` fence with no body, and other text around it
- WHEN the preview renders
- THEN the lines of the construct, options and closing fence included, appear as one code block in place, and the text before and after renders as usual

### Scenario S3 (boundary): Nested constructs and frontmatter
- GIVEN an unclosed directive inside a `{note}` admonition, or a document with frontmatter or CRLF line breaks
- WHEN the preview renders
- THEN the raw block sits inside the admonition, and its lines are those of the document, frontmatter lines counted

### Scenario S4 (refusal): Labels and includes are not touched
| Input | Outcome |
| --- | --- |
| A label opened with `(name` and never closed | the line stays a paragraph |
| A `)=` target with no label before it | the line stays a paragraph |
| An `{include}` directive without a path | the existing inert placeholder with its warning, not a code block |
| A directive error with no usable position (for example one from an included file) | the code block holds the opening fence rebuilt from the directive name and arguments |

### Verification notes

- Method: test/core/render/renderReq.syntaxErrors.requirements.test.ts (unclosed backtick and colon directives, options without body, nested directive, empty directive at the end of the file, labels, frontmatter and CRLF, the fixture, the rebuilt opening line); the visual scenarios myst/v37 and myst/v38 render the fixture test/visual/fixtures/64-unclosed-directives.md.
- Criteria: the render never fails; each broken construct is one code block of its own lines; the rest of the document renders.
- Known issue: only a fence left open before a heading reports a diagnostic (SwRS-MDOKFSTUDIO-MYST-029); a directive shown raw for another reason (no body, or open to the end of the file with no heading after it) has no hint.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-002](../../strs/myst/StRS-MDOKFSTUDIO-MYST-002.md): A writer sees constructs a build resolves as labelled placeholders
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-029](SwRS-MDOKFSTUDIO-MYST-029.md): An unclosed fence before a heading shows only its opening line
  - [SwRS-MDOKFSTUDIO-MYST-030](SwRS-MDOKFSTUDIO-MYST-030.md): A +++ line inside a container renders as text
<!-- okf:links:end -->
