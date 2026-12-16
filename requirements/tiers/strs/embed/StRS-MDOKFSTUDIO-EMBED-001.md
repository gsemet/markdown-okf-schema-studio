---
type: StRS
id: StRS-MDOKFSTUDIO-EMBED-001
uuid: 1a3bdf10-2d95-456c-8e5e-ac52a6f85082
title: Embed the Studio in a web application
description: When a web application creates a Studio in a container with a
  Markdown text and its own files, the Studio SHALL show and edit that text in a
  sandboxed frame, report every change it makes to the application, and take no
  text, mode or theme from anywhere but the application.
project: markdown-okf-schema-studio
scope: embed
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Open, edit, report the change and undo
- id: S2
  title: The application sets a text during an edit
- id: S3
  title: Change the mode at run time
- id: S4
  title: Dispose, then create a new Studio
user_need: 'As the developer of a web application (React and Vite, also shipped as
  an Electron app), I show and edit one Markdown file with the Studio as I would with
  any text editor: text in, changes out. The files live on a remote server and are
  read asynchronously, I choose whether the reader may only read, read and tick or
  comment, or edit, and I save the text myself.'
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-027
- SwRS-MDOKFSTUDIO-DELIV-028
- SwRS-MDOKFSTUDIO-EMBED-001
- SwRS-MDOKFSTUDIO-EMBED-002
- SwRS-MDOKFSTUDIO-EMBED-003
- SwRS-MDOKFSTUDIO-EMBED-004
- SwRS-MDOKFSTUDIO-EMBED-005
- SwRS-MDOKFSTUDIO-EMBED-006
- SwRS-MDOKFSTUDIO-EMBED-007
- SwRS-MDOKFSTUDIO-EMBED-008
- SwRS-MDOKFSTUDIO-EMBED-009
- SwRS-MDOKFSTUDIO-EMBED-010
- SwRS-MDOKFSTUDIO-EMBED-011
- SwRS-MDOKFSTUDIO-EMBED-012
- SwRS-MDOKFSTUDIO-EMBED-013
- SwRS-MDOKFSTUDIO-EMBED-014
- SwRS-MDOKFSTUDIO-EMBED-015
- SwRS-MDOKFSTUDIO-EMBED-016
- SwRS-MDOKFSTUDIO-EMBED-017
- SwRS-MDOKFSTUDIO-EMBED-018
- SwRS-MDOKFSTUDIO-EMBED-019
- SwRS-MDOKFSTUDIO-EMBED-020
- SwRS-MDOKFSTUDIO-EMBED-021
- SwRS-MDOKFSTUDIO-EMBED-022
- SwRS-MDOKFSTUDIO-EMBED-023
- SwRS-MDOKFSTUDIO-EMBED-024
---

## Embed the Studio in a web application

### Normative behavior

When a web application creates a Studio in a container with a Markdown text and its own files, the Studio SHALL show and edit that text in a sandboxed frame, report every change it makes to the application, and take no text, mode or theme from anywhere but the application.

### Preserved stakeholder intent

As the developer of a web application (React and Vite, also shipped as an Electron app), I show and edit one Markdown file with the Studio as I would with any text editor: text in, changes out. The files live on a remote server and are read asynchronously, I choose whether the reader may only read, read and tick or comment, or edit, and I save the text myself.

### Rationale and constraints

