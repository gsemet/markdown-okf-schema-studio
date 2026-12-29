---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-016
uuid: 0276317b-3ce9-44cd-8013-883ca64d5c6f
title: The governing conf.py is found and read as text
description: When a document is checked, Markdown OKF Studio SHALL take its
  enabled MyST extensions from the nearest governing conf.py up to the workspace
  root, read as text and never run, and report nothing when no certain list
  results.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-004
depends_on: []
scenarios:
- id: S1
  title: The nearest conf.py governs
- id: S2
  title: The workspace root bounds the search
- id: S3
  title: A single common-folder conf.py is the fallback
- id: S4
  title: A conf.py listing a MyST parser is read as text
- id: S5
  title: Without a certain MyST list nothing is reported
- id: S6
  title: List literal forms are read completely
- id: S7
  title: Mutations are applied in written order
- id: S8
  title: Computed values make the list uncertain
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/myst/confLocator.ts
- src/core/myst/confParser.ts
tested_in_files:
- test/core/myst/confLocator.holes.test.ts
- test/core/myst/confLocator.race.test.ts
- test/core/myst/confLocator.test.ts
- test/core/myst/confParser.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The governing conf.py is found and read as text

### Normative behavior

When a document is checked, Markdown OKF Studio SHALL take its enabled MyST extensions from the nearest governing conf.py up to the workspace root, read as text and never run, and report nothing when no certain list results.

### Scenario S1 (nominal): The nearest conf.py governs
- GIVEN conf.py in two ancestor folders
- WHEN a document below both is checked
- THEN the nearer one governs

### Scenario S2 (boundary): The workspace root bounds the search
- GIVEN a conf.py above the workspace root, or a document outside the workspace
- WHEN a document is checked
- THEN the root-outside file is not used and the outside document gets no fallback, only its own folder is looked at
- GIVEN a document below a folder ..drafts of the workspace root, whose name starts with two dots
- WHEN it is checked
- THEN it is inside the workspace: the conf.py of the root governs it, or the single common-folder conf.py when the root has none

### Scenario S3 (boundary): A single common-folder conf.py is the fallback
Applies when no conf.py is found above the document. The common folders at the workspace root are docs/, doc/, sphinx/, source/ and docs/source/.

| Input | Outcome |
| --- | --- |
| Only sphinx/conf.py, document at the root | that file governs |
| Two or more candidate conf.py files in the common folders | no conf governs |
| An ancestor conf.py and a common-folder candidate | the ancestor wins |

### Scenario S4 (nominal): A conf.py listing a MyST parser is read as text
- GIVEN a conf.py whose `extensions` contains myst_parser or myst_nb
- WHEN a document is checked
- THEN missing extensions are reported, and the conf.py is never executed

### Scenario S5 (refusal): Without a certain MyST list nothing is reported
| Input | Outcome |
| --- | --- |
| No conf.py | nothing is reported and rendering is unchanged |
| conf.py without myst_parser or myst_nb in `extensions` | nothing is reported and rendering is unchanged |
| An uncertain list | nothing is reported and rendering is unchanged |
| An I/O error reading the file | nothing is reported and rendering is unchanged |

### Scenario S6 (nominal): List literal forms are read completely
- GIVEN `extensions` or `myst_enable_extensions` written as list or tuple literals with single, double and triple quotes, comments, trailing commas, implicit string joins, and backslash or bracket continuations
- WHEN the file is read
- THEN the element list is complete and correct

| Input | Outcome |
| --- | --- |
| CRLF line endings | the same elements result |
| r or u string prefixes | the same elements result |

### Scenario S7 (nominal): Mutations are applied in written order
- GIVEN `extensions = ["a"]`, then `.append("b")` and `+= ["c"]`
- WHEN the file is read
- THEN the list is a, b, c in that order

The forms `=`, `+=`, `.append`, `.extend` and list addition are applied in order; `.extend([...])` followed by a later `=` reassignment gives the later assignment as the result.

### Scenario S8 (refusal): Computed values make the list uncertain
| Input | Outcome |
| --- | --- |
| `extensions = load()` (computed value) | the result is uncertain and no warning is shown |
| An f-string element | the same suppression applies |
| A bytes or other prefixed string element | the same suppression applies |
| A `-=` change | the same suppression applies |

Certainty is all or nothing.

### Verification notes
- Method: test/core/myst/confLocator.test.ts ("the nearest conf.py wins and the enabled set comes from it": nearest, workspace root; "D29: a single conf.py in a common folder of the root is the fallback": common folder; "no conf.py, no myst_parser or an uncertain conf.py give no set": read as text, nothing reported, uncertain)
- Method: test/core/myst/confLocator.test.ts ("a document below a folder whose name starts with two dots gets the conf.py of the workspace root, or the fallback": the folder ..drafts, with the outside document getting neither)
- Method: test/core/myst/confParser.test.ts ("comments, tuples, single quotes, trailing commas and string joins are understood": list literal forms; "+=, append, extend and later assignments are applied in order": mutations; "anything that is not a plain string list is uncertain": uncertain; "triple quotes, u and r prefixes, continuations and CRLF line ends give the same elements": string forms)
- Criteria: Standalone and untrusted previews use the same lookup. The file is never executed.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-004](../../strs/myst/StRS-MDOKFSTUDIO-MYST-004.md): A writer learns of Sphinx configuration gaps before building
<!-- okf:links:end -->
