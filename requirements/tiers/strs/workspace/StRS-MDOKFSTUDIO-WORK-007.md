---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-007
uuid: a594cfcd-a051-49c0-9995-858580e39c96
title: "A reader finds the Studio settings in clear groups"
description: "When a reader opens the Studio settings in the settings editor, Markdown
  OKF Studio SHALL list them in titled groups, each in a fixed order, with their defaults
  and descriptions."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Find and set a Studio setting
user_need: "A reader needs every Studio setting grouped by what it controls, with
  a default and an explanation, so that a setting is found and understood before it
  is changed."
derived_by:
- SwRS-MDOKFSTUDIO-WORK-026
- SwRS-MDOKFSTUDIO-WORK-061
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/security/installAndPackage.test.ts
accepted_in_files:
- test/integration/acceptance/lifecycle-sync.acceptance.ts
---

## A reader finds the Studio settings in clear groups

### Normative behavior

When a reader opens the Studio settings in the settings editor, Markdown OKF Studio SHALL list them
in titled groups, each in a fixed order, with their defaults and descriptions.

### Preserved stakeholder intent

A reader needs every Studio setting grouped by what it controls, with a default and an explanation,
so that a setting is found and understood before it is changed.

### Rationale and constraints

- A setting that is not set reads as its default; a stored value of the wrong type is normalized.
- The groups come in a fixed order (Preview, Editing, Frontmatter, Comments, PlantUML), and each setting has its own place in its group.
- Every setting carries a description, so that the reader knows what it changes before setting it.

### Use case diagram

```mermaid
sequenceDiagram
    actor Reader
    participant VS as VS Code
    participant Ext as Extension manifest
    Reader->>VS: opens Settings
    VS->>Ext: reads the contributed settings
    Ext-->>VS: groups in order, with defaults and descriptions
    VS-->>Reader: lists the groups
```

### Main paths

#### Path S1: Find and set a Studio setting

1. The reader opens the settings editor
   - SwRS-MDOKFSTUDIO-WORK-026: the Studio settings are listed in the groups Preview, Editing, Frontmatter, Comments and PlantUML, in that order
2. The Studio settings are listed in their groups
   - SwRS-MDOKFSTUDIO-WORK-026: each setting shows its default and a description
   - Option SwRS-MDOKFSTUDIO-WORK-026 (boundary): a setting with nothing stored reads as its default
3. Each setting shows its default and its description

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-026](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-026.md): The settings editor lists the Studio settings in titled groups
  - [SwRS-MDOKFSTUDIO-WORK-061](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-061.md): Markdown OKF Studio reads an unset setting as its default
<!-- okf:links:end -->
