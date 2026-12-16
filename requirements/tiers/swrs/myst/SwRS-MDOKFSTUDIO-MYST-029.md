---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-029
uuid: c9fbb66b-2f14-4195-bd8f-7ab02b04c490
title: An unclosed fence before a heading shows only its opening line
description: When an opening fence has no closing fence and a heading follows
  it, Markdown OKF Studio SHALL show only the opening line as a code block,
  report a warning on it and render the rest of the document.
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
  title: An unclosed fence in the middle of a document
- id: S2
  title: A fence that is closed, or unclosed with no heading after it, is left
    alone
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystUnclosedFences.ts
tested_in_files:
- test/core/render/alertSourceLines.test.ts
- test/core/render/renderReq.syntaxErrors.requirements.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
---

## An unclosed fence before a heading shows only its opening line

### Normative behavior

When an opening fence has no closing fence and a heading follows it, Markdown OKF Studio SHALL show only the opening line as a code block, report a warning on it and render the rest of the document.

### Scenario S1 (nominal): An unclosed fence in the middle of a document
Markdown runs an unclosed fence to the end of the file; the preview departs from that so the sections after it stay visible. The source is never changed.
- GIVEN a document with a ```` ```{list-table} ````, a `:::{table}`, a `:::{note}` or a plain ```` ``` ```` line that has no closing fence, followed by paragraphs and a heading
- WHEN the preview renders
- THEN the opening line appears as a code block, a warning with the code `unclosed-fence` is reported on that line, and the paragraphs and headings after it render as usual, also when the fence is nested in a closed directive or several fences are left open

### Scenario S2 (boundary): A fence that is closed, or unclosed with no heading after it, is left alone

- GIVEN a closed fence, and a fence unclosed to the end of the file with no heading after it
- WHEN the preview renders
- THEN both are unchanged and no unclosed-fence warning is reported: a plain code block runs to the end of the file, and a directive without body is shown as the code block of its lines

### Verification notes

- Method: test/core/render/renderReq.syntaxErrors.requirements.test.ts (the unclosed-fence tests: backtick, colon, plain and nested fences in the middle of a document, two open fences, closed fence, frontmatter and CRLF lines); the visual scenarios myst/v39 and myst/v40 render test/visual/fixtures/65-unclosed-fence-mid-document.md.
- Method: test/core/render/alertSourceLines.test.ts (an unclosed fence after a GitHub alert: the warning and the opening line shown as code carry the fence's own line).
- Criteria: the opening line is one code block, the warning carries the code unclosed-fence on that line, the lines after it render as ordinary content, and the source is never changed.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-002](../../strs/myst/StRS-MDOKFSTUDIO-MYST-002.md): A writer sees constructs a build resolves as labelled placeholders
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-020](SwRS-MDOKFSTUDIO-MYST-020.md): A construct the parser cannot build shows as source code
<!-- okf:links:end -->
