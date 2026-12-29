---
type: StRS
id: StRS-MDOKFSTUDIO-TRUST-001
uuid: ac15f392-751d-459b-bc19-b98f630f2348
title: A writer edits a document in any workspace, trusted or not
description: When a writer opens a document in an untrusted workspace or from
  outside every workspace folder, Markdown OKF Studio SHALL keep the document
  editable as in a trusted workspace, narrow only what the preview reads, and
  give the reason where a feature that needs trust is off.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Edit in an untrusted workspace
user_need: A writer needs to open a document in Restricted Mode, or a file from
  outside the workspace, and edit it as anywhere else, so that the preview reads
  no more than the folder of the document and a feature that needs trust says
  why it is off.
derived_by:
- SwRS-MDOKFSTUDIO-TRUST-001
- SwRS-MDOKFSTUDIO-TRUST-003
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/trust.test.ts
accepted_in_files:
- test/integration/acceptance/trust-security.restricted.acceptance.ts
---

## A writer edits a document in any workspace, trusted or not

### Normative behavior

When a writer opens a document in an untrusted workspace or from outside every workspace folder,
Markdown OKF Studio SHALL keep the document editable as in a trusted workspace, narrow only what the
preview reads, and give the reason where a feature that needs trust is off.

### Preserved stakeholder intent

A writer needs to open a document in Restricted Mode, or a file from outside the workspace, and edit
it as anywhere else, so that the preview reads no more than the folder of the document and a feature
that needs trust says why it is off.

### Rationale and constraints

- Other VS Code editors edit in an untrusted workspace, so trust never makes a document read-only; only a file that VS Code itself holds read-only stays read-only, with its own reason.
- Restricted Mode and a file outside every workspace folder share one preview with restricted reads: includes and resources come from the folder of the document, no path below a dot-directory is read and no schema is looked up.
- A preview that is open when the user trusts the workspace is covered by SwRS-MDOKFSTUDIO-TRUST-001.
- This record holds the rule that applies to every kind of change. The wording of each refusal that remains is specified with the feature that owns the action (block editing, table editing, frontmatter editing, labels, checkboxes, images, comments).
- A feature that needs trust, such as PlantUML with Java or the citation list, is disabled with its reason; there is no banner.
- The viewing actions (zoom, theme, links, code copy) are specified in the theme and zoom, toolbar and navigation, and code block scopes.
- The edits kept on in an untrusted workspace are edit mode, block, table and frontmatter edits, checkboxes, comments and image paste.

### Use case diagram

```mermaid
flowchart LR
    T[Trusted writer] --> E[Editable document]
    R[Writer in Restricted Mode or on a standalone file] --> E
    E --> S[Edits written to the document]
    R -.->|feature that needs trust| X[Disabled with its reason]
```

### Main paths

#### Path S1: Edit in an untrusted workspace

1. A preview is created for a document in no workspace folder, or in an untrusted workspace
   - SwRS-MDOKFSTUDIO-TRUST-001: every affordance that edits, comments or changes the document is kept, as in a trusted workspace
   - Option SwRS-MDOKFSTUDIO-TRUST-001 (boundary): a feature that needs trust stays disabled and gives its reason
2. The document is editable
   - SwRS-MDOKFSTUDIO-TRUST-003: a write request for the render the host holds is handled as for a trusted workspace
   - Option SwRS-MDOKFSTUDIO-TRUST-003 (refusal): the citation list needs a trusted workspace folder and the refusal names its cause
3. The edit is written to the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TRUST-001](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-001.md): A document stays editable in any workspace; only its reads narrow
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
<!-- okf:links:end -->
