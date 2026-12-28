---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-047
uuid: 5d0d9d3a-4e3e-450a-a18a-3b95e27218f8
title: An emptied block or list item is deleted with its separator
description: When a writer commits a block editor or list item editor whose text
  is erased, Markdown OKF Studio SHALL delete that top-level block or list item
  with its trailing blank lines and one separator in one edit, keeping the line
  endings of the document.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-006
- StRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: A paragraph in the middle
- id: S2
  title: Edges of the deletion
- id: S3
  title: One edit before an autosave, two after
- id: S4
  title: Cases that keep the placeholder line
- id: S5
  title: An emptied block of an alert body keeps the alert
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/edits/sourceEdits.ts
- src/core/render/mystGithubAlerts.ts
- src/page/features/blockEditor.ts
- src/session/features/blockEdits.ts
tested_in_files:
- test/core/edits/blocksDelete.test.ts
- test/core/edits/sourceEdits.test.ts
- test/core/render/crlfAlerts.test.ts
- test/integration/emptyBlocks.test.ts
- test/page/runtimeBlockDelete.test.ts
- test/session/emptiedBlockDelete.test.ts
default_owner_email: gaetan@xeberon.net
---

## An emptied block or list item is deleted with its separator

### Normative behavior

When a writer commits a block editor or list item editor whose text is erased, Markdown OKF Studio
SHALL delete that top-level block or list item with its trailing blank lines and one separator in
one edit, keeping the line endings of the document.

### Scenario S1 (nominal): A paragraph in the middle

- GIVEN the document `# Title`, `First.` and `Second paragraph.` separated by blank lines, and the editor of "First." erased
- WHEN the writer commits it, before or after the autosave of the empty text reached the document
- THEN the document is `# Title`, a blank line, `Second paragraph.` and the final line break

### Scenario S2 (boundary): Edges of the deletion

- GIVEN an emptied first block, last block, tight list item, loose list item, or a block whose range ends on blank lines, in a document with CR LF or a lone CR
- WHEN the writer commits it
- THEN no blank line is left at the start, the block above keeps the final line break, a tight list stays tight, a loose list keeps one blank line between its items, the trailing blank lines go with the block, and the document's line ending is kept

### Scenario S3 (boundary): One edit before an autosave, two after

- GIVEN an erased editor
- WHEN the writer commits it before any autosave reached the document, or after one wrote the placeholder line
- THEN one edit deletes the block (one undo brings it back), or the autosave and the deletion are two edits (two undos)

### Scenario S4 (refusal): Cases that keep the placeholder line

- GIVEN a block inside a list item, an alert, a quote, an admonition or another container, an item left as `- `, an autosave of an empty text, Escape or Cancel, or held lines that no longer match the block
- WHEN the writer commits it
- THEN no deletion happens: the placeholder line is written, or the original text is written back. The placeholder line is an empty line, except for a block of a GitHub alert body, whose placeholder is the alert's prefix alone; a block of an alert body that has a lazy continuation line (a line without the `>` prefix) also writes an empty line

### Scenario S5 (boundary): An emptied block of an alert body keeps the alert

- GIVEN a GitHub alert whose body holds two paragraphs (also a list, also an alert indented in a list item), and the editor of one paragraph or one item opened alone and erased
- WHEN the writer commits it (Done, Ctrl or Cmd+Enter, a blur that commits), or an autosave writes the empty text
- THEN its lines are replaced by one line holding only the alert's prefix without its trailing space (`>`, or the indentation then `>`), with the document's line ending, and the alert renders whole, with the same type and no plain quote after it

### Verification notes

- Method: test/core/edits/blocksDelete.test.ts (`planEmptiedBlockRemoval`: middle, first and last block, tight and loose list item, range ending on a blank line, CR LF and lone CR).
- Method: test/core/edits/sourceEdits.test.ts (`an emptied block of a GitHub alert body leaves the alert's prefix alone`: scenario 5, and `an emptied block outside an alert body keeps the empty placeholder line`: scenario 4) and test/session/emptiedBlockDelete.test.ts, in LF, CR LF and lone CR (`an erased paragraph of an alert body leaves the alert's prefix, so the alert stays whole`, `an autosave of the empty text writes the alert's prefix once`, `an erased item of an alert indented in a list item leaves the indented prefix`: scenario 5; `an erased paragraph of a MyST admonition still writes an empty line`: scenario 4). The lazy continuation line of scenario 4 is the `a block with a lazy line` assertion of the test `an emptied block outside an alert body keeps the empty placeholder line` in test/core/edits/sourceEdits.test.ts.
- Method: test/session/ (the final save with `deleteWhenEmpty`, before and after an autosave, and without the field).
- Method: test/page/runtimeBlockDelete.test.ts (the final save carries `deleteWhenEmpty` for a top-level block and a list item only, never on an autosave, from a container, or on Escape and Cancel).
- Method: test/core/render/crlfAlerts.test.ts and the render check of test/session/emptiedBlockDelete.test.ts (the emptied alert renders whole, lone CR included).
- Method: test/integration (a real file in LF and CR LF, undo with and without an autosave).
- Criteria: the plan is one edit that starts at the block's start, so the autosave's edit is included in it; `planCut` rules give the separator; only a whitespace-only editor text deletes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-006](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-006.md): A writer adds blocks and starts an empty document from the preview
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
<!-- okf:links:end -->
