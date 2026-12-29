---
type: StRS
id: StRS-MDOKFSTUDIO-MDEXT-002
uuid: b2040b83-a53f-4521-8b0f-86a46d398ea5
title: A reviewer picks one option of a plan with one click
description: When a reviewer picks an option of a radio choice group in the
  preview, Markdown OKF Studio SHALL move the selection to that option in the
  source as one undoable step.
project: markdown-okf-schema-studio
scope: markdown-extensions
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Choose a radio option
user_need: A reviewer needs to pick one option of an agent's plan in the preview
  and change at most two source lines in one undo step, so that the plan stays
  readable on GitHub.
derived_by:
- SwRS-MDOKFSTUDIO-MDEXT-005
- SwRS-MDOKFSTUDIO-MDEXT-006
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/markdown-extensions.test.ts
accepted_in_files:
- test/integration/radioChoice.test.ts
---

## A reviewer picks one option of a plan with one click

### Normative behavior

When a reviewer picks an option of a radio choice group in the preview, Markdown OKF Studio SHALL move the selection to that option in the source as one undoable step.

### Preserved stakeholder intent

A reviewer of an agent's plan expects to pick one of the options in the preview, with at most two source lines changed in one undo step, and expects the text to stay readable on GitHub.

### Rationale and constraints

- The choice is written in plain Markdown text ('( )' and '(x)' at the start of list items), so the file stays readable where no Studio runs.
- A choice is refused while an edit is open, when the preview is out of date, and for a file that VS Code holds read-only; the previous choice then comes back and the reason shows next to the option.

### Use case diagram

```mermaid
sequenceDiagram
    actor R as Reviewer
    participant P as Preview page
    participant H as Extension host
    participant F as Markdown file
    R->>P: clicks an option, or presses Space or Enter on it
    P->>P: show the option selected at once
    P->>H: choice with the options of the group
    alt an edit is open, the preview is stale or the file is read-only
        H-->>P: refusal with its reason
        P-->>R: the previous choice comes back, the reason shows
    else
        H->>F: (x) on the option, ( ) on the previous one, one undo step
        H->>P: re-render
        P-->>R: the chosen option keeps the focus
    end
```

### Main paths

#### Path S1: Choose a radio option

1. A list holds consecutive items that start with '( )' or '(x)'
   - SwRS-MDOKFSTUDIO-MDEXT-005: the page renders them as one radio group
   - Option SwRS-MDOKFSTUDIO-MDEXT-005 (boundary): only consecutive items form a group
2. The items are shown as a radio group
   - SwRS-MDOKFSTUDIO-MDEXT-006: a click on an unselected option writes '(x)' on it and '( )' on the previous one, as one undo step
   - Option SwRS-MDOKFSTUDIO-MDEXT-006 (refusal): an open editor or a refused choice writes nothing
3. The chosen option is selected

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MDEXT-005](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-005.md): A radio choice list renders as a radio group
  - [SwRS-MDOKFSTUDIO-MDEXT-006](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-006.md): Choosing a radio option moves the selection in the source
<!-- okf:links:end -->
