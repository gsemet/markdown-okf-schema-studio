---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-058
uuid: 19f4b0f9-5a01-4917-ab7e-cd42c69571f5
title: A wikilink is found by file name, or refused when ambiguous or empty
description: When a wikilink is followed, Markdown OKF Studio SHALL open the
  note of that file name when exactly one valid file matches in the workspace,
  and block the link when several match or none does.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-016
depends_on: []
scenarios:
- id: S1
  title: One match
- id: S2
  title: Sibling fallback
- id: S3
  title: Name with or without an extension, with or without a folder
- id: S4
  title: Several files match
- id: S5
  title: No file matches
- id: S6
  title: A match outside the workspace does not count
- id: S7
  title: One search per name at a time, kept for the link check
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/links.ts
- src/session/hostEvents.ts
- src/session/previewNavigator.ts
tested_in_files:
- test/session/previewNavigator.test.ts
- test/session/toolbarReq.requirements.test.ts
- test/session/wikiSearchKept.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## A wikilink is found by file name, or refused when ambiguous or empty

### Normative behavior

When a wikilink is followed, Markdown OKF Studio SHALL open the note of that file name when exactly
one valid file matches in the workspace, and block the link when several match or none does.

### Scenario S1 (nominal): One match

- GIVEN a note named Note.md in one folder of a two-folder workspace
- WHEN the link [[Note]] is followed
- THEN that file opens, because the search by name runs before any sibling is accepted

### Scenario S2 (nominal): Sibling fallback

- GIVEN no file found by name and a Note.md next to the document
- WHEN the link [[Note]] is followed
- THEN the sibling opens

### Scenario S3 (boundary): Name with or without an extension, with or without a folder

| Input | Outcome |
| --- | --- |
| [[Note]] | the name searched is Note.md |
| [[data.txt]] | searched with the name unchanged, because the name already has an extension |
| [[notes v1.2]] | searched with the name unchanged, because the name already has an extension |
| [[sub/Note]] with a file sub/Note.md next to the document | opens it without a name search, because a name with a folder resolves relative only |
| [[sub/Note]] and no file sub/Note.md next to the document | blocked with The wikilink target is unavailable. |

### Scenario S4 (refusal): Several files match

- GIVEN Note.md in two folders
- WHEN [[Note]] is followed
- THEN it is blocked with The wikilink is ambiguous; use a relative path to choose a note.

### Scenario S5 (refusal): No file matches

- GIVEN [[Missing]]
- WHEN it is followed
- THEN it is blocked with The wikilink target is unavailable.

### Scenario S6 (boundary): A match outside the workspace does not count

- GIVEN one match inside the workspace and one outside through a symlink
- WHEN [[Note]] is followed
- THEN only the valid match counts and it opens

### Scenario S7 (boundary): One search per name at a time, kept for the link check

| Input | Outcome |
| --- | --- |
| two discovery requests for [[Note]] resolved together | one file search runs and both share its result |
| a click on [[Note]] after a search ended | a new search runs, and its result replaces the kept one |
| a link check (the tooltip and the warning icon, SwRS-MDOKFSTUDIO-PREVIEW-054) after a finished search of the same name below the same folders, an empty result included, in this preview or another | no search runs; the kept files pass the same checks as found ones |
| a link check after a Markdown file was created or deleted below a watched workspace folder, a file or folder was renamed in VS Code, or a workspace folder was added or removed | a new search runs |
| a link check when a kept file no longer exists | a new search runs |
| a link check of a name that does not end with .md, of a standalone document, or below a folder that is not watched | a new search runs each time |
| a search that fails, or that one of these events overtakes | it is not kept |
| a search that ends after one that started later (a link check that ends after a click in another preview) | it answers its request; the result of the later search stays kept |
| a file is saved | the kept results stay |
| more than 500 searches kept | the oldest is dropped |

### Verification notes

- Method: test/session/previewNavigator.test.ts (one match, sibling fallback and search first: discovers bare wikilinks before accepting an active-root sibling and searches every workspace root and blocks cross-root wikilink ambiguity; ambiguous, match outside the workspace, unavailable and the folder part found without a new search: discovers wikilinks on demand and refuses ambiguous or escaping targets; the dotted-name rows and the blocked folder-part row are untested)
- Method: test/session/toolbarReq.requirements.test.ts (one search per name at a time: one search per wikilink name runs at a time)
- Method: test/session/wikiSearchKept.requirements.test.ts (the kept result: when it is used and dropped, a click, the names that are always searched, failed and overtaken searches, a check that ends after a later click, the limit)
- Criteria: One candidate after validation opens; more than one candidate is blocked; no candidate falls back to the file next to the document; the running searches are shared by name; MAX_KEPT_SEARCHES (src/session/features/links.ts) finished searches are kept.
- Every workspace root is searched, with .md added when the name has no extension; when none is found, the file of that name next to the document is used.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-057: the opened file must be a regular file inside the workspace
- SwRS-MDOKFSTUDIO-PREVIEW-053: the reason of a blocked link is shown as a warning

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-016](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-016.md): A reader follows links to the right target or learns why not
<!-- okf:links:end -->
