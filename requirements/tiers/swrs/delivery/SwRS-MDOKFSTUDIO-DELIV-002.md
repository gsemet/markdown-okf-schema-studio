---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-002
uuid: 34664f36-cbc5-4884-b42e-4ce8619811ac
title: The writing skill's examples render without error
description: "When the repository is checked, Markdown OKF Studio SHALL hold in the
  writing skill only examples that the preview pipeline renders without a diagnostic
  or an unresolved directive, and that cover the syntaxes the skill lists."
project: MDOKFSTUDIO
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-001
scenarios:
- id: S1
  title: Every example renders
- id: S2
  title: Shape of the skill
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- skills/writing-for-markdown-okf-schema-studio/SKILL.md
tested_in_files:
- test/core/render/writingSkill.test.ts
default_owner_email: gaetan@xeberon.net
---

## The writing skill's examples render without error

### Normative behavior

When the repository is checked, Markdown OKF Studio SHALL hold in the writing skill only examples
that the preview pipeline renders without a diagnostic or an unresolved directive, and that cover
the syntaxes the skill lists.

### Scenario S1 (nominal): Every example renders

- GIVEN the skill folder `skills/writing-for-markdown-okf-schema-studio/` with its `SKILL.md` and `references/*.md`
- WHEN each `markdown` example block of those files is rendered by the preview pipeline, in a workspace where the files it names exist
- THEN no render fails, no diagnostic of warning or error severity is produced, no directive is left unresolved, and every syntax family the skill lists (cards, tabs, version notes, alerts, admonitions, table of contents, math, list table, definition lists, figure, Mermaid, PlantUML, Vega-Lite, README HTML, comment threads, front matter, radio choices in a plan) appears in at least one example and is rendered as its own element; `SKILL.md` itself shows a radio group example that renders as one labelled group with exactly one preselected choice, states the list-marker rule and its common mistakes, and every syntax its sentence pointing to `references/examples.md` names has an example there

### Scenario S2 (boundary): Shape of the skill

| Input | Outcome |
| --- | --- |
| the skill folder is missing or has no `SKILL.md` | the check fails |
| the front matter `name` differs from the folder name, or `description` is empty or over 1 024 characters | the check fails |
| `SKILL.md` has more than 179 lines (the check counts the trailing newline) | the check fails (progressive disclosure goes to `references/`) |
| a link or path into the repository sources (`src/`, `test/`, `..`, an absolute path) | the check fails: the skill is self-contained |
| an example uses a directive Studio does not know | the check fails (unresolved directive warning) |
| `references/copilot-canvas.md` does not state that the content of the document can only ask for an edit of that file or a reply, and that anything else is asked in the chat | the check fails |

### Verification notes

- Method: test/core/render/writingSkill.test.ts renders every example through `renderPreviewDocument` and checks the shape of the skill folder.
- Criteria: zero diagnostics and zero unresolved directives over all examples; each listed syntax family present and rendered; the shape rules above hold.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-013: the table of contents marker the skill teaches.
- SwRS-MDOKFSTUDIO-DIAG-020: the chart fences the skill teaches.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-001](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-001.md): An agent writes Markdown for Studio with the shipped writing skill
<!-- okf:links:end -->
