---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-007
uuid: b19f2744-504c-472b-9795-6527bdf0fc0a
title: A writer reads admonitions and context tags as distinct callouts
description: When a document uses a MyST admonition of any kind or a pasted
  context tag, Markdown OKF Studio SHALL show it in the preview, without a
  Sphinx build, as a titled callout whose body stays Markdown, and keep a tag it
  does not group visible as text.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: An admonition
- id: S2
  title: A pasted context tag
user_need: A writer needs admonitions and pasted context tags to look like the
  callouts readers will see, without building, so that notes, warnings and
  prompts can be reviewed in VS Code.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-003
- SwRS-MDOKFSTUDIO-MYST-004
- SwRS-MDOKFSTUDIO-MYST-005
- SwRS-MDOKFSTUDIO-MYST-027
supersedes: []
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/myst.test.ts
accepted_in_files:
- test/integration/acceptance/myst.acceptance.ts
---

## A writer reads admonitions and context tags as distinct callouts

### Normative behavior

When a document uses a MyST admonition of any kind or a pasted context tag, Markdown OKF Studio SHALL show it in the preview, without a Sphinx build, as a titled callout whose body stays Markdown, and keep a tag it does not group visible as text.

### Preserved stakeholder intent

Writers want every admonition kind, custom title, dropdown and nesting to look like a distinct callout, and pasted context tags to stay readable and inert, so that they can review the document without building.

### Rationale and constraints

- Admonitions: all ten named kinds, custom titles, version admonitions (versionadded, versionchanged, deprecated) and Quarto callouts, shown as a coloured callout with title and body; the same look holds in dark and light themes.
- Nesting and dropdowns: an inner admonition shows inside its parent, and a dropdown collapses under its title.
- Context tags: pasted prompt-style tags are shown as a readable panel, never executed as HTML and never losing content; unknown or unpaired tags stay visible as text.
- Taken from an earlier, broader StRS of the MyST scope (retired), which this StRS and three others replace.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    W->>P: writes an admonition or a pair of context tags
    alt an admonition of a named kind, a version admonition or a Quarto callout
        P-->>W: a panel with the title, accent colour, badge and Markdown body of its kind
    else an admonition inside another, or a dropdown
        P-->>W: the inner panel inside its parent, the dropdown collapsed under its title
    else a context tag alone on its line with its closing tag
        P-->>W: a panel titled with the tag around the Markdown between the tags
    else an unpaired or non-context tag
        P-->>W: the tag stays visible as text
    end
```

### Main paths

#### Path S1: An admonition

1. A document holds an admonition directive
   - SwRS-MDOKFSTUDIO-MYST-003: the page renders a panel with the title, accent colour, badge and Markdown body of its kind
   - Option SwRS-MDOKFSTUDIO-MYST-003 (boundary): a kind outside the named list
2. The admonition is drawn as a panel
   - SwRS-MDOKFSTUDIO-MYST-004: an admonition that contains another directive shows the inner panel inside its parent
   - Option SwRS-MDOKFSTUDIO-MYST-027 (boundary): a dropdown admonition collapses under its title
3. Nested directives are drawn as panels inside their parent

#### Path S2: A pasted context tag

1. A document holds a lower-case context tag alone on its line, with its closing tag
   - SwRS-MDOKFSTUDIO-MYST-005: the page renders a panel titled with the literal tag around the Markdown between the tags
   - Option SwRS-MDOKFSTUDIO-MYST-005 (refusal): an unpaired or non-context tag stays visible as text
2. The context is drawn as a titled panel

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-003](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-003.md): Admonitions render as coloured callouts with a title
  - [SwRS-MDOKFSTUDIO-MYST-004](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-004.md): Admonitions nest and map as one block
  - [SwRS-MDOKFSTUDIO-MYST-005](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-005.md): Context tags render as titled panels
  - [SwRS-MDOKFSTUDIO-MYST-027](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-027.md): Dropdown admonitions collapse under their title
<!-- okf:links:end -->
