---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-027
uuid: 174a3c04-f670-473e-93ed-70536c3a7ac9
title: "A content patch keeps the move handles of the tables it kept"
description: "While edit mode is on and a content patch keeps a pipe table or a list-table
  in place with the same rows and header cells, Markdown OKF Studio SHALL keep the
  row and column handles of that table as the same elements and write only what changed."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-002
scenarios:
- id: S1
  title: A kept table and a changed table
- id: S2
  title: A table or the last table removed
- id: S3
  title: A line added above a kept table
- id: S4
  title: "Nothing moved, nothing written"
- id: S5
  title: A kept handle that holds the focus
- id: S6
  title: What makes a table kept
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/tableRowMove.ts
tested_in_files:
- test/page/commentRestyle.test.ts
- test/page/runtimeTableHandlesKept.test.ts
default_owner_email: gaetan@xeberon.net
---

## A content patch keeps the move handles of the tables it kept

### Normative behavior

While edit mode is on and a content patch keeps a pipe table or a list-table in place with the same rows and header cells, Markdown OKF Studio SHALL keep the row and column handles of that table as the same elements and write only what changed.

### Scenario S1 (nominal): A kept table and a changed table
- GIVEN edit mode on and a page with two tables
- WHEN a content patch keeps the first table and changes a row of the second
- THEN the row and column handles of the first table and their layer are the same elements as before, and the second table has new handles

### Scenario S2 (boundary): A table or the last table removed
| Input | Outcome |
| --- | --- |
| A patch that removes one of two tables | The handles of that table are gone and those of the other are the same elements |
| A patch that removes the last table | No handle is left and the handle layer is removed |

### Scenario S3 (boundary): A line added above a kept table
- GIVEN edit mode on and a table that the patch keeps while lines are added above it
- WHEN the patch is applied
- THEN the handles are the same elements and carry the new source line of the table in `data-okf-row-table` and `data-okf-col-table`, and a drag from one of them saves the moved row at the new lines

### Scenario S4 (boundary): Nothing moved, nothing written
| Input | Outcome |
| --- | --- |
| A second placement of the handles with nothing moved | No handle gets a write of `display`, `left` or `top`, whatever pass places them |
| The same pass on a table that is pushed from the left of the pane, and on one that is not, when no width mode layout pass came before it (a resize of the content) | `data-okf-row-shift` is neither removed nor set again |
| The same pass after a width mode layout pass (every content patch runs one, and a breakout can move where an unpushed table would sit) | A pushed table gets the attribute removed, its edge read and the attribute set again, as before; an unpushed table is not written |
| A table whose push changes between two passes | The attribute is set or removed, as the push decides |

### Scenario S5 (boundary): A kept handle that holds the focus
- GIVEN a kept row or column handle that holds the focus and a content patch that comes from elsewhere, not from a move of that handle
- WHEN the patch is applied
- THEN the handle no longer holds the focus, as when the handles were built again; after a move of that handle, the handle of the moved row or column gets the focus again

### Scenario S6 (boundary): What makes a table kept

| Input | Outcome |
| --- | --- |
| A table that is the same element before and after the patch, with the same row elements and header cells in the same order and the same movability | Kept: it keeps its handles |
| A table that is new, or whose rows, header cells or movability changed | Gets new handles |
| A table no longer in the page, or no longer movable | Its handles are removed |
| Several tables | The handles stay in the order of the tables of the page |
| Edit mode turned on | Every handle is built |

### Verification notes
- Method: test/page/runtimeTableHandlesKept.test.ts (a page with two tables in edit mode: the same handle and layer objects for the kept table, new ones for the changed table, removal of a table and of the last table, a line added above and a drag that saves the right row, no style write and no write of the push attribute on a second pass, a push that changes, the focus of a kept handle)
- Method: test/page/commentRestyle.test.ts (the cases with edit mode on: the table handles of the blocks the patch kept are the same elements after a comment save and after a content patch of one paragraph; the restyled element count is printed, no limit)
- Criteria: a kept table keeps its handle elements and layer across a patch; the attributes `data-okf-row-table`, `data-okf-col-table`, `data-okf-row-handles`, `data-okf-col-handles` and `data-okf-row-shift` are written only when their value changes; the push decision is the one of a table laid out without the push

### Related requirements
- SwRS-MDOKFSTUDIO-TABLE-002: the row handle
- SwRS-MDOKFSTUDIO-TABLE-004: the column handle
- SwRS-MDOKFSTUDIO-WORK-015: the content patch keeps an unchanged block in place

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-002](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-002.md): A writer moves a table row or column by its handle in edit mode
<!-- okf:links:end -->
