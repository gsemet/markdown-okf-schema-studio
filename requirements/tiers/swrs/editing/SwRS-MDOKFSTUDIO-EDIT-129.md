---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-129
uuid: 0da689d6-3dba-4418-977a-a9e0211b84e0
title: "Inline marker buttons toggle their markers around the selection"
description: "When the writer presses Bold, Italic, Strikethrough, Inline code, Subscript,
  Superscript, Key or Key (MyST), Markdown OKF Studio SHALL wrap the selection, or
  the word at a collapsed caret, in the markers of that button, or remove the markers
  when they are already there."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-017
- StRS-MDOKFSTUDIO-EDIT-018
- StRS-MDOKFSTUDIO-EDIT-019
scenarios:
- id: S1
  title: Bold and Italic wrap and unwrap
- id: S2
  title: Empty pair
- id: S3
  title: Bold and Italic share a run of asterisks
- id: S4
  title: Strikethrough wraps and unwraps a double tilde pair
- id: S5
  title: Subscript and Superscript wrap the selection in a role
- id: S6
  title: Key (MyST) wraps the selection in the kbd role
- id: S7
  title: Key wraps the selection in kbd tags
- id: S8
  title: A selection that cuts into a marker run, or that a role cannot hold
- id: S9
  title: Edges, lines and other markers
- id: S10
  title: Inline code wraps and unwraps a backtick run
annotation_exemption: false
exemption_reason:
derived_by: []
supersedes: []
implemented_in_files:
- src/core/palette/paletteActions.ts
- src/page/modules/inlineEditActions.ts
tested_in_files:
- test/integration/realInput/textEditing.ts
- test/page/modules/editActions.test.ts
- test/page/modules/editPalette.test.ts
- test/page/modules/inlineCodeAction.test.ts
- test/page/modules/inlineMarkerRefusals.test.ts
- test/page/modules/toggleStrikethrough.test.ts
- test/page/runtimePaletteActions.test.ts
- test/visual/gfmClosedGapsScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Inline marker buttons toggle their markers around the selection

### Normative behavior

When the writer presses Bold, Italic, Strikethrough, Inline code, Subscript, Superscript, Key or Key (MyST), Markdown OKF Studio SHALL wrap the selection, or the word at a collapsed caret, in the markers of that button, or remove the markers when they are already there.

### Scenario S1 (nominal): Bold and Italic wrap and unwrap

- GIVEN the text say foo now with foo selected
- WHEN Bold is pressed twice
- THEN the first press gives say **foo** now with foo selected and the second restores the text

| Action | Input | Outcome |
| --- | --- | --- |
| Bold | `say [foo] now` | `say **[foo]** now` |
| Italic | `say [foo] now` | `say *[foo]* now` |
| Bold | `say **[foo]** now` (markers outside the selection) | `say [foo] now` |
| Italic | `say *[foo]* now` (markers outside the selection) | `say [foo] now` |
| Bold | `say [**foo**] now` (markers inside the selection) | `say [foo] now` |
| Italic | `say [*foo*] now` (markers inside the selection) | `say [foo] now` |
| Bold | `say **fo\|o** now` (caret in the word) | `say fo\|o now` |
| Italic | `say *fo\|o* now` (caret in the word) | `say fo\|o now` |
| Bold | `**foo\|**` | `foo\|` |
| Bold, then Italic, then Italic, then Bold on `x foo y` with foo selected | | `x ***foo*** y` after the first two presses, then `x foo y` with the same selection |

### Scenario S2 (nominal): Empty pair

- GIVEN the caret between two spaces
- WHEN Italic is pressed
- THEN the text gets two single asterisks with the caret between them

| Action | Input | Outcome |
| --- | --- | --- |
| Bold | `say \| now` | `say **\|** now` |
| Italic | `say foo\| now` (caret after a word) | `say foo*\|* now` |
| Bold | `\|` | `**\|**` |
| Bold | `x **\|** y` (empty pair) | `x \| y` |
| Italic | `x *\|* y` (empty pair) | `x \| y` |
| Strikethrough | `say \| now` (caret outside a word) | `say ~~\|~~ now` |
| Strikethrough | `x ~~\|~~ y` (empty pair) | `x \| y` |

### Scenario S3 (nominal): Bold and Italic share a run of asterisks

- GIVEN the text foo selected inside ***foo***
- WHEN Bold is pressed and then Italic
- THEN Bold leaves *foo* and Italic then unwraps the text; each press removes only its share

- GIVEN the text foo selected inside *foo*
- WHEN Bold is pressed
- THEN the run becomes ***foo***