- The application gives the Studio the text, the path, the mode, the theme and the way to read its files (`read`, `list`, `url`, optionally `find`); it implements no host port and speaks no page protocol. The Studio gives back the whole text after every change it makes (`onChange`), and the application saves it.
- Three modes, changeable at run time: read-only (nothing changes), limited (the writes of reading mode: task list boxes, radio buttons, comments stored in the Markdown) and read-write (editing too). The session enforces the mode; the page is not trusted for it.
- A text the application sets while the reader types in a block never overwrites the typing: it is held, and the reader chooses to reload it. Disposing writes the text being typed first, and refuses, keeping the Studio, when that text cannot be written in time.
- The Studio asks the application only for files under the project root, never writes a file, and never reads the comment file of a document: comments are those stored in the Markdown.
- The page runs in a frame sandboxed with `allow-scripts` only, filled through `srcdoc`, with a content policy that lists the origins of the image addresses the application gave and never `'self'`. The Studio never navigates the frame or the window itself: a followed link is handed to the application.
- Several Studios in one window share one render worker; disposing one never stops what another uses.
- Out of scope for this version: Git, side-by-side source and preview, HTML export, pasting an image, PlantUML with Java, and any browser engine other than Chromium (Electron, Chrome, Edge) being proved.
- Acceptance is not in real VS Code but in Chromium over `http://127.0.0.1` (`test/host-web/`, and the packed package in the sample application, `test/embed/`), an exception of the bench convention (see `requirements/guidelines/project.guidelines.md`, "Benches").

### Use case diagram

```mermaid
sequenceDiagram
    participant Reader
    participant Studio
    participant Application
    Application->>Studio: create with the text, the mode and the files
    Studio->>Application: read the files it shows
    Reader->>Studio: edit a block, tick a box or comment
    Studio->>Application: the whole text, after each change
    Application->>Studio: a new text, a mode or a theme
    Application->>Studio: dispose
    Studio->>Application: the last text
```

### Main paths

#### Path S1: Open, edit, report the change and undo

1. The application has a container, a text and its files
   - SwRS-MDOKFSTUDIO-EMBED-009: the application creates the Studio, which shows the text and reports each change the reader makes through onChange
   - Option SwRS-MDOKFSTUDIO-EMBED-009 (refusal): options that are not valid are refused and nothing is read from the application
   - Option SwRS-MDOKFSTUDIO-EMBED-023 (nominal): the Studio asks the application only for files under the project root
2. The Studio shows the document and the reader has edited a block
   - SwRS-MDOKFSTUDIO-EMBED-007: Ctrl/Cmd+Z outside a text box undoes the last autosave, Ctrl+Y or Cmd+Shift+Z redoes it, and the text is reported again
   - Option SwRS-MDOKFSTUDIO-EMBED-015 (nominal): the save key writes the open block, reports the text and is handed back; any other key the Studio does not handle is handed back
3. The application has the undone or redone text

#### Path S2: The application sets a text during an edit

1. The Studio shows a document and a block is being edited
   - SwRS-MDOKFSTUDIO-EMBED-010: the application sets a text that reaches the open block; the Studio keeps the typing, holds the text and shows a notice with Reload
   - Option SwRS-MDOKFSTUDIO-EMBED-010 (nominal): a text that does not reach the block replaces the document silently, and the same text does nothing
2. The reader is told the text changed outside
   - SwRS-MDOKFSTUDIO-EMBED-010: the reader chooses Reload; the held text replaces the document, the editor closes and the undo history is cleared
3. The Studio shows the application's text

#### Path S3: Change the mode at run time

1. The Studio is read-write and a block is being edited
   - SwRS-MDOKFSTUDIO-EMBED-011: the application sets the mode to limited; the Studio first writes the typed text, reports it, then leaves edit mode
   - Option SwRS-MDOKFSTUDIO-EMBED-005 (failure): the text cannot be written within the bound, the mode stays read-write and the typing is kept
2. The Studio is limited: no Edit button, and the writes of reading mode still work
   - SwRS-MDOKFSTUDIO-EMBED-021: the application sets the mode to read-only; the session refuses every write, the reading writes included
   - Option SwRS-MDOKFSTUDIO-EMBED-005 (refusal): a limited or read-only page offers no edit mode, by button, shortcut or stored choice
3. The Studio is read-only: no Edit button, and nothing changes the text

#### Path S4: Dispose, then create a new Studio

