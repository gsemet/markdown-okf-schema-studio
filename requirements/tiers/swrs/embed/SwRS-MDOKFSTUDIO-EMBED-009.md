---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-009
uuid: 2999fa05-7c7e-415d-87da-cc59f485a211
title: "Markdown OKF Studio shows the document an application gives it"
description: "When an application creates a Studio with a container and a document,
  Markdown OKF Studio SHALL show that text, load nothing before the call, report each
  change of the text it makes, and refuse options that are not valid."
project: markdown-okf-schema-studio
scope: embed
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EMBED-001
scenarios:
- id: S1
  title: Importing the entry loads nothing
- id: S2
  title: createStudio shows the document
- id: S3
  title: Every change the Studio makes is reported
- id: S4
  title: Options that are not valid are refused
- id: S5
  title: A Studio created with a list of comment prefixes hides their chips
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/index.ts
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/loading.test.ts
- test/embed/rendering.test.ts
- test/host-web/entry.test.ts
- test/host-web/hiddenComments.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio shows the document an application gives it

### Normative behavior

When an application creates a Studio with a container and a document, Markdown OKF Studio SHALL show
that text, load nothing before the call, report each change of the text it makes, and refuse options
that are not valid.

### Scenario S1 (nominal): Importing the entry loads nothing

- GIVEN a web application that imports the Studio entry
- WHEN the module is imported and createStudio is not called
- THEN no part of the web host, no page asset and no worker is loaded or read

### Scenario S2 (nominal): createStudio shows the document

- GIVEN a container, a path, a text and the application's files
- WHEN createStudio is called
- THEN the page shows the rendered text, in the mode and theme given, and the promise resolves once it shows it

### Scenario S3 (nominal): Every change the Studio makes is reported

- GIVEN a Studio showing a document
- WHEN the reader changes the document (an edit, a checkbox, an undo or a redo)
- THEN onChange is given the whole text once per change, and is not given the text twice in a row

### Scenario S4 (refusal): Options that are not valid are refused

- GIVEN a call of createStudio with a path outside the root, a text that is no string, an unknown mode or theme, a list of hidden comments that is not a list of strings, or no onChange, onOpen or files
- WHEN createStudio is called
- THEN it rejects with a TypeError that names the option, and nothing is read from the application

### Scenario S5 (nominal): A Studio created with a list of comment prefixes hides their chips

- GIVEN two comments that start with `markspec:` and one other comment
- WHEN createStudio is called with the list `markspec:`
- THEN the two comments have no chip (SwRS-MDOKFSTUDIO-REVIEW-024), the other keeps its chip, and the list holds whatever the application does with its array afterwards

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Method: test/host-web/hiddenComments.test.ts (`CR-720 C19` and `CR-720 C20`) and test/embed/rendering.test.ts (scenario 15, in Chromium).
- Criteria: each scenario above has a test that names it.
- API names of the statement: createStudio creates the Studio and onChange reports each change of the text.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
