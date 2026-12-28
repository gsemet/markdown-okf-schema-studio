---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-107
uuid: 2dfdd6e5-3c5e-4c22-9ea1-edecd54e8e5b
title: "The host lists the label targets of the document"
description: "When the page asks the host for the labels of the document, the host
  SHALL answer the label lines of the current text that are outside code fences, in
  source order, each with the heading or text line after it, within a fixed number
  of entries, and flag the list when it is cut."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-014
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-TRUST-016
scenarios:
- id: S1
  title: Labels
- id: S2
  title: Fences and bad names
- id: S3
  title: Detail of a label
- id: S4
  title: Size of the list
- id: S5
  title: Shape of the request and of the answer
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/mystTargets.ts
tested_in_files:
- test/core/mapping/mystTargets.test.ts
- test/core/protocol/pageToHost.test.ts
- test/integration/mystPickers.test.ts
- test/session/paletteReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host lists the label targets of the document

### Normative behavior

When the page asks the host for the labels of the document, the host SHALL answer the label lines of the current text that are outside code fences, in source order, each with the heading or text line after it, within a fixed number of entries, and flag the list when it is cut.

### Scenario S1 (nominal): Labels

- GIVEN a document with (intro)=, (plain-one)= and (a.b:c_d-1)=
- WHEN the host answers previewListTargets
- THEN the three names are listed in source order

### Scenario S2 (refusal): Fences and bad names

- GIVEN labels inside a backtick or tilde fence and (bad name)=
- WHEN the host answers
- THEN they are not listed

### Scenario S3 (boundary): Detail of a label

| Input | Outcome |
| --- | --- |
| (intro)= followed by # Introduction | the detail is Introduction |
| a label followed by a paragraph line of 120 characters | the detail is 79 characters followed by an ellipsis |
| a label followed by other label lines and then a heading or a text line | the detail is that heading or line |
| a label followed by blanks inside the line | the blanks are collapsed in the detail |
| a label followed by nothing | no detail |
| a label line with blanks around it and nothing else | listed |
| a name of more than 100 characters (the label length limit of the rename feature) | not listed |

### Scenario S4 (boundary): Size of the list

| Input | Outcome |
| --- | --- |
| 505 label lines | 500 entries and truncated true |
| one label line | one entry and truncated false |

### Scenario S5 (nominal): Shape of the request and of the answer

- GIVEN a previewListTargets message with a non-empty editId of at most 100 characters
- WHEN the host answers for the current document
- THEN previewListTargetsResult repeats the editId and holds ok true, the items (value and label are the name, the detail is the heading or text) and the truncated flag; a message without a valid editId is ignored by the envelope check (see SwRS-MDOKFSTUDIO-TRUST-011), a stale or out-of-date request is answered or dropped by the gate (see SwRS-MDOKFSTUDIO-TRUST-013) and the answer is matched by its editId (see SwRS-MDOKFSTUDIO-TRUST-016)

### Verification notes

- Method: test/core/mapping/mystTargets.test.ts (documentTargets lists (label)= names with the heading or text that follows; ignores labels in code fences and malformed names; caps the list and says so; checks the labels, fences and bad names, detail and size scenarios)
- Method: test/integration/mystPickers.test.ts (the labels first and second are listed with their detail; checks the labels scenario and the shape of the answer)
- Criteria: A label line may have blanks around it and nothing else; the popover shows More entries exist. Type to narrow the list. when the flag is set.
- Details: the request is previewListTargets and the answer previewListTargetsResult; a label line is (name)= where name starts with a letter or digit and holds only letters, digits, underscore, dot, colon and hyphen, at most 100 characters; the detail is clipped to 80 characters; the list holds at most 500 entries and the truncated flag is set when it is cut.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-013: the out-of-date answer The preview is out of date. Try again once it has refreshed. of a label request.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-014](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-014.md): A writer picks labels, documents, citations and code languages
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
<!-- okf:links:end -->
