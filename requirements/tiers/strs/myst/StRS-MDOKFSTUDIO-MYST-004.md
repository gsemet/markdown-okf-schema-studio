---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-004
uuid: 6dc4b21c-8a19-42ee-b55b-d508ae4d265e
title: A writer learns of Sphinx configuration gaps before building
description: When a Sphinx project's configuration does not enable MyST syntax
  used in a document, Markdown OKF Studio SHALL tell the writer which syntax is
  missing and where, without running the configuration file.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Missing extensions are reported
- id: S2
  title: The banner
user_need: A writer needs to learn about unsupported syntax before building,
  through a quiet warning with a path to details, so that failed builds are
  avoided and the writer is not interrupted.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-016
- SwRS-MDOKFSTUDIO-MYST-017
- SwRS-MDOKFSTUDIO-MYST-018
- SwRS-MDOKFSTUDIO-MYST-019
- SwRS-MDOKFSTUDIO-MYST-028
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/myst.test.ts
accepted_in_files:
- test/integration/acceptance/myst.acceptance.ts
- test/integration/mystDiagnostics.test.ts
---

## A writer learns of Sphinx configuration gaps before building

### Normative behavior

When a Sphinx project's configuration does not enable MyST syntax used in a document, Markdown OKF Studio SHALL tell the writer which syntax is missing and where, without running the configuration file.

### Preserved stakeholder intent

Writers need to learn about unsupported syntax before building so that they avoid failed builds, and need a quiet warning with a path to details so that they can act without being interrupted.

### Rationale and constraints

- The configuration file is read as text and never executed.
- The banner can be closed and does not block editing; it also appears in Restricted Mode.

### Use case diagram

```mermaid
sequenceDiagram
    actor A as Sphinx author
    participant P as Preview page
    participant H as Extension host
    A->>P: opens a document that uses MyST syntax
    H->>H: reads the nearest conf.py as text, never running it
    alt conf.py does not enable an extension the document uses
        H-->>P: one warning per missing extension, at its first use
        P-->>A: a one-line banner with the count, Open Problems and Close
        opt a trusted workspace
            H-->>A: the warnings in the Problems view
        end
        A->>P: clicks Open Problems
        P->>H: asks to open the Problems view
        H-->>A: the Problems view opens
    else the enabled extensions are not certain
        P-->>A: no warning
    end
```

### Main paths

#### Path S1: Missing extensions are reported

1. A document uses syntax of a MyST extension
   - SwRS-MDOKFSTUDIO-MYST-016: Markdown OKF Studio reads the enabled MyST extensions from the nearest `conf.py`, as text, never running it
   - Option SwRS-MDOKFSTUDIO-MYST-016 (refusal): without a certain list nothing is reported
2. The enabled MyST extensions are known
   - SwRS-MDOKFSTUDIO-MYST-017: one `myst-extension` warning per extension is listed, at the first use of the syntax, with its line
   - Option SwRS-MDOKFSTUDIO-MYST-017 (boundary): the same syntax twice gives one warning
3. The warnings are listed
   - SwRS-MDOKFSTUDIO-MYST-018: a live preview in a trusted workspace publishes them to the Problems view as whole-line warnings
   - Option SwRS-MDOKFSTUDIO-MYST-018 (refusal): an untrusted workspace publishes nothing
4. A conf.py is created, edited or deleted
   - SwRS-MDOKFSTUDIO-MYST-028: the open previews that file governs re-render
   - Option SwRS-MDOKFSTUDIO-MYST-028 (refusal): a conf.py that governs nothing re-renders nothing
5. The warnings are in the Problems view

#### Path S2: The banner

1. The warnings are listed
   - SwRS-MDOKFSTUDIO-MYST-019: a successful render shows a one-line banner with the count, an Open Problems button and a Close button
   - Option SwRS-MDOKFSTUDIO-MYST-019 (refusal): other statuses show the full list instead
2. The banner shows the number of MyST syntax warnings from conf.py

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-016](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-016.md): The governing conf.py is found and read as text
  - [SwRS-MDOKFSTUDIO-MYST-017](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-017.md): MyST syntax of a disabled extension is reported with its line
  - [SwRS-MDOKFSTUDIO-MYST-018](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-018.md): Extension warnings appear in the Problems view
  - [SwRS-MDOKFSTUDIO-MYST-019](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-019.md): A closable banner announces conf.py warnings
  - [SwRS-MDOKFSTUDIO-MYST-028](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-028.md): A conf.py change re-renders the previews it governs
<!-- okf:links:end -->
