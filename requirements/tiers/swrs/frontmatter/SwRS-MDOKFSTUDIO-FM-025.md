---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-025
uuid: b37a820d-e7e7-4737-83a2-46291d188e59
title: A writer edits a text value as one or several lines
description: "When a writer edits a text field, or a string in a field with no declared
  type, Markdown OKF Studio SHALL show a text box in which Enter saves a one-line value,
  Enter adds a line in a multi-line value and Cmd or Ctrl+Enter saves, writing a value
  with line breaks as a YAML literal block."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-005
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-013
scenarios:
- id: S1
  title: Enter saves a one-line text value
- id: S2
  title: In a multi-line value Enter adds a line and Cmd or Ctrl+Enter saves
- id: S3
  title: Keys that do not save a text value
- id: S4
  title: Trailing line breaks of the typed value
- id: S5
  title: A multi-line value is written as a literal block
- id: S6
  title: Values that are not text are edited as YAML text
- id: S7
  title: A field just added opens an empty box
- id: S8
  title: A text value without a declared type stays the text typed
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/frontmatterSerialize.ts
- src/page/features/frontmatterValueEditor.ts
tested_in_files:
- test/core/frontmatter/okfFrontmatterPatches.test.ts
- test/page/fmtableReqFrontmatter.requirements.test.ts
- test/page/runtimeFrontmatterEditor.test.ts
- test/walks/frontmatter.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer edits a text value as one or several lines

### Normative behavior

When a writer edits a text field, or a string in a field with no declared type, Markdown OKF Studio SHALL show a text box in which Enter saves a one-line value, Enter adds a line in a multi-line value and Cmd or Ctrl+Enter saves, writing a value with line breaks as a YAML literal block.

### Scenario S1 (nominal): Enter saves a one-line text value

- GIVEN a text field title holding a one-line value, its editor open in the one-row text box
- WHEN the writer presses Enter
- THEN one previewFrontmatterSave is posted with the typed value

### Scenario S2 (nominal): In a multi-line value Enter adds a line and Cmd or Ctrl+Enter saves

- GIVEN a text field editor whose value has two lines
- WHEN the writer presses Enter, then Cmd or Ctrl+Enter
- THEN Enter adds a line and posts nothing, and Cmd or Ctrl+Enter posts one previewFrontmatterSave with the typed value

### Scenario S3 (refusal): Keys that do not save a text value

| Input | Outcome |
| --- | --- |
| Enter during IME composition in a one-line value | The key is ignored and nothing is posted |
| Shift+Enter in the text box of a text field | The key is left to the text box, which adds a line, and nothing is posted |
| Alt+Enter in the same editor | Nothing is posted |

### Scenario S4 (boundary): Trailing line breaks of the typed value

| Input | Outcome |
| --- | --- |
| Original value without a trailing line break, two empty lines typed after the text, then save | The posted fieldValue has no trailing line break |
| Original value ending with a line break, saved without removing it | The trailing line break is kept in the posted value |

### Scenario S5 (nominal): A multi-line value is written as a literal block

- GIVEN a plain frontmatter field description holding one line, followed by the field b: 2
- WHEN the value "a\nb" (two lines) is saved for description
- THEN the field is written as a literal block (description: |- then the lines a and b indented), and the line b: 2 and the fences stay unchanged

### Scenario S6 (nominal): Values that are not text are edited as YAML text

- GIVEN a document without a schema and a field tags holding an object (the same box serves every value without a schema that is neither a string nor a list, an empty value included, a list-typed field with a non-list value and an object value)
- WHEN the writer opens its editor
- THEN a text box labelled "Frontmatter tags" shows the value as YAML, its rows between 1 and 20; Enter adds a line and Cmd or Ctrl+Enter saves

### Scenario S7 (boundary): A field just added opens an empty box

- GIVEN a field just added, whose value is the empty string
- WHEN its editor opens
- THEN the text box starts empty instead of showing the two quote characters

### Scenario S8 (nominal): A text value without a declared type stays the text typed

| Input | Outcome |
| --- | --- |
| Document without a schema, title: Release notes; the writer types Fix for bug #12 and presses Enter | The box shows the text without YAML quoting, Enter saves, and title reads back as the string Fix for bug #12 |
| The same, Step 1: install typed | title reads back as the string Step 1: install, not a mapping |
| The same, [draft] Ann typed | title reads back as the string [draft] Ann, and nothing is refused |
| title: "1.0", the writer types 2.0 | title reads back as the string 2.0, not the number 2 |
| A document with a schema, a field it does not declare, holding text | The typed text is saved as that string too |

### Verification notes

- Method: test/page/runtimeFrontmatterEditor.test.ts (Enter saves a one-line frontmatter text field, IME Enter, Shift+Enter and Alt+Enter post nothing; Enter in a multi-line value inserts a line and Cmd or Ctrl+Enter saves; trailing line breaks dropped and kept; schema-free values that are not text use a generic YAML editor with Enter inserting a line).
- Method: test/page/fmtableReqFrontmatter.requirements.test.ts (a field just added starts empty, in the text box and in the YAML box; the text typed over a string of unknown type, with and without a schema, is planned as a save and read back as that string).
- Method: test/core/frontmatter/okfFrontmatter.test.ts (a multi-line value on a plain field is written as a literal block; marker file test/core/frontmatter/okfFrontmatter.test.ts).
- Criteria: Posted fieldValue compared in each case; the YAML text box has 1 to 20 rows.
- Detail: the saved value keeps no trailing line break unless the original had one (scenario S4).
- Detail: a string of unknown type is posted with no fieldValueFormat, so the host writes it as a string; the text box cannot turn it into a number, a list or an object; an edit of the source does.

### Known issues

- Known issue: objects are edited as de-indented YAML and a YAML parser error is shown as raw, possibly multi-line text.
- Known issue: an empty value (title: with nothing after it) is not text, so it opens the YAML box and text typed there is read as YAML: Step 1: install becomes a mapping.
- Known issue: a field of schema type object that holds a string opens the text box, so a mapping typed there is saved as a string, which the schema check refuses; the mapping is typed in the source instead.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-028: the commit rules of every field editor (leaving the editor, Escape).
- SwRS-MDOKFSTUDIO-FM-027: the shape of the save message these editors post.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-005](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-005.md): A writer edits metadata values in place with fitting controls
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
