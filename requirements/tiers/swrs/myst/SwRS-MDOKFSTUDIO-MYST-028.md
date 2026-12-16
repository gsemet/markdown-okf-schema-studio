---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-028
uuid: e62504c9-0726-4add-9c6f-2db2e02a886a
title: A conf.py change re-renders the previews it governs
description: When a conf.py is created, edited or deleted, Markdown OKF Studio
  SHALL re-render the open previews that file governs and no others.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-004
relates_to:
- SwRS-MDOKFSTUDIO-MYST-018
scenarios:
- id: S1
  title: A conf.py change updates the previews it governs
- id: S2
  title: A conf.py that governs nothing re-renders nothing
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/hostEvents.ts
tested_in_files:
- test/integration/mystDiagnostics.test.ts
default_owner_email: gaetan@xeberon.net
---

## A conf.py change re-renders the previews it governs

### Normative behavior

When a conf.py is created, edited or deleted, Markdown OKF Studio SHALL re-render the open previews that file governs and no others.

### Scenario S1 (nominal): A conf.py change updates the previews it governs
- GIVEN a conf.py that is created, edited or deleted
- WHEN the watcher fires
- THEN exactly the open previews it governs re-render without reopening, deferred while a block edit is open, and warnings come or go

### Scenario S2 (refusal): A conf.py that governs nothing re-renders nothing
- GIVEN a conf.py governing nothing, or an ignored path such as node_modules
- WHEN the watcher fires
- THEN nothing re-renders

### Verification notes

- Method: test/integration/mystDiagnostics.test.ts (suite run(): the conf.py watcher and the ignored paths)
- Criteria: Exactly the governed open previews re-render; the event order of a conf.py change before or after the open does not matter; a re-render is deferred while a block edit is open.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-004](../../strs/myst/StRS-MDOKFSTUDIO-MYST-004.md): A writer learns of Sphinx configuration gaps before building
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-018](SwRS-MDOKFSTUDIO-MYST-018.md): Extension warnings appear in the Problems view
<!-- okf:links:end -->
