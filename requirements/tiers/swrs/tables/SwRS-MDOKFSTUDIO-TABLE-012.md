---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-012
uuid: 4b0dcb78-5bb8-4c26-8ff5-6549729a30eb
title: "The table bar adds a Cell formatting group while a cell editor is open"
description: "When a cell editor is open in a pipe table or a plain list-table, Markdown
  OKF Studio SHALL add a Cell formatting group to the table bar, with only the actions
  allowed in a cell, and apply its buttons, shortcuts and slash menu to the cell text."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-007
depends_on: []
scenarios:
- id: S1
  title: Cell group
- id: S2
  title: A button applies to the cell text
- id: S3
  title: Cmd or Ctrl with B, I, K or E
- id: S4
  title: Block-only shortcut
- id: S5
  title: Slash menu of a cell
- id: S6
  title: Rebuilt bar keeps the group
- id: S7
  title: The group leaves with the editor
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockEditor.ts
- src/page/features/tableCellEditor.ts
- src/page/features/textControls.ts
tested_in_files:
- test/integration/realInput/blockKeys.ts
- test/page/modules/inlineCodeAction.test.ts
- test/page/modules/slashMenu.test.ts
- test/page/runtimePaletteActions.test.ts
- test/visual/capture_edit_checks.py
default_owner_email: gaetan@xeberon.net
---

## The table bar adds a Cell formatting group while a cell editor is open

### Normative behavior

When a cell editor is open in a pipe table or a plain list-table, Markdown OKF Studio SHALL add a Cell formatting group to the table bar, with only the actions allowed in a cell, and apply its buttons, shortcuts and slash menu to the cell text.

### Scenario S1 (nominal): Cell group
| Input | Outcome |
| --- | --- |
| A cell editor open in GFM mode, the bar inspected | After the separator the group holds bold, italic, strikethrough, inline code, link, colour, colour code, emoji and key buttons and no block-only button such as heading, quote, table, image or code fence |
| The same editor in MyST mode, the bar inspected | Sub, sup and the key role are offered |

### Scenario S2 (nominal): A button applies to the cell text
- GIVEN all of the cell text selected and Bold pressed
- WHEN the cell text is read
- THEN it starts with ** and the editor is still open and focused, and Cmd+Z restores the text; the format was applied as one native edit
- AND WHEN the writer then presses Enter, the cell is saved

### Scenario S3 (nominal): Cmd or Ctrl with B, I, K or E
| Input | Outcome |
| --- | --- |
| Text selected in a cell and Cmd+B (Ctrl on other platforms) | The text is bold, the default is prevented and the key is stopped |
| Text selected in a cell and Cmd+K | The link panel opens in the cell |
| Cmd+I in the cell text box | Italic runs on the cell text and the key stays away from the browser |
| Text selected in a cell and Cmd+E (Ctrl+E on other platforms) | The text becomes an inline code span, the default is prevented and the key is stopped, and the cell stays open |

### Scenario S4 (refusal): Block-only shortcut
| Input | Outcome |
| --- | --- |
| Text in a cell and the shortcut of the TODO action pressed | The cell text is unchanged |
| Cmd+B in the same cell | The action runs |

### Scenario S5 (nominal): Slash menu of a cell
| Input | Outcome |
| --- | --- |
| The writer types a slash in a cell editor in MyST mode | The menu lists Bold, Italic, Strikethrough, Inline code, Colour, Link, Emoji, Key, Subscript, Superscript and Key (MyST), and no list entry, Table, Code block, Quote, Rule, Alert, Admonition, Figure or Image; the chosen command runs through the cell formatting group |
| A cell whose caret is inside a colour code | Colour code is listed too |

### Scenario S6 (boundary): Rebuilt bar keeps the group
| Input | Outcome |
| --- | --- |
| The editor moved to another cell by a click, rendered again | The bar element is the same and holds the same group element |
| The editor moved to the next cell by Tab, rendered again | The same bar and the same group are in place |

### Scenario S7 (boundary): The group leaves with the editor
| Input | Outcome |
| --- | --- |
| The editor closed by Escape | No cell group and no table bar are left |
| The editor moved to another cell | The group is still there |

### Verification notes
- Method: test/page/runtimePaletteActions.test.ts, unit tests T35: the cell bar keeps the table operations and adds the inline group after a separator ("Cell group"), T35: Bold in a cell is one native edit, keeps the cell open and Enter still saves it ("A button applies to the cell text"), T35: the bold shortcut works in a cell and stays out of the browser ("Cmd or Ctrl with B, I, K or E", Bold row; the italic and link shortcuts share the same function and have no cell-specific test), T35: the inline code shortcut (Ctrl+E and Cmd+E) works in an open cell editor and stays out of the browser (the Inline code row), T35: block-only shortcuts do nothing in a cell ("Block-only shortcut"), T35: table operations keep the inline group in the rebuilt bar (row and column buttons of "Rebuilt bar keeps the group") and T35: the cell group leaves with the editor (the cell switches of "Rebuilt bar keeps the group", by Tab and by a click, and "The group leaves with the editor": the still-open case by those two moves, then neither the cell group nor the table bar is left after Escape).
- Method: test/page/modules/slashMenu.test.ts, unit test P11: the table cell palette lists only the actions allowed in a cell ("Slash menu of a cell"); the entries are the cell palette's own, so they follow the palette mode.
- Method: test/integration/realInput/blockKeys.ts, real-window scenario scenarioTableCellBold (id table-editing/r08-cell-bold-shortcut) ("A button applies to the cell text", "Cmd or Ctrl with B, I, K or E", Bold row), and scenarioTableCellInlineCode (id table-editing/r09-cell-inline-code-shortcut; the cell text box reads the text in backticks, the cell editor is still open and focused, no Quick Open is shown and Enter saves the cell) ("Cmd or Ctrl with B, I, K or E", Inline code row), run on Windows and Linux with Ctrl+E; Cmd+E on macOS is proven by the simulated test above only.
- Method: test/visual/capture_edit_checks.py, visual check check_cell_bar_formatting ("Cell group", "A button applies to the cell text").
- Criteria: The ids of the buttons in the group and the absence of block-only ones; value, focus and open state of the editor after the press; text after the key and the prevented and stopped flags; unchanged value and no message for a block-only shortcut; the entries of the cell palette; group identity across the render; no cell group element after the close.

### Related requirements
- SwRS-MDOKFSTUDIO-TABLE-010: the row and column buttons that render the cell editor again, and the closing of the slash menu when the bar is rebuilt.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-007](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-007.md): A writer formats the text of a table cell
<!-- okf:links:end -->
