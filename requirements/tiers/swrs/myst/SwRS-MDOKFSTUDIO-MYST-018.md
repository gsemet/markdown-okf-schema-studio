---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-018
uuid: 6377a8d6-80cb-450b-aaaa-3d8bcdb1c131
title: Extension warnings appear in the Problems view
description: When a live preview shows a document with extension warnings in a
  trusted workspace, Markdown OKF Studio SHALL publish them to the Problems view
  as whole-line warnings, replaced or removed when the document re-renders,
  changes or closes.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-004
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-MYST-028
scenarios:
- id: S1
  title: A warning becomes a Problems entry
- id: S2
  title: The line is clamped to the document
- id: S3
  title: An untrusted workspace publishes nothing
- id: S4
  title: Entries are replaced and removed
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/diagnostics.ts
- src/session/features/threadChanges.ts
tested_in_files:
- test/integration/mystDiagnostics.test.ts
- test/session/mystDiagnostics.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Extension warnings appear in the Problems view

### Normative behavior

When a live preview shows a document with extension warnings in a trusted workspace, Markdown OKF Studio SHALL publish them to the Problems view as whole-line warnings, replaced or removed when the document re-renders, changes or closes.

### Scenario S1 (nominal): A warning becomes a Problems entry
- GIVEN a trusted workspace and a warning on line 3
- WHEN the preview renders
- THEN a Problems entry and an underline appear on line 3

### Scenario S2 (boundary): The line is clamped to the document
- GIVEN a warning line beyond the document length
- WHEN it is published
- THEN the line is clamped

### Scenario S3 (refusal): An untrusted workspace publishes nothing
- GIVEN a workspace that is not trusted
- WHEN the preview renders a document with extension warnings
- THEN no Problems entry is published

### Scenario S4 (nominal): Entries are replaced and removed
- GIVEN a new render with fewer warnings
- WHEN it completes
- THEN old entries are replaced

| Input | Outcome |
| --- | --- |
| The preview closes | no entries remain |
| The document changes | its entries are replaced or removed |

### Verification notes

- Method: test/integration/mystDiagnostics.test.ts (suite run() and runUntrusted(): entries, underline, untrusted, replacement and removal)
- Method: test/session/mystDiagnostics.requirements.test.ts ("a warning beyond the last line of the document is put on its last line": clamp; "a new render replaces the entries, and they go when no preview shows the document")
- Internal: each entry carries the code myst-extension and the source Markdown OKF-Schema Studio.
- Criteria: Entries are tied to a live preview.

### Related requirements
- SwRS-MDOKFSTUDIO-REVIEW-076: a comment action under a conf.py with extensions updates the shown page in place; the entries of the Problems view move with the text, to the line a render of the new text gives, once the page confirmed the update (a diagnostic on a line the action writes renders).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-004](../../strs/myst/StRS-MDOKFSTUDIO-MYST-004.md): A writer learns of Sphinx configuration gaps before building
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-028](SwRS-MDOKFSTUDIO-MYST-028.md): A conf.py change re-renders the previews it governs
<!-- okf:links:end -->
