---
type: StRS
id: StRS-MDOKFSTUDIO-DELIV-001
uuid: 79f65903-9430-474a-8a73-332dc848da17
title: An agent writes Markdown for Studio with the shipped writing skill
description: "Where the writer installs the Studio plugin in an agent host, Markdown
  OKF Studio SHALL ship a writing skill that lets the agent write Markdown that the
  Studio renders without error."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Install the skill and write Markdown
user_need: "A writer needs the agent to write Markdown that the Studio renders without
  error, so that the writing skill shipped with the Studio plugin teaches the agent
  the syntaxes the Studio supports."
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-002
- SwRS-MDOKFSTUDIO-DELIV-003
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/delivery.test.ts
accepted_in_files:
- test/integration/acceptance/rendering-core.acceptance.ts
---

## An agent writes Markdown for Studio with the shipped writing skill

### Normative behavior

Where the writer installs the Studio plugin in an agent host, Markdown OKF Studio SHALL ship a
writing skill that lets the agent write Markdown that the Studio renders without error.

### Preserved stakeholder intent

A writer needs the agent to write Markdown that the Studio renders without error, so that the
writing skill shipped with the Studio plugin teaches the agent the syntaxes the Studio supports.

### Rationale and constraints

- The skill is one folder, shared by every agent host through its plugin manifest; no copy exists.
- The skill is self-contained and its examples are checked by the preview pipeline.
- The plugin manifests stay out of the extension package.

### Use case diagram

```mermaid
flowchart LR
    W[Writer] -->|installs the plugin| H[Agent host]
    H -->|resolves to the one skill folder| S[Writing skill]
    A[Coding agent] -->|reads| S
    A -->|writes| D[Markdown document]
    D -->|rendered by| P[Studio preview]
    W -->|reads| P
```

### Main paths

#### Path S1: Install the skill and write Markdown

1. The writer installs the Studio plugin in an agent host
   - SwRS-MDOKFSTUDIO-DELIV-003: the plugin and the marketplaces resolve to the one skill folder
2. The agent reads the writing skill
   - SwRS-MDOKFSTUDIO-DELIV-002: every example of the skill renders without error
3. The agent writes Markdown that Studio renders

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-002](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-002.md): The writing skill's examples render without error
  - [SwRS-MDOKFSTUDIO-DELIV-003](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-003.md): The agent skills are packaged as an installable agent plugin
<!-- okf:links:end -->
