---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-014
uuid: 8c928aff-674c-40e5-8dae-bc3955eb162e
title: A toctree lists its documents as labelled preview links
description: When a document holds a toctree, Markdown OKF Studio SHALL list its
  documents as links that open in the preview, labelled by the given title, the
  first heading or the file name, and show a missing document as warned text
  without a link.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-006
scenarios:
- id: S1
  title: Entries render as labelled preview links
- id: S2
  title: Entry kinds
- id: S3
  title: Caption, hidden, reversed and size options
- id: S4
  title: Glob entries list the matching documents sorted
- id: S5
  title: Glob scan limits
- id: S6
  title: Missing documents show as warned text
- id: S7
  title: Long and repeated text in a toctree
- id: S8
  title: A glob class that starts with a closing bracket
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/documentGlob.ts
- src/core/render/mystGridToctree.ts
- src/core/render/toctreeText.ts
tested_in_files:
- test/core/render/contentCaches.test.ts
- test/core/render/documentGlob.test.ts
- test/core/render/gridToctree.test.ts
- test/core/render/linearScans.test.ts
- test/core/render/renderReq.myst.requirements.test.ts
- test/core/render/scanEquivalence.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A toctree lists its documents as labelled preview links

### Normative behavior

When a document holds a toctree, Markdown OKF Studio SHALL list its documents as links that open in the preview, labelled by the given title, the first heading or the file name, and show a missing document as warned text without a link.

### Scenario S1 (nominal): Entries render as labelled preview links
- GIVEN entries a Title followed by the target in angle brackets and a bare target
- WHEN the preview renders
- THEN the first uses Title and the second the target's first level-1 heading, skipping frontmatter and code fences, else the file name

### Scenario S2 (boundary): Entry kinds
| Input | Outcome |
| --- | --- |
| A web address entry | An external link |
| A target with `.myst`, `.markdown` or the exact name | The target is found by those extensions |

### Scenario S3 (boundary): Caption, hidden, reversed and size options
| Input | Outcome |
| --- | --- |
| `:caption: Guide` | A level-2 heading Guide appears above the list |
| `:hidden:` | Nothing is shown |
| `:reversed:` with three entries | They appear in reverse order |
| Three entries without `:reversed:` | They keep the written order |
| 501 entries | 500 are shown |
| 500 entries | All are shown |

The options are independent.

### Scenario S4 (nominal): Glob entries list the matching documents sorted
| Input | Outcome |
| --- | --- |
| `:glob:` with `chapters/*` matching three files | Three links appear in sorted order |
| A folder with `b.md` and `a.md` and the glob `*` | a.md is listed before b.md |
| A non-Markdown file | It is not listed |
| A wildcard matching nothing | It shows as a missing entry |

A glob entry uses `*`, `**`, `?` or `[abc]` and lists the matching `.md`, `.markdown` and `.myst` documents below the folder.

### Scenario S5 (boundary): Glob scan limits
| Input | Outcome |
| --- | --- |
| A folder holding 250 matches | 200 are listed |
| A match inside `node_modules`, `.git`, `_build` or `out` | It is not listed |
| Folders beyond 400 or levels beyond 8 | They are not read |

### Scenario S6 (refusal): Missing documents show as warned text
| Input | Outcome |
| --- | --- |
| An entry naming a missing file | Its text shows without a link, in a warning style, with the tooltip Document not found: name |
| No document reader available | Every entry shows as missing |

No warning is added to the status region or the Problems view either way, and no diagnostic is raised.

### Scenario S7 (boundary): Long and repeated text in a toctree

- GIVEN a long run of spaces in a toctree entry or in the first heading of a target, `[` repeated many times in that heading, or a glob entry with many wildcards
- WHEN the preview renders the document
- THEN the toctree is listed in time proportional to the text, a glob entry matching the same documents as a short one would

### Scenario S8 (refusal): A glob class that starts with a closing bracket

- GIVEN a glob entry holding a class that starts with `]`, such as `[]a]*`
- WHEN the preview renders the document
- THEN it lists no document, no error is raised and the page renders

### Verification notes
- Method: test/core/render/gridToctree.test.ts ("a toctree lists links labelled by the target H1, the file name or an explicit title": labelled links, caption and hidden; "a toctree links a web address outside and finds a target by its extension or its exact name": entry kinds; "a glob entry lists the matching documents sorted": glob entries; "listGlobDocuments returns the sorted matching Markdown documents below the folder": glob scan limits; "a missing target is shown with the warning style and no link": missing documents)
- Method: test/core/render/renderReq.myst.requirements.test.ts ("a toctree with :reversed: flips the entry order and keeps the written order otherwise": reversed; "a toctree shows at most 500 entries and all of them when there are 500": 500 entries)
- Method: test/core/render/linearScans.test.ts (scenario S7)
- Method: test/core/render/documentGlob.test.ts (scenario S8)
- Internal (cache): a document listed by several toctrees is read once per render, and the title taken from its first heading is kept in a bounded memory (500 documents, about 2 million characters) keyed by the text of the document, so an edited document gets its new title: test/core/render/contentCaches.test.ts (a target listed in two toctrees is read once; the first heading is found, absent and repeated).
- Criteria: Reads follow the resource policy and the standalone preview reads its own folder; matches are Markdown documents, sorted; scan limits and skipped folders hold; no diagnostic either way.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-006](../../strs/myst/StRS-MDOKFSTUDIO-MYST-006.md): A writer sees a toctree list its documents and mark missing ones
<!-- okf:links:end -->
