---
type: StRS
id: StRS-MDOKFSTUDIO-DELIV-004
uuid: c182a91d-6242-4e14-af3e-3f73352a76b2
title: A tool author learns the Studio's Markdown from its specification
description: When a tool author opens the Collaborative Flavored Markdown
  specification, the Studio project SHALL publish one page that teaches the
  Markdown the Studio reads and writes by examples, each beside what the Studio
  displays, and prove every example by tests.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Read an example beside its rendering and take the page's Markdown
user_need: A tool author needs one page that says exactly how the Studio's
  Markdown is written, comment threads first, so that a tool or an agent can
  read and write the same format.
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-038
- SwRS-MDOKFSTUDIO-DELIV-039
- SwRS-MDOKFSTUDIO-DELIV-040
- SwRS-MDOKFSTUDIO-DELIV-041
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/site/cfmSpec.browser.test.ts
accepted_in_files:
- test/site/cfmSpec.browser.test.ts
---

## A tool author learns the Studio's Markdown from its specification

### Normative behavior

When a tool author opens the Collaborative Flavored Markdown specification, the Studio project SHALL publish one page that teaches the Markdown the Studio reads and writes by examples, each beside what the Studio displays, and prove every example by tests.

### Preserved stakeholder intent

A tool author needs one page that says exactly how the Studio's Markdown is written, comment threads first, so that a tool or an agent can read and write the same format.

### Rationale and constraints

- The page is the specification of Collaborative Flavored Markdown (CFM), published in versions; the latest one is always at the fixed address cfm/.
- Each example is a whole document with the sentence that states its result, and the tests prove that the Studio gives that result.
- The text is licensed CC BY 4.0, so other tools may reuse it; the extension stays MIT.

### Use case diagram

```mermaid
flowchart LR
    A[Tool author] -->|opens| P[CFM specification page]
    P --> E[Example beside its rendering]
    A -->|copies or downloads| M[Markdown twin of the page]
    E -.->|proved by| T[Examples test]
```

### Main paths

#### Path S1: Read an example beside its rendering and take the page's Markdown

1. The tool author opens the specification
   - SwRS-MDOKFSTUDIO-DELIV-039: the page is published at cfm/ with its Markdown twin
2. The tool author reads an example
   - SwRS-MDOKFSTUDIO-DELIV-040: each example is shown beside the Studio's rendering of it
   - Option SwRS-MDOKFSTUDIO-DELIV-038 (nominal): every example gives its stated result in the tests
3. The tool author shares the page
   - SwRS-MDOKFSTUDIO-DELIV-041: the pages carry a social card

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-038](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-038.md): Every example of the CFM specification gives its stated result
  - [SwRS-MDOKFSTUDIO-DELIV-039](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-039.md): The CFM specification is published as pages with Markdown twins
  - [SwRS-MDOKFSTUDIO-DELIV-040](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-040.md): The CFM specification shows each example beside its rendering
  - [SwRS-MDOKFSTUDIO-DELIV-041](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-041.md): The CFM specification pages carry a social card
<!-- okf:links:end -->
