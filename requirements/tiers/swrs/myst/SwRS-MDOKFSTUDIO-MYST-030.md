---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-030
uuid: dd3586d2-12eb-4358-b9d5-dfee60b2ff19
title: A +++ line inside a container renders as text
description: When a +++ line sits inside a container such as a directive, a
  quote, a list item or an alert, Markdown OKF Studio SHALL render it as text
  and keep a +++ line at the document root a block break.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-002
relates_to:
- SwRS-MDOKFSTUDIO-MYST-020
scenarios:
- id: S1
  title: A +++ line inside a container renders as text
- id: S2
  title: A +++ line at the root stays a block break
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystNestedBlockBreaks.ts
tested_in_files:
- test/core/render/blockBreakInContainer.test.ts
- test/core/render/mystScenarios.test.ts
default_owner_email: gaetan@xeberon.net
---

## A +++ line inside a container renders as text

### Normative behavior

When a +++ line sits inside a container such as a directive, a quote, a list item or an alert, Markdown OKF Studio SHALL render it as text and keep a +++ line at the document root a block break.

### Scenario S1 (boundary): A +++ line inside a container renders as text
- GIVEN a `:::{note}` directive whose body holds a line `+++` between the paragraphs "a" and "b"
- WHEN the preview renders
- THEN the note shows the paragraphs "a", "+++" and "b", and the document renders

| Input | Outcome |
| --- | --- |
| `+++` or `+++ {"a": 1}` in a directive body | a paragraph holding the line as text |
| `> +++` (a quote) and `- +++` (a list item) | a paragraph holding `+++` in the quote or the item |
| `+++` last in an alert, or a `- +++` item after an alert | a paragraph holding `+++` |
| a `{code-cell}` (a block the parser makes with no `+++` line), at the root, in a container or in an included document | its code and its output note, with no `+++` paragraph |

### Scenario S2 (boundary): A +++ line at the root stays a block break

- GIVEN a +++ line at the root of the document after a blank line, and a +++ line that splits a card or grid item card body into body and footer
- WHEN the preview renders
- THEN the root line stays a block break and shows no text, and the card keeps its footer split (SwRS-MDOKFSTUDIO-MYST-024)

### Verification notes

- Method: test/core/render/blockBreakInContainer.test.ts (one render per +++ input, the root-level break, and a `{code-cell}` at the root, in each container, beside a written `+++` line and with a `+++` line in its code); test/core/render/mystScenarios.test.ts (a `+++` line and a `{code-cell}` in an included document).
- Criteria: inside a container the line is a paragraph of text and the document renders; at the root it is a block break.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-002](../../strs/myst/StRS-MDOKFSTUDIO-MYST-002.md): A writer sees constructs a build resolves as labelled placeholders
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-020](SwRS-MDOKFSTUDIO-MYST-020.md): A construct the parser cannot build shows as source code
<!-- okf:links:end -->
