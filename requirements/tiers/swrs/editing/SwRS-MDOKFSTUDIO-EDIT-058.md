---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-058
uuid: 09728e8d-5639-4abc-8348-56d1ad7b7555
title: Select all and copy gives the whole source exactly
description: When a reader selects the whole page and copies, Markdown OKF
  Studio SHALL put the whole source text on the clipboard exactly, frontmatter,
  trailing link definitions, comments and the final line break included.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-010
scenarios:
- id: S1
  title: Select all copies the whole source
- id: S2
  title: A range ending at the start of the next block
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopy.ts
tested_in_files:
- test/core/mapping/rawCopy.test.ts
- test/core/mapping/rawCopyBalanceBlocks.test.ts
- test/integration/realInput/rawCopy.ts
- test/page/runtimeRawCopy.test.ts
- test/visual/rawCopyScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Select all and copy gives the whole source exactly

### Normative behavior

When a reader selects the whole page and copies, Markdown OKF Studio SHALL put the whole source text
on the clipboard exactly, frontmatter, trailing link definitions, comments and the final line break
included.

### Scenario S1 (nominal): Select all copies the whole source

- GIVEN a Select all of the page
- WHEN the copy is taken
- THEN the text/plain is the whole source text

### Scenario S2 (boundary): A range ending at the start of the next block

- GIVEN a range that ends at the start of the next block
- WHEN the copy is taken
- THEN the next block is not part of the copy

### Verification notes

- Method: unit tests of the core in test/core/mapping/rawCopy.test.ts (selecting the whole page returns the source exactly; a real Select all of a document with a final line break and a trailing definition; a range ending at the start of the next block ends at the end of the text before it); real VS Code input test test/integration/realInput/rawCopy.ts; visual scenarios test/visual/rawCopyScenarios.ts.
- Criteria: the whole source is copied, no more

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