| Action | Input | Outcome |
| --- | --- | --- |
| Bold | `*[foo]*` | `***[foo]***` |
| Italic | `**[foo]**` | `***[foo]***` |
| Italic | `***[foo]***` | `**[foo]**` |
| Bold | `***[foo]***` | `*[foo]*` |
| Bold | `***fo\|o***` | `*fo\|o*` |
| Italic | `***fo\|o***` | `**fo\|o**` |

### Scenario S4 (nominal): Strikethrough wraps and unwraps a double tilde pair

- GIVEN the text say foo now with foo selected
- WHEN Strikethrough is pressed
- THEN the text is say ~~foo~~ now with foo selected

- GIVEN the caret inside ~~foo~~
- WHEN Strikethrough is pressed
- THEN the markers are removed and the caret stays in the word

| Input | Outcome |
| --- | --- |
| `say ~~[foo]~~ now` (markers outside the selection) | `say [foo] now` |
| `say [~~foo~~] now` (markers inside the selection) | `say [foo] now` |
| `say ~~fo\|o~~ now` | `say fo\|o now` |
| `a[ foo ]b` (blanks at the selection edges are ignored) | `a ~~[foo]~~ b` |
| `[a` newline `b]` (multi-line selection) | `~~[a` newline `b]~~` |
| `5~1\|0~20` (caret in `10`, both single tildes glued between a digit and a digit) | `5~~1\|0~~20`: `10` is struck, the caret stays at the same place in the word |
| `5~[10]~20` | `5~~[10]~~20`, `10` still selected |
| `5[~10~]20` (the glued tildes selected with the text) | `5~~[10]~~20`, `10` selected |
| `a~\|b~c`, `1~2~3\|~4` (letters, or a longer chain) | `a~~\|b~~c`, `1~2~~3\|~~4`: only the two tildes around the word become pairs |
| `~x\|~y` (only the closing single tilde glued) | `~~x\|~~y`: `x` is struck |
| `a~[x]~ b` (only the opening single tilde glued) | `a~~[x]~~ b`: `x` is struck, still selected |
| `say ~fo\|o~ now` (a single pair that strikes, no tilde glued) | `say fo\|o now`: the press removes the pair |
| `5~~1\|0~~20` (second press on the pairs the button made) | `51\|020`: the ordinary removal of a `~~` pair |

A press always strikes: a word between two single tildes of which at least one is glued between two letters or digits gets one tilde more on each side, so both become pairs. When neither is glued the single pair already strikes and the press removes it. The same holds in a table cell editor.

The Strikethrough button has no keyboard shortcut.

### Scenario S5 (nominal): Subscript and Superscript wrap the selection in a role

- GIVEN the selected 2 in H2O
- WHEN Subscript is pressed
- THEN the 2 is wrapped in the sub role and stays selected; with nothing selected the caret is put between the quotes of the role

- GIVEN the caret in a table cell editor
- WHEN Subscript or Superscript is pressed
- THEN both buttons work as in a block editor

### Scenario S6 (nominal): Key (MyST) wraps the selection in the kbd role

- GIVEN the selected word Ctrl
- WHEN Key (MyST) is pressed
- THEN the word is wrapped in the kbd role

- GIVEN no selection
- WHEN Key (MyST) is pressed
- THEN `{kbd}` with the sample Ctrl+K is inserted with Ctrl+K selected

| Input | Outcome |
| --- | --- |
| Key (MyST) pressed in a table cell | The action works |
| Key (MyST) pressed on text that already has markup | Unlike Key, it never removes existing markup |

### Scenario S7 (nominal): Key wraps the selection in kbd tags

- GIVEN a selected word
- WHEN Key is pressed twice
- THEN the word is wrapped in kbd tags and then unwrapped; the tags are also removed when the selection or its surroundings already have them

| Input | Outcome |
| --- | --- |
| The caret with no selection | A kbd element holding Key is inserted with Key selected |
| Key pressed in a table cell editor | Key works in a table cell too |

### Scenario S8 (refusal): A selection that cuts into a marker run, or that a role cannot hold

- GIVEN a selection that starts inside a run of asterisks and ends outside it
- WHEN Bold is pressed
- THEN no edit is produced

- GIVEN a selection that covers the content with its whole run
- WHEN Bold is pressed
- THEN the markers are handled as usual

- GIVEN a selection that contains a backtick (Subscript, Superscript or Key (MyST)) or a line break (Subscript or Superscript)
- WHEN the button is pressed
- THEN no edit is produced