1. A Studio shows a document with a text typed and not yet written
   - SwRS-MDOKFSTUDIO-EMBED-012: the application disposes the Studio; the typed text is written and reported in the last onChange, then the frame, the listeners and the session go
   - Option SwRS-MDOKFSTUDIO-EMBED-012 (failure): the page does not answer within the bound; dispose rejects and the Studio stays usable
   - Option SwRS-MDOKFSTUDIO-EMBED-016 (boundary): disposing one Studio never stops the render worker another one uses
2. The container holds no Studio
   - SwRS-MDOKFSTUDIO-EMBED-009: the application creates a new Studio in the same container
3. A new Studio shows the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-027](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-027.md): The package name and version follow the extension
  - [SwRS-MDOKFSTUDIO-DELIV-028](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-028.md): A changed API snapshot needs an Embedding API section in the notes of an untagged version
  - [SwRS-MDOKFSTUDIO-EMBED-001](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-001.md): An image address comes from the application and is asked again once after a failure
  - [SwRS-MDOKFSTUDIO-EMBED-002](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-002.md): Without a find function, an include pattern searches only the folder of the document
  - [SwRS-MDOKFSTUDIO-EMBED-003](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-003.md): Copy and paste go through the application's clipboard, and a refusal is shown
  - [SwRS-MDOKFSTUDIO-EMBED-004](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-004.md): The host names the controls the page hides
  - [SwRS-MDOKFSTUDIO-EMBED-005](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-005.md): A mode other than read-write takes edit mode away from the page
  - [SwRS-MDOKFSTUDIO-EMBED-006](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-006.md): The session flushes the typed text of its own page and reports whether it finished
  - [SwRS-MDOKFSTUDIO-EMBED-007](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-007.md): Document undo and redo in the web host, one step per autosave
  - [SwRS-MDOKFSTUDIO-EMBED-008](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-008.md): The web host never reads review threads and names the comment author
  - [SwRS-MDOKFSTUDIO-EMBED-009](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-009.md): createStudio shows the given text, loads nothing before the call and reports each change
  - [SwRS-MDOKFSTUDIO-EMBED-010](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-010.md): setText replaces the text, or asks first when an open edit would be lost
  - [SwRS-MDOKFSTUDIO-EMBED-011](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-011.md): refresh, theme and mode changes of a running Studio reach the page
  - [SwRS-MDOKFSTUDIO-EMBED-012](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-012.md): dispose reports the last text and ends, or fails and keeps the Studio
  - [SwRS-MDOKFSTUDIO-EMBED-013](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-013.md): A file or URL the page opens is handed to the application
  - [SwRS-MDOKFSTUDIO-EMBED-014](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-014.md): Preferences are kept in the browser storage, or in memory when it refuses
  - [SwRS-MDOKFSTUDIO-EMBED-015](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-015.md): A key the Studio does not handle is handed back, and the save key writes first
  - [SwRS-MDOKFSTUDIO-EMBED-016](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-016.md): One render worker is shared by every Studio of the window
  - [SwRS-MDOKFSTUDIO-EMBED-017](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-017.md): The package loads only a thin entry before the first createStudio
  - [SwRS-MDOKFSTUDIO-EMBED-018](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-018.md): Each engine is a chunk of its own, loaded on need and shared by instances
  - [SwRS-MDOKFSTUDIO-EMBED-019](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-019.md): The package loads no file by URL
  - [SwRS-MDOKFSTUDIO-EMBED-020](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-020.md): The package works under the desktop application's content policy with no CORS
  - [SwRS-MDOKFSTUDIO-EMBED-021](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-021.md): The session refuses, per mode, the page messages that would change the document
  - [SwRS-MDOKFSTUDIO-EMBED-022](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-022.md): Notices, confirmations, pickers, keys and image failures travel as checked messages
  - [SwRS-MDOKFSTUDIO-EMBED-023](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-023.md): The web host asks the application only for files under its root, and never writes
  - [SwRS-MDOKFSTUDIO-EMBED-024](../../swrs/embed/SwRS-MDOKFSTUDIO-EMBED-024.md): The embedded page is a sandboxed frame whose policy lists the image origins and no self
<!-- okf:links:end -->