| Action | Input | Outcome |
| --- | --- | --- |
| Bold | `**f[oo]**` | no edit |
| Italic | `*[fo]o*` | no edit |
| Bold | `[*foo*]` (selection includes the markers) | not refused: the markers are handled as usual |
| Superscript | a selection that contains a backtick | no edit |
| Key (MyST) | a selection that contains a backtick | no edit |

### Scenario S9 (boundary): Edges, lines and other markers

| Action | Input | Outcome |
| --- | --- | --- |
| Bold | `a[ foo ]b` (blanks at the selection edges) | `a **[foo]** b` (the markers go around the trimmed content) |
| Bold | `**a**[ b ]**c**` (blanks between two spans) | `**a** **[b]** **c**` (not a wrapped selection) |
| Bold | `[a` newline `b]` (multi-line selection) | `**[a` newline `b]**` (one span) |
| Bold | `[_foo_]` (underscores) | `**[_foo_]**` (underscores are not recognised as markers and stay in place) |

A run holds bold when it has two or more asterisks and italic when its length is odd.

### Scenario S10 (nominal): Inline code wraps and unwraps a backtick run

- GIVEN the text say foo now with foo selected, in a block or a table cell
- WHEN Inline code is pressed, or Ctrl+E (Cmd+E on macOS)
- THEN the text is say `foo` now, and pressing it again gives back say foo now

| Action | Input | Outcome |
| --- | --- | --- |
| Inline code | `fo\|o` (collapsed caret in a word) | `` `[foo]` ``: the word is wrapped and selected |
| Inline code | `[a` newline `b]` or blanks at the selection edges | the backticks go around the trimmed content |
| Inline code | `a \| b` (collapsed caret in blanks) | an empty pair ` `` ` with the caret between |
| Inline code | an empty pair ` `` ` with the caret inside | the pair is removed |
| Inline code | the selection `a`b` holds a backtick | the run is the shortest one not found in the text, padded by one space on each side when the text starts or ends with a backtick, so ``` `` a`b `` ``` |
| Inline code | ``` `` a`b `` ``` selected, or surrounding the selection | the run and its padding are removed |
| Inline code | a bare backtick next to the selection, with no padding | no edit, the backtick may belong to another span |

Inline code has the shortcut Cmd or Ctrl with E (see SwRS-MDOKFSTUDIO-EDIT-088) and is also a button of the table cell menu. Limit: with the caret inside a longer code span, only the word at the caret is wrapped again, as Strikethrough does.

### Verification notes

- Method: test/page/modules/editActions.test.ts (data-driven rows named editActions bold, editActions italic and editActions strikethrough for wrap, unwrap, empty pair, shared run and boundary; unit tests for sub and sup, roleKbd and kbd: wrap and refusal, sample, table cell)
- Method: test/page/modules/toggleStrikethrough.test.ts (the rows of scenario Strikethrough wraps and unwraps a double tilde pair for glued single tildes, in block and cell scope, each struck result rendered to one `del` holding the word; the second press)
- Method: test/page/modules/inlineCodeAction.test.ts (wrap, unwrap, caret word, empty pair, runs longer than one, padding, a bare backtick refusal, table cell scope)
- Method: test/page/modules/editPalette.test.ts (Details, Footnote, Mermaid and Key are one-click actions; sample and table cell)
- Method: test/page/modules/inlineMarkerRefusals.test.ts (Italic between two spaces, a selection that includes its whole run, the backtick and line break refusals of the roles, Key (MyST) on text that already has the role)
- Criteria: The markers go around the trimmed content, markers inside or just outside the selection count as present, underscores are not recognised, a multi-line selection is wrapped as one span, a run holds bold when it has two or more asterisks and italic when its length is odd, the refusal applies when exactly one side has markers that the selection does not cover, the roles never accept a backtick, and Key (MyST) never removes existing markup.
- Details: the selection is wrapped ignoring the blanks at its edges; an empty pair is inserted at a caret outside a word (scenario Empty pair); no edit is produced when the markers cannot be written safely, that is for a selection that cuts into a run of asterisks on one side only, or that holds a backtick or a line break where a role is written (scenario A selection that cuts into a marker run, or that a role cannot hold).
- Notation: in the tables of the scenarios, [ ] marks the selection and | marks the caret.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-012: the rendering of a kbd element.
- SwRS-MDOKFSTUDIO-EDIT-088: the Cmd or Ctrl with E shortcut of Inline code.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-017](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-017.md): A writer formats text with buttons and shortcuts
  - [StRS-MDOKFSTUDIO-EDIT-018](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-018.md): A writer inserts GitHub Flavored Markdown constructs
  - [StRS-MDOKFSTUDIO-EDIT-019](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-019.md): A writer inserts MyST constructs
<!-- okf:links:end -->
