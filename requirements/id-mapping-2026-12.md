# Requirement id mapping, December 2026

The one-time clean start of the requirements: the retired requirement files were deleted, the in-force ones were
moved to 13 product scopes and renumbered from 001 per tier and scope (the old tokens GFM, MYST, DIAG, TABLE, REVIEW and
TRUST are reused, so an old id such as `SwRS-MDOKFSTUDIO-GFM-001` may now name another requirement).
Read an old id of the log, the changelog, the release notes, an issue or a pull request through the table below.
The machine-readable twin is [id-mapping-2026-12.csv](id-mapping-2026-12.csv). Ids are shortened here: read
`StRS-GFM-002` as `StRS-MDOKFSTUDIO-GFM-002`.

## Requirements

| Old id | Title | Old scope | New id | New scope | Reason |
| --- | --- | --- | --- | --- | --- |
| StRS-CORE-001 | A reader reads a faithful rendering of any document | rendering-core | StRS-PREVIEW-001 | preview | default |
| StRS-CORE-002 | A writer composes a document from included files | rendering-core | StRS-PREVIEW-002 | preview | default |
| StRS-CORE-003 | A reader sees what cannot be rendered and keeps a usable preview | rendering-core | StRS-PREVIEW-003 | preview | default |
| StRS-CORE-006 | An agent writes Markdown for Studio with the shipped writing skill | rendering-core | StRS-DELIV-001 | delivery | named move: a project requirement (the writing skill, the agent plugin) is in delivery |
| StRS-CORE-007 | A maintainer ships a version only after green checks and reviewed release notes | rendering-core | StRS-DELIV-002 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| StRS-CORE-008 | A reviewer reads the published site and its requirements | rendering-core | StRS-DELIV-003 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-001 | The preview renders the unsaved buffer in process and keeps the newest edit | rendering-core | SwRS-PREVIEW-001 | preview | default |
| SwRS-CORE-003 | Every rendered block maps to its absolute source lines | rendering-core | SwRS-PREVIEW-002 | preview | default |
| SwRS-CORE-008 | Images fit the column, sit on the line and survive a missing file | rendering-core | SwRS-PREVIEW-003 | preview | default |
| SwRS-CORE-010 | Wikilinks render as links where they are text | rendering-core | SwRS-PREVIEW-004 | preview | default |
| SwRS-CORE-012 | An include is expanded in place and mapped to its directive | rendering-core | SwRS-PREVIEW-005 | preview | default |
| SwRS-CORE-013 | Includes are bounded by depth, budget, size and allowed roots | rendering-core | SwRS-PREVIEW-006 | preview | default |
| SwRS-CORE-022 | Build-dependent constructs show an inert placeholder with a warning | rendering-core | SwRS-PREVIEW-007 | preview | default |
| SwRS-CORE-025 | A failed render keeps the previous page and lists its diagnostics | rendering-core | SwRS-PREVIEW-008 | preview | default |
| SwRS-CORE-028 | Body text, headings, lists and block quotes are typeset readably | rendering-core | SwRS-GFM-001 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: body text, headings, lists and block quotes |
| SwRS-CORE-034 | Long words, URLs, identifiers and CJK text wrap in the column | rendering-core | SwRS-GFM-002 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: long words, URLs, identifiers and CJK text in the column |
| SwRS-CORE-041 | Right-to-left text aligns to the right and blocks get an automatic direction | rendering-core | SwRS-GFM-003 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: right-to-left text and the automatic direction of blocks |
| SwRS-CORE-043 | Find works in the preview | rendering-core | SwRS-PREVIEW-009 | preview | default |
| SwRS-CORE-050 | Soft appearance and colour transitions honour reduced motion | rendering-core | SwRS-PREVIEW-010 | preview | default |
| SwRS-CORE-069 | The site Requirements home shows the requirements chain and the report figures | rendering-core | SwRS-DELIV-001 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-070 | Parsing a document with many directives stays fast and keeps the blank lines around each directive | rendering-core | SwRS-PREVIEW-011 | preview | default |
| SwRS-CORE-071 | README-style HTML renders like GitHub and shows its tag in edit mode | rendering-core | SwRS-PREVIEW-012 | preview | default |
| SwRS-CORE-072 | A [TOC] marker or a contents directive renders the table of contents | rendering-core | SwRS-PREVIEW-013 | preview | default |
| SwRS-CORE-073 | The writing skill's examples render without error | rendering-core | SwRS-DELIV-002 | delivery | named move: a project requirement (the writing skill, the agent plugin) is in delivery |
| SwRS-CORE-074 | The agent skills are packaged as an installable agent plugin | rendering-core | SwRS-DELIV-003 | delivery | named move: a project requirement (the writing skill, the agent plugin) is in delivery |
| SwRS-CORE-075 | Plugin manifest versions equal the package version | rendering-core | SwRS-DELIV-004 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-CORE-076 | CI tags a version change only after a green heavy run of the commit | rendering-core | SwRS-DELIV-005 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-CORE-077 | A table tints its heading, its even rows and the hovered row | rendering-core | SwRS-GFM-004 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: the tints of a rendered table (kept in gfm with the pipe table it styles; a display style, read in the PR) |
| SwRS-CORE-078 | A version ships only with its reviewed release notes | rendering-core | SwRS-DELIV-006 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-CORE-079 | Inline code shows a front matter value of the document | rendering-core | SwRS-PREVIEW-014 | preview | default |
| SwRS-CORE-080 | The site requirements viewer has an area page and a use case list | rendering-core | SwRS-DELIV-007 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-081 | The site requirements viewer draws the map of a use case from its Main paths | rendering-core | SwRS-DELIV-008 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-082 | The site requirements viewer has a page for each behaviour | rendering-core | SwRS-DELIV-009 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-083 | The site requirements viewer keeps retired requirements behind History | rendering-core | SwRS-DELIV-010 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-084 | The site requirements viewer has a search index | rendering-core | SwRS-DELIV-011 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-085 | The site requirements viewer has a social card for each page | rendering-core | SwRS-DELIV-012 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-086 | The published site has one cream look on every page and picture | rendering-core | SwRS-DELIV-013 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-087 | The site requirements viewer shows the use case diagram of a StRS | rendering-core | SwRS-DELIV-014 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-088 | CommonMark constructs render the same in every palette mode and in a long document | rendering-core | SwRS-GFM-005 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: CommonMark constructs in every palette mode and in a long document |
| SwRS-CORE-089 | Inline code is a readable tinted pill in text, links, tables and forced themes | rendering-core | SwRS-GFM-006 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: inline code |
| SwRS-CORE-090 | The requirements lint parses every use case diagram | rendering-core | SwRS-DELIV-015 | delivery | named move: the requirements lint is a project check that derives from StRS-TRUST-014 like CORE-087; the list of the specification omitted it, its rule (a process requirement is in delivery) names it |
| SwRS-CORE-091 | The site requirements viewer plays a path of a use case map | rendering-core | SwRS-DELIV-016 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-092 | The site requirements viewer finds a requirement by its ID | rendering-core | SwRS-DELIV-017 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-093 | The site requirements viewer names every requirement by its full ID | rendering-core | SwRS-DELIV-018 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-094 | The release adds the commit of each changelog line | rendering-core | SwRS-DELIV-019 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-CORE-095 | The published site plays a feature clip as a looping video | rendering-core | SwRS-DELIV-020 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-096 | Each screenshot of the site gallery has its own stable link | rendering-core | SwRS-DELIV-021 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-097 | The marker check refuses a marker that names no declared scenario or sits on the wrong bench | rendering-core | SwRS-DELIV-022 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-CORE-098 | The published site has a video gallery | rendering-core | SwRS-DELIV-023 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-099 | `just check` runs its independent steps at the same time and names each step's result | rendering-core | SwRS-DELIV-024 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-CORE-100 | The published site shows the performance KPI scores of its heavy run | rendering-core | SwRS-DELIV-025 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-101 | The published site renders no performance report | rendering-core | SwRS-DELIV-026 | delivery | named move: a project requirement (the requirements site) is in delivery, never in a product scope |
| SwRS-CORE-102 | An image address comes from the application and is asked again once after a failure | rendering-core | SwRS-EMBED-001 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-CORE-103 | Without a find function, an include pattern searches only the folder of the document | rendering-core | SwRS-EMBED-002 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-CORE-104 | Copy and paste go through the application's clipboard, and a refusal is shown | rendering-core | SwRS-EMBED-003 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| StRS-CODE-001 | A reader reads highlighted, numbered and diff code | code-blocks | StRS-GFM-001 | gfm | split: part 1 of 2 of a split requirement |
| StRS-CODE-001 | A reader reads highlighted, numbered and diff code | code-blocks | StRS-MYST-001 | myst | split: part 2 of 2 of a split requirement |
| StRS-CODE-004 | A reader copies the exact code of a block | code-blocks | StRS-GFM-002 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-001 | Fenced code in a supported language is highlighted, other code stays literal | code-blocks | SwRS-GFM-007 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-007 | Code blocks use one font scale, one box and scroll long lines | code-blocks | SwRS-GFM-008 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-008 | Diff blocks show additions and deletions | code-blocks | SwRS-GFM-009 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-014 | A code directive shows its file name or caption above the code | code-blocks | SwRS-MYST-001 | myst | code construct: the code directive (file name or caption) is MyST |
| SwRS-CODE-017 | A Copy code button appears on a hovered or focused code block | code-blocks | SwRS-GFM-010 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-019 | The copy button copies the raw code and confirms it | code-blocks | SwRS-GFM-011 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-039 | Code lines are numbered and emphasized | code-blocks | SwRS-PREVIEW-015 | preview | split: part 1 of 2 of a split requirement |
| SwRS-CODE-039 | Code lines are numbered and emphasized | code-blocks | SwRS-MYST-002 | myst | split: part 2 of 2 of a split requirement |
| SwRS-CODE-040 | Code blocks sit on a dark Dark+ background in every preview theme by a setting | code-blocks | SwRS-GFM-012 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| StRS-GFM-002 | GitHub Flavored Markdown renders as on GitHub, safely | gfm | StRS-GFM-003 | gfm | split: part 1 of 2 of a split requirement |
| StRS-GFM-002 | GitHub Flavored Markdown renders as on GitHub, safely | gfm | StRS-MDEXT-001 | markdown-extensions | split: part 2 of 2 of a split requirement |
| StRS-GFM-003 | A writer toggles task checkboxes from the preview | gfm | StRS-EDIT-001 | editing | named move: the use case of ticking a checkbox is what the Studio does with a GFM construct (an editing behaviour) |
| StRS-GFM-005 | A writer or reviewer decides between the options of a plan with one click | gfm | StRS-MDEXT-002 | markdown-extensions | named move: the Studio's own syntax, not valid GitHub Flavored Markdown: the radio use case |
| SwRS-GFM-001 | Bare URLs become safe links | gfm | SwRS-GFM-013 | gfm | default |
| SwRS-GFM-008 | Strikethrough, footnotes and pipe tables render as on GitHub | gfm | SwRS-GFM-014 | gfm | default |
| SwRS-GFM-009 | GitHub alerts render as admonitions | gfm | SwRS-GFM-015 | gfm | split: part 1 of 2 of a split requirement |
| SwRS-GFM-009 | GitHub alerts render as admonitions | gfm | SwRS-MDEXT-001 | markdown-extensions | split: part 2 of 2 of a split requirement |
| SwRS-GFM-016 | Task list markers render as checkboxes with their source position | gfm | SwRS-GFM-016 | gfm | split: part 1 of 2 of a split requirement |
| SwRS-GFM-016 | Task list markers render as checkboxes with their source position | gfm | SwRS-MDEXT-002 | markdown-extensions | split: part 2 of 2 of a split requirement |
| SwRS-GFM-021 | Clicking a checkbox toggles one source character | gfm | SwRS-EDIT-001 | editing | split: part 1 of 2 of a split requirement |
| SwRS-GFM-021 | Clicking a checkbox toggles one source character | gfm | SwRS-MDEXT-003 | markdown-extensions | split: part 2 of 2 of a split requirement |
| SwRS-GFM-031 | Raw HTML tables are rebuilt from an allow-list | gfm | SwRS-GFM-017 | gfm | default |
| SwRS-GFM-034 | Colour spans keep safe colours only | gfm | SwRS-MDEXT-004 | markdown-extensions | named move: the Studio's own syntax, not valid GitHub Flavored Markdown: coloured spans |
| SwRS-GFM-040 | A radio choice list renders as a radio group | gfm | SwRS-MDEXT-005 | markdown-extensions | named move: the Studio's own syntax, not valid GitHub Flavored Markdown: the radio list |
| SwRS-GFM-041 | Choosing an option moves the (x) | gfm | SwRS-MDEXT-006 | markdown-extensions | named move: the Studio's own syntax, not valid GitHub Flavored Markdown: choosing an option of a radio list |
| StRS-MYST-005 | Constructs the preview cannot build stay visible and labelled | myst | StRS-MYST-002 | myst | default |
| StRS-MYST-006 | Maths is typeset offline and bad formulas stay readable | myst | StRS-MYST-003 | myst | default |
| StRS-MYST-007 | Sphinx configuration gaps are reported before building | myst | StRS-MYST-004 | myst | default |
| StRS-MYST-009 | A writer sees, links and renames labels safely | myst | StRS-MYST-005 | myst | default |
| StRS-MYST-012 | A toctree shows the linked documents and marks missing ones | myst | StRS-MYST-006 | myst | default |
| StRS-MYST-015 | Admonitions and context tags read as distinct callouts | myst | StRS-MYST-007 | myst | default |
| StRS-MYST-016 | Grids, cards and tabs lay out a document in the preview | myst | StRS-MYST-008 | myst | default |
| StRS-MYST-017 | Figures and tables show as the source sizes and shapes them | myst | StRS-MYST-009 | myst | default |
| StRS-MYST-018 | Definition lists and inline roles are typeset in the preview | myst | StRS-MYST-010 | myst | default |
| SwRS-MYST-001 | Admonitions render as coloured callouts with a title | myst | SwRS-MYST-003 | myst | default |
| SwRS-MYST-006 | Admonitions nest, collapse and map as one block | myst | SwRS-MYST-004 | myst | default |
| SwRS-MYST-013 | Context tags render as titled panels | myst | SwRS-MYST-005 | myst | default |
| SwRS-MYST-017 | Definition lists and inline roles are typeset | myst | SwRS-MYST-006 | myst | default |
| SwRS-MYST-019 | Reference roles link to in-page targets | myst | SwRS-MYST-007 | myst | default |
| SwRS-MYST-024 | Maths is typeset offline by KaTeX and bad formulas stay readable | myst | SwRS-MYST-008 | myst | default |
| SwRS-MYST-031 | Figures render with image, caption, label, width and alignment | myst | SwRS-MYST-009 | myst | default |
| SwRS-MYST-036 | Labels show an anchor icon on the next block | myst | SwRS-MYST-010 | myst | default |
| SwRS-MYST-038 | The anchor icon opens a rename field that sends valid names | myst | SwRS-MYST-011 | myst | default |
| SwRS-MYST-045 | The host renames only the label text in one undo step | myst | SwRS-MYST-012 | myst | default |
| SwRS-MYST-053 | Grids lay out cards in responsive columns | myst | SwRS-MYST-013 | myst | default |
| SwRS-MYST-057 | Toctree lists linked documents and marks missing ones | myst | SwRS-MYST-014 | myst | default |
| SwRS-MYST-063 | Table directives render as ordinary tables | myst | SwRS-MYST-015 | myst | default |
| SwRS-MYST-066 | The governing conf.py is found and read as text | myst | SwRS-MYST-016 | myst | default |
| SwRS-MYST-072 | MyST syntax of a disabled extension is reported with its line | myst | SwRS-MYST-017 | myst | default |
| SwRS-MYST-078 | Extension warnings appear in the Problems view and follow conf.py | myst | SwRS-MYST-018 | myst | default |
| SwRS-MYST-081 | A closable banner announces conf.py warnings | myst | SwRS-MYST-019 | myst | default |
| SwRS-MYST-096 | A directive the parser cannot build shows its source and the render continues | myst | SwRS-MYST-020 | myst | default |
| SwRS-MYST-097 | Code fences and front matter are read the same way everywhere | myst | SwRS-MYST-021 | myst | default |
| SwRS-MYST-098 | Tab sets render a tab bar with one panel shown at a time | myst | SwRS-MYST-022 | myst | default |
| SwRS-MYST-099 | Tabs follow the keyboard and the click | myst | SwRS-MYST-023 | myst | default |
| SwRS-MYST-100 | A card, in a grid or alone, shows header, title, body and footer | myst | SwRS-MYST-024 | myst | default |
| SwRS-MYST-102 | Dollar prices stay text and keep their emphasis | myst | SwRS-MYST-025 | myst | default |
| SwRS-MYST-103 | A standalone page typesets maths with fonts held in the page | myst | SwRS-MYST-026 | myst | default |
| StRS-DIAG-001 | A writer reads and inserts Mermaid diagrams that follow the theme | diagrams | StRS-DIAG-001 | diagrams | default |
| StRS-DIAG-006 | A writer reads PlantUML diagrams without any setup | diagrams | StRS-DIAG-002 | diagrams | default |
| StRS-DIAG-007 | A writer renders PlantUML with an own JAR or command, safely bounded | diagrams | StRS-DIAG-003 | diagrams | default |
| StRS-DIAG-009 | PlantUML diagrams use local include files and PUML files | diagrams | StRS-DIAG-004 | diagrams | default |
| StRS-DIAG-015 | A writer reads charts and drawings in the page | diagrams | StRS-DIAG-005 | diagrams | default |
| StRS-DIAG-016 | A writer reads an Excalidraw drawing in the page | diagrams | StRS-DIAG-006 | diagrams | default |
| StRS-DIAG-017 | A writer shows a diagram kept in its own file | diagrams | StRS-DIAG-007 | diagrams | default |
| StRS-DIAG-018 | A writer reads a draw.io diagram in the page | diagrams | StRS-DIAG-008 | diagrams | default |
| SwRS-DIAG-001 | Mermaid fences become inert diagram pictures | diagrams | SwRS-DIAG-001 | diagrams | default |
| SwRS-DIAG-005 | Mermaid colours follow the preview theme | diagrams | SwRS-DIAG-002 | diagrams | default |
| SwRS-DIAG-009 | Diagrams are drawn once per source and theme and late results are dropped | diagrams | SwRS-DIAG-003 | diagrams | default |
| SwRS-DIAG-015 | Invalid Mermaid shows one message with the parser reason | diagrams | SwRS-DIAG-004 | diagrams | default |
| SwRS-DIAG-017 | The Mermaid action inserts a starter flowchart in GFM mode | diagrams | SwRS-DIAG-005 | diagrams | default |
| SwRS-DIAG-023 | PlantUML fences become centred inert pictures drawn by the built-in engine | diagrams | SwRS-DIAG-006 | diagrams | default |
| SwRS-DIAG-024 | The useJar and jarPath settings choose the PlantUML engine | diagrams | SwRS-DIAG-007 | diagrams | default |
| SwRS-DIAG-032 | The built-in engine refuses what needs a URL, a library or more than 1 MiB | diagrams | SwRS-DIAG-008 | diagrams | default |
| SwRS-DIAG-039 | Built-in pictures are kept by source and drawn one at a time | diagrams | SwRS-DIAG-009 | diagrams | default |
| SwRS-DIAG-046 | PlantUML includes are read through the extension and refusals reach the diagram | diagrams | SwRS-DIAG-010 | diagrams | default |
| SwRS-DIAG-050 | The host accepts only well-formed include requests | diagrams | SwRS-DIAG-011 | diagrams | default |
| SwRS-DIAG-053 | Served include files are watched and redraw their diagrams | diagrams | SwRS-DIAG-012 | diagrams | default |
| SwRS-DIAG-054 | The host reads an include only next to the including file in allowed folders | diagrams | SwRS-DIAG-013 | diagrams | default |
| SwRS-DIAG-061 | Includes nest at most 8 deep, 64 files and 1 MiB | diagrams | SwRS-DIAG-014 | diagrams | default |
| SwRS-DIAG-068 | A {uml} directive renders a PUML file as a render dependency | diagrams | SwRS-DIAG-015 | diagrams | default |
| SwRS-DIAG-084 | The JAR pipeline runs java or plantuml once per diagram on stdin, at most 2 at once | diagrams | SwRS-DIAG-016 | diagrams | default |
| SwRS-DIAG-089 | JAR failures are reported on the diagram and in the status line | diagrams | SwRS-DIAG-017 | diagrams | default |
| SwRS-DIAG-097 | A JAR render is bounded in input, output, time and process lifetime | diagrams | SwRS-DIAG-018 | diagrams | default |
| SwRS-DIAG-105 | JAR results replace the diagrams of the current render in order | diagrams | SwRS-DIAG-019 | diagrams | default |
| SwRS-DIAG-121 | Vega-Lite and Vega fences become chart figures | diagrams | SwRS-DIAG-020 | diagrams | default |
| SwRS-DIAG-122 | Chart data files are read through the resource policy | diagrams | SwRS-DIAG-021 | diagrams | default |
| SwRS-DIAG-123 | Charts are live themed SVG views with a hover detail and errors in place | diagrams | SwRS-DIAG-022 | diagrams | default |
| SwRS-DIAG-124 | Chart expressions are evaluated without eval under an unchanged policy | diagrams | SwRS-DIAG-023 | diagrams | default |
| SwRS-DIAG-125 | SVG blocks are drawn inline after the sanitizer rebuilt them | diagrams | SwRS-DIAG-024 | diagrams | default |
| SwRS-DIAG-126 | A picture takes its colours from the preview theme | diagrams | SwRS-DIAG-025 | diagrams | default |
| SwRS-DIAG-127 | A click on a picture opens its source editor | diagrams | SwRS-DIAG-026 | diagrams | default |
| SwRS-DIAG-128 | Exported diagrams are drawn in the theme of the file | diagrams | SwRS-DIAG-027 | diagrams | default |
| SwRS-DIAG-129 | A diagram renderer script loads only when the page holds a figure of its engine | diagrams | SwRS-DIAG-028 | diagrams | default |
| SwRS-DIAG-130 | An excalidraw fence or a body directive is drawn as a figure | diagrams | SwRS-DIAG-029 | diagrams | default |
| SwRS-DIAG-131 | The Excalidraw engine draws with bundled fonts and no request, worker or WebAssembly | diagrams | SwRS-DIAG-030 | diagrams | default |
| SwRS-DIAG-132 | An Excalidraw drawing follows the preview theme and redraws on a change | diagrams | SwRS-DIAG-031 | diagrams | default |
| SwRS-DIAG-133 | A broken Excalidraw scene shows the message and its source | diagrams | SwRS-DIAG-032 | diagrams | default |
| SwRS-DIAG-134 | A diagram directive with a path and an image link draw a diagram file | diagrams | SwRS-DIAG-033 | diagrams | default |
| SwRS-DIAG-135 | A diagram has the shared options and the options of its kind | diagrams | SwRS-DIAG-034 | diagrams | default |
| SwRS-DIAG-136 | A diagram file is read under the include rules and a changed file redraws | diagrams | SwRS-DIAG-035 | diagrams | default |
| SwRS-DIAG-137 | A click on a diagram read from a file opens the file | diagrams | SwRS-DIAG-036 | diagrams | default |
| SwRS-DIAG-138 | A drawio fence or a body directive is drawn as a figure | diagrams | SwRS-DIAG-037 | diagrams | default |
| SwRS-DIAG-139 | The draw.io engine draws with its bundled shapes and stencils, no request, no violation, nothing from the file run | diagrams | SwRS-DIAG-038 | diagrams | default |
| SwRS-DIAG-140 | A draw.io drawing follows the preview theme by its adaptiveColors and redraws on a change | diagrams | SwRS-DIAG-039 | diagrams | default |
| SwRS-DIAG-141 | A draw.io file with several pages shows its first page and the page option picks one | diagrams | SwRS-DIAG-040 | diagrams | default |
| SwRS-DIAG-142 | A broken draw.io source shows the message and its source | diagrams | SwRS-DIAG-041 | diagrams | default |
| SwRS-DIAG-143 | Mermaid, PlantUML and chart diagrams share one figure markup | diagrams | SwRS-DIAG-042 | diagrams | default |
| SwRS-DIAG-144 | A standalone page draws each diagram kind from its own inlined engine | diagrams | SwRS-DIAG-043 | diagrams | default |
| SwRS-DIAG-145 | The PlantUML process gets only an allowlist of the host's environment | diagrams | SwRS-DIAG-044 | diagrams | default |
| StRS-FMSCHEMA-001 | Frontmatter appears as a readable, configurable properties table | frontmatter-schema | StRS-FM-001 | frontmatter | default |
| StRS-FMSCHEMA-006 | A document finds its schema and schema problems are reported | frontmatter-schema | StRS-FM-002 | frontmatter | default |
| StRS-FMSCHEMA-010 | Fields follow the schema and problems show on the field concerned | frontmatter-schema | StRS-FM-003 | frontmatter | default |
| StRS-FMSCHEMA-014 | Frontmatter link fields resolve, show their status and can be followed | frontmatter-schema | StRS-FM-004 | frontmatter | default |
| SwRS-FMSCHEMA-001 | The frontmatter block is found by its fences and parsed as a YAML mapping | frontmatter-schema | SwRS-FM-001 | frontmatter | default |
| SwRS-FMSCHEMA-004 | The propertiesTable setting hides the table while the body renders | frontmatter-schema | SwRS-FM-002 | frontmatter | default |
| SwRS-FMSCHEMA-005 | Without a schema the table lists the keys in source order, escaped | frontmatter-schema | SwRS-FM-003 | frontmatter | default |
| SwRS-FMSCHEMA-006 | Property values read like YAML in a lean table | frontmatter-schema | SwRS-FM-004 | frontmatter | default |
| SwRS-FMSCHEMA-014 | The Description column collapses and the choice is kept per document | frontmatter-schema | SwRS-FM-005 | frontmatter | default |
| SwRS-FMSCHEMA-019 | A typed document finds its schema in the nearest schema folder | frontmatter-schema | SwRS-FM-006 | frontmatter | default |
| SwRS-FMSCHEMA-023 | Schemas in YAML, JSON or JSON5 with relative references compile or report a row | frontmatter-schema | SwRS-FM-007 | frontmatter | default |
| SwRS-FMSCHEMA-027 | Schema edits are picked up on the next analysis | frontmatter-schema | SwRS-FM-008 | frontmatter | default |
| SwRS-FMSCHEMA-029 | A schema table lists the declared fields with their type | frontmatter-schema | SwRS-FM-009 | frontmatter | default |
| SwRS-FMSCHEMA-039 | The title badge counts the issues and jumps to the first one | frontmatter-schema | SwRS-FM-010 | frontmatter | default |
| SwRS-FMSCHEMA-043 | The table is refreshed in place after edits, after the field editor closes | frontmatter-schema | SwRS-FM-011 | frontmatter | default |
| SwRS-FMSCHEMA-046 | x-okf-link annotations declare link fields and their syntax | frontmatter-schema | SwRS-FM-012 | frontmatter | default |
| SwRS-FMSCHEMA-050 | Links resolve from the configured or default root and stay inside it | frontmatter-schema | SwRS-FM-013 | frontmatter | default |
| SwRS-FMSCHEMA-055 | A filename stem resolves when exactly one file matches | frontmatter-schema | SwRS-FM-014 | frontmatter | default |
| SwRS-FMSCHEMA-063 | Each link value shows whether it resolves | frontmatter-schema | SwRS-FM-015 | frontmatter | default |
| SwRS-FMSCHEMA-067 | A link tooltip shows the fields and an excerpt of the linked file | frontmatter-schema | SwRS-FM-016 | frontmatter | default |
| SwRS-FMSCHEMA-073 | A resolving frontmatter link opens its target, others are refused with a warning | frontmatter-schema | SwRS-FM-017 | frontmatter | default |
| SwRS-FMSCHEMA-084 | Every schema violation is reported on its field or in a row of its own | frontmatter-schema | SwRS-FM-018 | frontmatter | default |
| SwRS-FMSCHEMA-090 | The frontmatter properties table collapses under its header and keeps its state across the page loads of a panel | frontmatter-schema | SwRS-FM-019 | frontmatter | default |
| SwRS-FMSCHEMA-091 | The exported properties table opens on a click | frontmatter-schema | SwRS-FM-020 | frontmatter | default |
| SwRS-FMSCHEMA-092 | The Description column and the frontmatter properties keep the reader's state across the documents of a panel | frontmatter-schema | SwRS-FM-021 | frontmatter | default |
| SwRS-FMSCHEMA-093 | A schema pattern that could stall the host is not run | frontmatter-schema | SwRS-FM-022 | frontmatter | default |
| StRS-FMEDIT-001 | A writer edits metadata values in place with fitting controls | frontmatter-editing | StRS-FM-005 | frontmatter | default |
| StRS-FMEDIT-005 | A writer adds, renames and removes metadata fields | frontmatter-editing | StRS-FM-006 | frontmatter | default |
| StRS-FMEDIT-008 | Metadata edits keep the source intact, follow the schema and never lose text | frontmatter-editing | StRS-FM-007 | frontmatter | default |
| SwRS-FMEDIT-001 | A click on a field in edit mode opens its editor in place | frontmatter-editing | SwRS-FM-023 | frontmatter | default |
| SwRS-FMEDIT-003 | Enum, number, date, boolean and nullable fields use fitting controls | frontmatter-editing | SwRS-FM-024 | frontmatter | default |
| SwRS-FMEDIT-004 | Text values are edited as one or several lines | frontmatter-editing | SwRS-FM-025 | frontmatter | default |
| SwRS-FMEDIT-010 | List fields and link lists are edited item by item | frontmatter-editing | SwRS-FM-026 | frontmatter | default |
| SwRS-FMEDIT-016 | The host refuses a value that breaks YAML, the field type or the schema, and ignores a malformed save message | frontmatter-editing | SwRS-FM-027 | frontmatter | default |
| SwRS-FMEDIT-019 | A field editor saves a changed value and Escape cancels it | frontmatter-editing | SwRS-FM-028 | frontmatter | default |
| SwRS-FMEDIT-024 | A click on a field name renames the key | frontmatter-editing | SwRS-FM-029 | frontmatter | default |
| SwRS-FMEDIT-028 | The field action menu offers the missing schema fields or a custom key | frontmatter-editing | SwRS-FM-030 | frontmatter | default |
| SwRS-FMEDIT-029 | Remove field deletes exactly the lines of a non-required field | frontmatter-editing | SwRS-FM-031 | frontmatter | default |
| SwRS-FMEDIT-037 | An added field is one inserted line where its row shows, and its editor opens | frontmatter-editing | SwRS-FM-032 | frontmatter | default |
| SwRS-FMEDIT-043 | A frontmatter edit changes only the lines of its field | frontmatter-editing | SwRS-FM-033 | frontmatter | default |
| SwRS-FMEDIT-067 | A navigation saves the open field editor as an unchecked flush | frontmatter-editing | SwRS-FM-034 | frontmatter | default |
| StRS-LAYOUT-001 | The preview never scrolls sideways and wide content scrolls in its box | layout-width | StRS-PREVIEW-004 | preview | default |
| StRS-LAYOUT-003 | A reader chooses how wide the text column is | layout-width | StRS-PREVIEW-005 | preview | default |
| StRS-LAYOUT-004 | The first element starts clear of the top and of the floating toolbar | layout-width | StRS-PREVIEW-006 | preview | default |
| SwRS-LAYOUT-001 | The preview page never scrolls sideways | layout-width | SwRS-PREVIEW-016 | preview | default |
| SwRS-LAYOUT-002 | The text column width follows the maxContentWidth setting | layout-width | SwRS-PREVIEW-017 | preview | default |
| SwRS-LAYOUT-007 | The first element starts 40 px below the top | layout-width | SwRS-PREVIEW-018 | preview | default |
| SwRS-LAYOUT-011 | A control under the floating toolbar is moved or narrowed out of its way | layout-width | SwRS-PREVIEW-019 | preview | default |
| SwRS-LAYOUT-020 | The Width button cycles Margin, Auto and Full and keeps the reading line | layout-width | SwRS-PREVIEW-020 | preview | default |
| SwRS-LAYOUT-022 | Margin keeps blocks in the column and Full removes the limit | layout-width | SwRS-PREVIEW-021 | preview | default |
| SwRS-LAYOUT-023 | Auto width lets wide blocks break out of the column | layout-width | SwRS-PREVIEW-022 | preview | default |
| SwRS-LAYOUT-032 | A wide table scrolls inside its own box with shaded edges | layout-width | SwRS-PREVIEW-023 | preview | default |
| SwRS-LAYOUT-043 | Body text keeps clear of the floating toolbar | layout-width | SwRS-PREVIEW-024 | preview | default |
| SwRS-LAYOUT-044 | Auto keeps a table in the column when its minimum widths fit | layout-width | SwRS-PREVIEW-025 | preview | default |
| StRS-THEME-002 | A reader chooses a preview theme that paints the whole page readably | theme-zoom | StRS-PREVIEW-007 | preview | default |
| StRS-THEME-004 | The theme choice holds for the workspace and survives slow loads and bad values | theme-zoom | StRS-PREVIEW-008 | preview | default |
| StRS-THEME-011 | A reader zooms the text and the column and keeps the zoom | theme-zoom | StRS-PREVIEW-009 | preview | default |
| SwRS-THEME-001 | The Theme button cycles Current, Dark, White and Cream | theme-zoom | SwRS-PREVIEW-026 | preview | default |
| SwRS-THEME-016 | Current mode follows the VS Code theme and redraws on change | theme-zoom | SwRS-PREVIEW-027 | preview | default |
| SwRS-THEME-025 | Dark, White and Cream paint the whole page the same on any VS Code theme | theme-zoom | SwRS-PREVIEW-028 | preview | default |
| SwRS-THEME-031 | Cream text meets a 4.5 to 1 contrast and keeps the body colour after an admonition | theme-zoom | SwRS-PREVIEW-029 | preview | default |
| SwRS-THEME-034 | A host colour that is set is used, an unset one keeps the fallback | theme-zoom | SwRS-PREVIEW-030 | preview | default |
| SwRS-THEME-038 | Zoom in and out change the zoom by 10 points within limits | theme-zoom | SwRS-PREVIEW-031 | preview | default |
| SwRS-THEME-043 | Zoom scales the text and the column without a redraw | theme-zoom | SwRS-PREVIEW-032 | preview | default |
| SwRS-THEME-057 | A standalone page has the light and dark look of VS Code | theme-zoom | SwRS-PREVIEW-033 | preview | default |
| SwRS-THEME-058 | A standalone page follows a theme change with no reload | theme-zoom | SwRS-PREVIEW-034 | preview | default |
| StRS-TOOLBAR-001 | The toolbar groups its controls, collapses and remembers its collapsed state | toolbar-navigation | StRS-PREVIEW-010 | preview | default |
| StRS-TOOLBAR-002 | The reader folds and unfolds the sections of the document | toolbar-navigation | StRS-PREVIEW-011 | preview | default |
| StRS-TOOLBAR-003 | The reader finds and replaces text in the preview | toolbar-navigation | StRS-PREVIEW-012 | preview | default |
| StRS-TOOLBAR-004 | The reader always sees the section being read | toolbar-navigation | StRS-PREVIEW-013 | preview | default |
| StRS-TOOLBAR-006 | The reader uses a table of contents beside the document | toolbar-navigation | StRS-PREVIEW-014 | preview | default |
| StRS-TOOLBAR-009 | The reader goes Back and Next through followed links without losing typed text | toolbar-navigation | StRS-PREVIEW-015 | preview | default |
| StRS-TOOLBAR-011 | Links open the right target, show where they lead, or are refused with a reason | toolbar-navigation | StRS-PREVIEW-016 | preview | default |
| StRS-TOOLBAR-013 | The reader decides how the panes scroll together and sees the cursor block | toolbar-navigation | StRS-PREVIEW-017 | preview | default |
| StRS-TOOLBAR-014 | A writer shares one page as a self-contained HTML file | toolbar-navigation | StRS-PREVIEW-018 | preview | default |
| SwRS-TOOLBAR-001 | The toolbar has four rows of four titled buttons that float over the page | toolbar-navigation | SwRS-PREVIEW-035 | preview | default |
| SwRS-TOOLBAR-003 | A chevron folds the section under a heading, and Fold all folds every section | toolbar-navigation | SwRS-PREVIEW-036 | preview | default |
| SwRS-TOOLBAR-004 | The folded sections are a view state kept per document | toolbar-navigation | SwRS-PREVIEW-037 | preview | default |
| SwRS-TOOLBAR-006 | Search and navigation unfold the folded section of their target | toolbar-navigation | SwRS-PREVIEW-038 | preview | default |
| SwRS-TOOLBAR-007 | The chevron collapses the toolbar to its first row | toolbar-navigation | SwRS-PREVIEW-039 | preview | default |
| SwRS-TOOLBAR-008 | Blocks in a folded section cannot be edited | toolbar-navigation | SwRS-PREVIEW-040 | preview | default |
| SwRS-TOOLBAR-009 | Cmd/Ctrl+F opens a find bar over the preview | toolbar-navigation | SwRS-PREVIEW-041 | preview | default |
| SwRS-TOOLBAR-010 | The find bar paints the matches of the rendered text and walks them | toolbar-navigation | SwRS-PREVIEW-042 | preview | default |
| SwRS-TOOLBAR-012 | Replace edits only the matched source spans | toolbar-navigation | SwRS-PREVIEW-043 | preview | default |
| SwRS-TOOLBAR-018 | The sticky band shows the current heading path | toolbar-navigation | SwRS-PREVIEW-044 | preview | default |
| SwRS-TOOLBAR-025 | The sticky band is fixed, aligned with the column and clear of the toolbar | toolbar-navigation | SwRS-PREVIEW-045 | preview | default |
| SwRS-TOOLBAR-030 | The reading offset below the band settles without oscillation | toolbar-navigation | SwRS-PREVIEW-046 | preview | default |
| SwRS-TOOLBAR-033 | The Table of contents button shows and hides the column | toolbar-navigation | SwRS-PREVIEW-047 | preview | default |
| SwRS-TOOLBAR-037 | The column sits below the toolbar on the right and never covers the text | toolbar-navigation | SwRS-PREVIEW-048 | preview | default |
| SwRS-TOOLBAR-040 | The column lists the h1 to h4 headings with folding | toolbar-navigation | SwRS-PREVIEW-049 | preview | default |
| SwRS-TOOLBAR-045 | The column marks the section being read and jumps on click | toolbar-navigation | SwRS-PREVIEW-050 | preview | default |
| SwRS-TOOLBAR-054 | Back and Next follow the host's history state | toolbar-navigation | SwRS-PREVIEW-051 | preview | default |
| SwRS-TOOLBAR-059 | Followed links and anchor jumps are recorded per panel and replayed at their line | toolbar-navigation | SwRS-PREVIEW-052 | preview | default |
| SwRS-TOOLBAR-077 | A click or Enter on a link is routed to the host and opened or refused with a warning | toolbar-navigation | SwRS-PREVIEW-053 | preview | default |
| SwRS-TOOLBAR-079 | Links in view are looked up in bounded batches | toolbar-navigation | SwRS-PREVIEW-054 | preview | default |
| SwRS-TOOLBAR-085 | A link shows its target kind in a tooltip without changing its target | toolbar-navigation | SwRS-PREVIEW-055 | preview | default |
| SwRS-TOOLBAR-090 | A link is an anchor, external, local or blocked | toolbar-navigation | SwRS-PREVIEW-056 | preview | default |
| SwRS-TOOLBAR-094 | A local link target must be a regular file inside the workspace | toolbar-navigation | SwRS-PREVIEW-057 | preview | default |
| SwRS-TOOLBAR-098 | A wikilink is found by file name, or refused when ambiguous or empty | toolbar-navigation | SwRS-PREVIEW-058 | preview | default |
| SwRS-TOOLBAR-102 | A link fragment selects a source line, block id, label, heading or field | toolbar-navigation | SwRS-PREVIEW-059 | preview | default |
| SwRS-TOOLBAR-117 | An in-page anchor scrolls the page to its target at the reading line | toolbar-navigation | SwRS-PREVIEW-060 | preview | default |
| SwRS-TOOLBAR-120 | The Anchor button switches whether the preview follows the editor | toolbar-navigation | SwRS-PREVIEW-061 | preview | default |
| SwRS-TOOLBAR-128 | The block at the editor cursor is outlined when the setting is on | toolbar-navigation | SwRS-PREVIEW-062 | preview | default |
| SwRS-TOOLBAR-129 | Toolbar, edit bar and table menu tooltips slide in from the left | toolbar-navigation | SwRS-PREVIEW-063 | preview | default |
| SwRS-TOOLBAR-130 | The toolbar rows unroll as one block and a load hint shows them | toolbar-navigation | SwRS-PREVIEW-064 | preview | default |
| SwRS-TOOLBAR-134 | Export to HTML is a command and a toolbar button that save one file | toolbar-navigation | SwRS-PREVIEW-065 | preview | default |
| SwRS-TOOLBAR-135 | Export removes links to other files after a warning | toolbar-navigation | SwRS-PREVIEW-066 | preview | default |
| SwRS-TOOLBAR-136 | The exported file is self-contained and needs no script | toolbar-navigation | SwRS-PREVIEW-067 | preview | default |
| SwRS-TOOLBAR-137 | The exported page shows the content without comments or editing controls | toolbar-navigation | SwRS-PREVIEW-068 | preview | default |
| SwRS-TOOLBAR-138 | The column lists the items of top-level lists when a setting asks | toolbar-navigation | SwRS-PREVIEW-069 | preview | default |
| SwRS-TOOLBAR-139 | The host names the controls the page hides | toolbar-navigation | SwRS-EMBED-004 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| StRS-BLOCK-001 | A writer switches edit mode and finds it as left | block-editing | StRS-EDIT-002 | editing | default |
| StRS-BLOCK-003 | A writer edits the raw Markdown of a block in a framed editor | block-editing | StRS-EDIT-003 | editing | default |
| StRS-BLOCK-006 | Typed text is saved, survives updates and is never lost on leaving | block-editing | StRS-EDIT-004 | editing | default |
| StRS-BLOCK-008 | A writer types and moves between blocks with text editor keys | block-editing | StRS-EDIT-005 | editing | default |
| StRS-BLOCK-011 | A writer adds blocks and starts an empty document from the preview | block-editing | StRS-EDIT-006 | editing | default |
| StRS-BLOCK-014 | A writer reorders blocks with arrows, keys and selections | block-editing | StRS-EDIT-007 | editing | default |
| StRS-BLOCK-016 | A writer selects blocks and copies, cuts and pastes them as Markdown | block-editing | StRS-EDIT-008 | editing | default |
| StRS-BLOCK-025 | Preview edits land exactly, in one undo step, keep line endings, or are refused with a reason | block-editing | StRS-EDIT-009 | editing | default |
| StRS-BLOCK-027 | A reader copies a selection as the exact Markdown under it | block-editing | StRS-EDIT-010 | editing | default |
| SwRS-BLOCK-001 | The Edit button turns edit mode on and off and tidies up on exit | block-editing | SwRS-EDIT-002 | editing | default |
| SwRS-BLOCK-003 | Edit-mode text box follows VS Code undo, redo, select-all and delete-line key bindings | block-editing | SwRS-EDIT-003 | editing | default |
| SwRS-BLOCK-004 | Arrow keys, Enter and Escape drive block editing without the mouse | block-editing | SwRS-EDIT-004 | editing | default |
| SwRS-BLOCK-014 | A click or Enter on a mapped block opens its editor | block-editing | SwRS-EDIT-005 | editing | default |
| SwRS-BLOCK-017 | The hover outline shows what a click would edit | block-editing | SwRS-EDIT-006 | editing | default |
| SwRS-BLOCK-026 | The editor opens with the caret at the clicked word | block-editing | SwRS-EDIT-007 | editing | default |
| SwRS-BLOCK-033 | The status line shows the lines and keys, with Done and Cancel beside it | block-editing | SwRS-EDIT-008 | editing | default |
| SwRS-BLOCK-041 | One edit at a time: an open editor blocks other edits, opens and refreshes | block-editing | SwRS-EDIT-009 | editing | default |
| SwRS-BLOCK-042 | Typing is autosaved as the smallest single replacement | block-editing | SwRS-EDIT-010 | editing | default |
| SwRS-BLOCK-047 | Done, Cmd/Ctrl+Enter or leaving the text box commits the edit | block-editing | SwRS-EDIT-011 | editing | default |
| SwRS-BLOCK-053 | Cancel and Escape restore the saved text, or close the editor during a final save | block-editing | SwRS-EDIT-012 | editing | default |
| SwRS-BLOCK-058 | Every host source edit is one undo step, renders once and reports a failed apply | block-editing | SwRS-EDIT-013 | editing | default |
| SwRS-BLOCK-061 | Tab, Shift+Tab and Enter indent and continue lists, quotes and fences | block-editing | SwRS-EDIT-014 | editing | default |
| SwRS-BLOCK-069 | Marker keys wrap a selection; Home, End, select-all and undo stay in the text box | block-editing | SwRS-EDIT-015 | editing | default |
| SwRS-BLOCK-079 | Arrow keys at the edges open the previous or next block | block-editing | SwRS-EDIT-016 | editing | default |
| SwRS-BLOCK-087 | Edit mode places an insert point with a plus button after every body block | block-editing | SwRS-EDIT-017 | editing | default |
| SwRS-BLOCK-094 | The host inserts a new block with clean blank lines | block-editing | SwRS-EDIT-018 | editing | default |
| SwRS-BLOCK-102 | An empty body offers one Start writing button | block-editing | SwRS-EDIT-019 | editing | default |
| SwRS-BLOCK-109 | The up and down arrows of an insert point move its block | block-editing | SwRS-EDIT-020 | editing | default |
| SwRS-BLOCK-117 | The host swaps two blocks in one edit and keeps their separators | block-editing | SwRS-EDIT-021 | editing | default |
| SwRS-BLOCK-124 | Moves and clipboard edits are refused for ranges that do not match the document | block-editing | SwRS-EDIT-022 | editing | default |
| SwRS-BLOCK-127 | An included block is never moved, cut, copied, selected or pasted after | block-editing | SwRS-EDIT-023 | editing | default |
| SwRS-BLOCK-130 | Alt+Up and Alt+Down move the focused block, also from the text box | block-editing | SwRS-EDIT-024 | editing | default |
| SwRS-BLOCK-140 | Shift+click and Shift+Arrow select a run of blocks | block-editing | SwRS-EDIT-025 | editing | default |
| SwRS-BLOCK-148 | A block selection survives saves and is cleared by patches | block-editing | SwRS-EDIT-026 | editing | default |
| SwRS-BLOCK-156 | A block selection moves as a whole | block-editing | SwRS-EDIT-027 | editing | default |
| SwRS-BLOCK-166 | Cmd/Ctrl+C copies the exact Markdown of the selected blocks | block-editing | SwRS-EDIT-028 | editing | default |
| SwRS-BLOCK-169 | Cut removes the selected blocks with one blank separator | block-editing | SwRS-EDIT-029 | editing | default |
| SwRS-BLOCK-174 | Paste inserts the clipboard as new blocks after the selection or insert point | block-editing | SwRS-EDIT-030 | editing | default |
| SwRS-BLOCK-191 | The host holds an open block edit and ends it when the block changes | block-editing | SwRS-EDIT-031 | editing | default |
| SwRS-BLOCK-193 | Page updates wait while an inline editor is open | block-editing | SwRS-EDIT-032 | editing | default |
| SwRS-BLOCK-205 | Open editors are saved before the page hides or leaves the document | block-editing | SwRS-EDIT-033 | editing | default |
| SwRS-BLOCK-216 | A refused open or save keeps the typed text and says why | block-editing | SwRS-EDIT-034 | editing | default |
| SwRS-BLOCK-228 | Opening, saving and closing an editor keep the reading position | block-editing | SwRS-EDIT-035 | editing | default |
| SwRS-BLOCK-234 | Preview edits keep the line endings of the document | block-editing | SwRS-EDIT-036 | editing | default |
| SwRS-BLOCK-253 | Start writing is the keyboard selection of an empty document | block-editing | SwRS-EDIT-037 | editing | default |
| SwRS-BLOCK-254 | Right and Left move the block selection down and up the structure | block-editing | SwRS-EDIT-038 | editing | default |
| SwRS-BLOCK-255 | A block editor that opens late leaves the focus in a field that took it | block-editing | SwRS-EDIT-039 | editing | default |
| SwRS-BLOCK-256 | The host refuses a block edit whose first line is blank | block-editing | SwRS-EDIT-040 | editing | default |
| SwRS-BLOCK-257 | A block editor in a grid card widens the card and keeps the palette above a readable text box | block-editing | SwRS-EDIT-041 | editing | default |
| SwRS-BLOCK-259 | The host ignores a malformed block-editing message and changes nothing | block-editing | SwRS-EDIT-042 | editing | default |
| SwRS-BLOCK-260 | A card title or option opens on its own line | block-editing | SwRS-EDIT-043 | editing | default |
| SwRS-BLOCK-261 | A one-line editor commits on Enter and ignores Tab | block-editing | SwRS-EDIT-044 | editing | default |
| SwRS-BLOCK-262 | List item handle reorders an item among its siblings in edit mode | block-editing | SwRS-EDIT-045 | editing | default |
| SwRS-BLOCK-263 | A block editor left without a change, or whose final save writes nothing, always closes | block-editing | SwRS-EDIT-046 | editing | default |
| SwRS-BLOCK-264 | An emptied top-level block or list item is deleted with its separator when the writer commits it | block-editing | SwRS-EDIT-047 | editing | default |
| SwRS-BLOCK-265 | Delete block deletes the blocks of a selection with one separator in one undo step | block-editing | SwRS-EDIT-048 | editing | default |
| SwRS-BLOCK-266 | Edit mode shows each shown blank line as a blank-line block | block-editing | SwRS-EDIT-049 | editing | default |
| SwRS-BLOCK-267 | A blank-line block takes the arrows, Enter and a click | block-editing | SwRS-EDIT-050 | editing | default |
| SwRS-BLOCK-268 | Typing or pasting in a blank-line block writes the text in place of that blank line | block-editing | SwRS-EDIT-051 | editing | default |
| SwRS-BLOCK-269 | Removing a blank-line block removes that one blank line | block-editing | SwRS-EDIT-052 | editing | default |
| SwRS-BLOCK-270 | Every final save of a block or cell editor ends | block-editing | SwRS-EDIT-053 | editing | default |
| SwRS-BLOCK-271 | The host gives the page the source text of the render it shows | block-editing | SwRS-EDIT-054 | editing | default |
| SwRS-BLOCK-272 | The raw copy takes over a native selection except where the browser's copy must stay | block-editing | SwRS-EDIT-055 | editing | default |
| SwRS-BLOCK-273 | Each edge of a copied selection maps to a character of the source and the cut is verbatim | block-editing | SwRS-EDIT-056 | editing | default |
| SwRS-BLOCK-274 | A copied selection gives the source of generated content and included blocks whole | block-editing | SwRS-EDIT-057 | editing | default |
| SwRS-BLOCK-275 | Select all and copy gives the whole source exactly | block-editing | SwRS-EDIT-058 | editing | default |
| SwRS-BLOCK-276 | A copied selection never holds interface chrome nor the text of an old-side card | block-editing | SwRS-EDIT-059 | editing | default |
| SwRS-BLOCK-277 | The raw copy puts Markdown as plain text and the rendered selection as HTML | block-editing | SwRS-EDIT-060 | editing | default |
| SwRS-BLOCK-278 | The raw copy balances its edges only when the opt-in setting is on | block-editing | SwRS-EDIT-061 | editing | default |
| SwRS-BLOCK-279 | An inline construct cut by an edge is balanced with its delimiters | block-editing | SwRS-EDIT-062 | editing | default |
| SwRS-BLOCK-280 | A container cut by an edge is balanced with its opening and closing lines | block-editing | SwRS-EDIT-063 | editing | default |
| SwRS-BLOCK-281 | A code block cut by an edge is balanced with its fences | block-editing | SwRS-EDIT-064 | editing | default |
| SwRS-BLOCK-282 | A table cut by an edge is copied as whole rows or as one cell | block-editing | SwRS-EDIT-065 | editing | default |
| SwRS-BLOCK-283 | A list item cut by an edge keeps its marker and a shifted indentation | block-editing | SwRS-EDIT-066 | editing | default |
| SwRS-BLOCK-284 | A heading cut by an edge keeps its marker or its underline | block-editing | SwRS-EDIT-067 | editing | default |
| SwRS-BLOCK-285 | A definition, an HTML block or a footnote cut by an edge is balanced | block-editing | SwRS-EDIT-068 | editing | default |
| SwRS-BLOCK-286 | An edge the alignment cannot place snaps to its whole element | block-editing | SwRS-EDIT-069 | editing | default |
| SwRS-BLOCK-287 | A mode other than read-write takes edit mode away from the page | block-editing | SwRS-EMBED-005 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-BLOCK-288 | The session flushes the typed text of its own page and reports whether it finished | block-editing | SwRS-EMBED-006 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-BLOCK-289 | Document undo and redo in the web host, one step per autosave | block-editing | SwRS-EMBED-007 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-BLOCK-290 | The block actions bar follows the pointer without a sibling hover rule | block-editing | SwRS-EDIT-070 | editing | default |
| SwRS-BLOCK-291 | An edit too big to save from the preview is refused with a message | block-editing | SwRS-EDIT-071 | editing | default |
| StRS-PALETTE-002 | A writer chooses which palette buttons are offered | palette-slash | StRS-EDIT-011 | editing | default |
| StRS-PALETTE-005 | While a writer edits a block, the palette stays in reach, appears softly and keeps the editor open | palette-slash | StRS-EDIT-012 | editing | default |
| StRS-PALETTE-007 | A writer inserts links, images, figures, tables, colours and emoji through pickers | palette-slash | StRS-EDIT-013 | editing | default |
| StRS-PALETTE-013 | A writer picks labels, documents, citations and code languages from host lists, with feedback | palette-slash | StRS-EDIT-014 | editing | default |
| StRS-PALETTE-015 | A writer runs any palette command from an accessible slash menu | palette-slash | StRS-EDIT-015 | editing | default |
| StRS-PALETTE-018 | A writer pastes screenshots and rich text safely as Markdown | palette-slash | StRS-EDIT-016 | editing | default |
| StRS-PALETTE-019 | A writer formats text with buttons and shortcuts | palette-slash | StRS-EDIT-017 | editing | default |
| StRS-PALETTE-020 | A writer inserts GitHub Flavored Markdown constructs | palette-slash | StRS-EDIT-018 | editing | default |
| StRS-PALETTE-021 | A writer inserts MyST constructs | palette-slash | StRS-EDIT-019 | editing | default |
| SwRS-PALETTE-001 | The palette mode decides the button sets, in registry order | palette-slash | SwRS-EDIT-072 | editing | default |
| SwRS-PALETTE-002 | Every edit bar button shows the slide-in tooltip | palette-slash | SwRS-EDIT-073 | editing | default |
| SwRS-PALETTE-003 | The Table of contents action inserts a [TOC] marker | palette-slash | SwRS-EDIT-074 | editing | default |
| SwRS-PALETTE-004 | Files dropped from the Explorer become links or images at the drop point | palette-slash | SwRS-EDIT-075 | editing | default |
| SwRS-PALETTE-017 | Cmd/Ctrl+Shift+M reaches the mode select and Escape or Enter returns to the text | palette-slash | SwRS-EDIT-076 | editing | default |
| SwRS-PALETTE-021 | The palette is a toolbar above the editor that sticks over a tall editor | palette-slash | SwRS-EDIT-077 | editing | default |
| SwRS-PALETTE-031 | Palette popovers open in the frame, one at a time, and Escape or typing closes them | palette-slash | SwRS-EDIT-078 | editing | default |
| SwRS-PALETTE-036 | Leaving the frame from a palette control saves once and a press keeps the text box focus | palette-slash | SwRS-EDIT-079 | editing | default |
| SwRS-PALETTE-039 | A palette action edits in one undo step or leaves the text unchanged and says why | palette-slash | SwRS-EDIT-080 | editing | default |
| SwRS-PALETTE-043 | The Heading list sets the heading level of the touched lines | palette-slash | SwRS-EDIT-081 | editing | default |
| SwRS-PALETTE-050 | Horizontal rule puts three dashes between blank lines | palette-slash | SwRS-EDIT-082 | editing | default |
| SwRS-PALETTE-054 | The Code block list wraps lines in a fence of a highlighted language | palette-slash | SwRS-EDIT-083 | editing | default |
| SwRS-PALETTE-058 | The Colour picker wraps the selection in a safe colour span | palette-slash | SwRS-EDIT-084 | editing | default |
| SwRS-PALETTE-069 | The Colour code button edits a colour code at the caret | palette-slash | SwRS-EDIT-085 | editing | default |
| SwRS-PALETTE-072 | The Emoji picker filters and inserts one pictograph | palette-slash | SwRS-EDIT-086 | editing | default |
| SwRS-PALETTE-078 | The Table button opens a 9 by 9 size grid and inserts a table of the chosen size | palette-slash | SwRS-EDIT-087 | editing | default |
| SwRS-PALETTE-083 | Cmd or Ctrl with B, I or K runs Bold, Italic or Link on the platform's command key | palette-slash | SwRS-EDIT-088 | editing | default |
| SwRS-PALETTE-089 | The Link button opens a labelled link panel prefilled from the selection | palette-slash | SwRS-EDIT-089 | editing | default |
| SwRS-PALETTE-092 | The link panel writes a safe inline Markdown link | palette-slash | SwRS-EDIT-090 | editing | default |
| SwRS-PALETTE-109 | The Image button inserts or replaces an image reference | palette-slash | SwRS-EDIT-091 | editing | default |
| SwRS-PALETTE-114 | Thread surrounds the block with thread markers and writes a thread block below it | palette-slash | SwRS-EDIT-092 | editing | default |
| SwRS-PALETTE-115 | Alert inserts a GitHub alert and offers its type list | palette-slash | SwRS-EDIT-093 | editing | default |
| SwRS-PALETTE-124 | Collapsible wraps the touched lines in a details element with a summary | palette-slash | SwRS-EDIT-094 | editing | default |
| SwRS-PALETTE-125 | Footnote adds a numbered reference and an empty definition at the end | palette-slash | SwRS-EDIT-095 | editing | default |
| SwRS-PALETTE-127 | Admonition wraps lines in a colon fence of a chosen type | palette-slash | SwRS-EDIT-096 | editing | default |
| SwRS-PALETTE-132 | Definition list makes the selection a term with a definition | palette-slash | SwRS-EDIT-097 | editing | default |
| SwRS-PALETTE-133 | Math wraps the selection in an inline, display or aligned equation | palette-slash | SwRS-EDIT-098 | editing | default |
| SwRS-PALETTE-136 | Label writes one label line above the block | palette-slash | SwRS-EDIT-099 | editing | default |
| SwRS-PALETTE-140 | Reference and Citation open a filterable list filled by the host | palette-slash | SwRS-EDIT-100 | editing | default |
| SwRS-PALETTE-147 | A chosen label is written as a ref role | palette-slash | SwRS-EDIT-101 | editing | default |
| SwRS-PALETTE-148 | Document link picks a Markdown file and writes a doc role | palette-slash | SwRS-EDIT-102 | editing | default |
| SwRS-PALETTE-149 | A chosen bibliography key is written as a cite role | palette-slash | SwRS-EDIT-103 | editing | default |
| SwRS-PALETTE-150 | Figure writes a figure directive for a picked image | palette-slash | SwRS-EDIT-104 | editing | default |
| SwRS-PALETTE-153 | The figure form edits the options of a figure and checks them | palette-slash | SwRS-EDIT-105 | editing | default |
| SwRS-PALETTE-160 | Apply rewrites the figure directive in one minimal edit | palette-slash | SwRS-EDIT-106 | editing | default |
| SwRS-PALETTE-178 | The host lists the label targets of the document | palette-slash | SwRS-EDIT-107 | editing | default |
| SwRS-PALETTE-183 | The host scans nearby bibliography files for citation keys within bounds | palette-slash | SwRS-EDIT-108 | editing | default |
| SwRS-PALETTE-192 | The host image picker answers a path relative to the document | palette-slash | SwRS-EDIT-109 | editing | default |
| SwRS-PALETTE-196 | The host saves a pasted image next to the document under a name it chooses | palette-slash | SwRS-EDIT-110 | editing | default |
| SwRS-PALETTE-203 | A pasted image is sent to the host and its name inserted on its own paragraph | palette-slash | SwRS-EDIT-111 | editing | default |
| SwRS-PALETTE-213 | Pasted rich text is converted by the host and replaces the selection in one step | palette-slash | SwRS-EDIT-112 | editing | default |
| SwRS-PALETTE-217 | Pasted HTML becomes the matching Markdown | palette-slash | SwRS-EDIT-113 | editing | default |
| SwRS-PALETTE-229 | Pasted HTML never brings active content | palette-slash | SwRS-EDIT-114 | editing | default |
| SwRS-PALETTE-232 | A slash opens the slash menu only where a command is meant | palette-slash | SwRS-EDIT-115 | editing | default |
| SwRS-PALETTE-238 | The slash menu lists the palette commands of the mode and scope | palette-slash | SwRS-EDIT-116 | editing | default |
| SwRS-PALETTE-240 | The slash query ranks matches and leaves loose matches to the text | palette-slash | SwRS-EDIT-117 | editing | default |
| SwRS-PALETTE-242 | Keys and clicks drive the slash menu and run the lit command | palette-slash | SwRS-EDIT-118 | editing | default |
| SwRS-PALETTE-252 | The slash menu is an announced listbox of text-only rows | palette-slash | SwRS-EDIT-119 | editing | default |
| SwRS-PALETTE-256 | The slash menu stays next to the caret inside the viewport | palette-slash | SwRS-EDIT-120 | editing | default |
| SwRS-PALETTE-263 | Slash commands have short alternative names | palette-slash | SwRS-EDIT-121 | editing | default |
| SwRS-PALETTE-264 | A pasted URL becomes a link, an autolink or an image in the block text box | palette-slash | SwRS-EDIT-122 | editing | default |
| SwRS-PALETTE-266 | Cmd or Ctrl with the slash key toggles a plain HTML comment on the touched lines | palette-slash | SwRS-EDIT-123 | editing | default |
| SwRS-PALETTE-269 | Caret on an alert or admonition type lists the types | palette-slash | SwRS-EDIT-124 | editing | default |
| SwRS-PALETTE-270 | Card form inserts a MyST card | palette-slash | SwRS-EDIT-125 | editing | default |
| SwRS-PALETTE-271 | Grid form inserts a MyST grid of cards | palette-slash | SwRS-EDIT-126 | editing | default |
| SwRS-PALETTE-272 | The Code-block button edits a MyST code-block directive in a form | palette-slash | SwRS-EDIT-127 | editing | default |
| SwRS-PALETTE-275 | Every syntax the preview renders can be inserted from the slash menu | palette-slash | SwRS-EDIT-128 | editing | default |
| SwRS-PALETTE-276 | Inline marker buttons toggle their markers around the selection | palette-slash | SwRS-EDIT-129 | editing | default |
| SwRS-PALETTE-277 | Line-prefix buttons toggle their prefix on the touched lines | palette-slash | SwRS-EDIT-130 | editing | default |
| SwRS-PALETTE-278 | Starter blocks insert a chart, a diagram or content tabs | palette-slash | SwRS-EDIT-131 | editing | default |
| SwRS-PALETTE-279 | The page does not follow an editor scroll caused by an edit | palette-slash | SwRS-EDIT-132 | editing | default |
| SwRS-PALETTE-280 | The Horizontal rule button is drawn as three dashes | palette-slash | SwRS-EDIT-133 | editing | default |
| StRS-TABLE-001 | A writer edits a table cell in place and never loses the text | table-editing | StRS-TABLE-001 | tables | default |
| StRS-TABLE-002 | A table row or column moves by its handle in edit mode | table-editing | StRS-TABLE-002 | tables | default |
| StRS-TABLE-006 | Tab, arrows and editing keys work in a table cell | table-editing | StRS-TABLE-003 | tables | default |
| StRS-TABLE-008 | A table bar locates the writer and edits rows and columns | table-editing | StRS-TABLE-004 | tables | default |
| StRS-TABLE-013 | A writer converts a table between pipe, list-table and HTML forms | table-editing | StRS-TABLE-005 | tables | default |
| StRS-TABLE-014 | A table edit changes only the lines it touches | table-editing | StRS-TABLE-006 | tables | default |
| StRS-TABLE-015 | A writer formats the text of a table cell | table-editing | StRS-TABLE-007 | tables | default |
| StRS-TABLE-016 | A writer inserts and shapes a table from the palette | table-editing | StRS-TABLE-008 | tables | default |
| SwRS-TABLE-001 | A click on a pipe table cell opens a cell editor in place | table-editing | SwRS-TABLE-001 | tables | default |
| SwRS-TABLE-002 | Table row handle reorders body rows in edit mode | table-editing | SwRS-TABLE-002 | tables | default |
| SwRS-TABLE-006 | The cell text box wraps and fits its text in the block editor font | table-editing | SwRS-TABLE-003 | tables | default |
| SwRS-TABLE-007 | Table column handle reorders columns in edit mode | table-editing | SwRS-TABLE-004 | tables | default |
| SwRS-TABLE-013 | A cell edit saves the whole table and moves between cells without reopening | table-editing | SwRS-TABLE-005 | tables | default |
| SwRS-TABLE-018 | Enter, Done, leaving the cell or a click elsewhere commits the cell | table-editing | SwRS-TABLE-006 | tables | default |
| SwRS-TABLE-025 | Escape cancels the open cell edit only, except during a composition | table-editing | SwRS-TABLE-007 | tables | default |
| SwRS-TABLE-034 | A host refusal is shown in the cell and keeps the typed text | table-editing | SwRS-TABLE-008 | tables | default |
| SwRS-TABLE-048 | A labelled table bar above the table tells the position and holds the buttons | table-editing | SwRS-TABLE-009 | tables | default |
| SwRS-TABLE-055 | Row and column buttons add and remove rows and columns | table-editing | SwRS-TABLE-010 | tables | default |
| SwRS-TABLE-064 | The table bar rides down with a tall table and stays visible | table-editing | SwRS-TABLE-011 | tables | default |
| SwRS-TABLE-085 | The table bar's cell group formats the cell text | table-editing | SwRS-TABLE-012 | tables | default |
| SwRS-TABLE-091 | Pipes in cell text are escaped and line breaks become spaces | table-editing | SwRS-TABLE-013 | tables | default |
| SwRS-TABLE-094 | Editing one cell changes exactly one line of the source | table-editing | SwRS-TABLE-014 | tables | default |
| SwRS-TABLE-106 | The Table action inserts a pipe table of the chosen size on its own lines | table-editing | SwRS-TABLE-015 | tables | default |
| SwRS-TABLE-111 | Column alignment sets the colons of the caret's column | table-editing | SwRS-TABLE-016 | tables | default |
| SwRS-TABLE-115 | Table with caption wraps the table at the caret in a table directive | table-editing | SwRS-TABLE-017 | tables | default |
| SwRS-TABLE-117 | HTML table converts or inserts an HTML table | table-editing | SwRS-TABLE-018 | tables | default |
| SwRS-TABLE-119 | An outside change of the table under an open cell editor closes the editor and shows the buffer | table-editing | SwRS-TABLE-019 | tables | default |
| SwRS-TABLE-120 | A spreadsheet paste into a table cell fills the cells from that cell | table-editing | SwRS-TABLE-020 | tables | default |
| SwRS-TABLE-121 | A pipe table inside a quote or an admonition is edited cell by cell, its container prefix kept | table-editing | SwRS-TABLE-021 | tables | default |
| SwRS-TABLE-122 | A table converts between pipe, list-table and HTML forms without loss, or is refused with a reason | table-editing | SwRS-TABLE-022 | tables | default |
| SwRS-TABLE-123 | Tab and the arrow keys move between table cells | table-editing | SwRS-TABLE-023 | tables | default |
| SwRS-TABLE-124 | Tab in the last cell adds a row and shows the hint | table-editing | SwRS-TABLE-024 | tables | default |
| SwRS-TABLE-125 | The cell left shows its typed text rendered | table-editing | SwRS-TABLE-025 | tables | default |
| SwRS-TABLE-126 | The cell editor is revealed in the table's scroll box | table-editing | SwRS-TABLE-026 | tables | default |
| SwRS-TABLE-127 | A content patch keeps the move handles of the tables it kept | table-editing | SwRS-TABLE-027 | tables | default |
| StRS-REVIEW-001 | A reviewer reads review threads on the text, and unplaceable ones are kept | review-annotations | StRS-REVIEW-001 | review | default |
| StRS-REVIEW-003 | A reviewer comments, replies, resolves and deletes, and no comment is lost | review-annotations | StRS-REVIEW-002 | review | default |
| StRS-REVIEW-008 | Review threads follow edits and renames of the document | review-annotations | StRS-REVIEW-003 | review | default |
| StRS-REVIEW-012 | A writer sees HTML comments and TODO notes as chips and toggles them | review-annotations | StRS-REVIEW-004 | review | default |
| StRS-REVIEW-015 | A writer keeps a discussion in the Markdown source and answers it from the preview | review-annotations | StRS-REVIEW-005 | review | default |
| StRS-REVIEW-017 | A writer sees which blocks changed since the last commit | review-annotations | StRS-REVIEW-006 | review | default |
| StRS-REVIEW-018 | A writer compares each changed block with its last-commit version side by side | review-annotations | StRS-REVIEW-007 | review | default |
| StRS-REVIEW-019 | A writer reviews a Markdown document with an agent through its comments | review-annotations | StRS-REVIEW-008 | review | default |
| SwRS-REVIEW-001 | The review comments file next to a document holds its threads as data | review-annotations | SwRS-REVIEW-001 | review | default |
| SwRS-REVIEW-002 | Comment thread text stays readable on every theme | review-annotations | SwRS-REVIEW-002 | review | default |
| SwRS-REVIEW-003 | Edit mode titles an open comment with its literal tag | review-annotations | SwRS-REVIEW-003 | review | default |
| SwRS-REVIEW-004 | A review comments file with any problem or over its limits is ignored with one warning | review-annotations | SwRS-REVIEW-004 | review | default |
| SwRS-REVIEW-006 | The host posts the baseline rendering while the side-by-side diff is on and takes only a well-formed switch message | review-annotations | SwRS-REVIEW-005 | review | default |
| SwRS-REVIEW-008 | The Side-by-side button switches the diff and is disabled in edit mode | review-annotations | SwRS-REVIEW-006 | review | default |
| SwRS-REVIEW-009 | A changed block shows as a side-by-side diff with its word marks, cut by line hunks, and a malformed baseline message is dropped | review-annotations | SwRS-REVIEW-007 | review | default |
| SwRS-REVIEW-012 | The host posts the review threads of the document and of its comments file and follows their changes | review-annotations | SwRS-REVIEW-008 | review | default |
| SwRS-REVIEW-017 | The quote of a thread is highlighted once in its block, also over a line break of the source | review-annotations | SwRS-REVIEW-009 | review | default |
| SwRS-REVIEW-021 | A highlight, badge or orphan entry opens the thread popover | review-annotations | SwRS-REVIEW-010 | review | default |
| SwRS-REVIEW-028 | Threads that cannot be placed are listed in the Orphaned comments box | review-annotations | SwRS-REVIEW-011 | review | default |
| SwRS-REVIEW-038 | Selected body text offers a Comment button and a keyboard shortcut | review-annotations | SwRS-REVIEW-012 | review | default |
| SwRS-REVIEW-044 | A comment editor sends its text on Save or Cmd+Enter and keeps it until the host accepts it | review-annotations | SwRS-REVIEW-013 | review | default |
| SwRS-REVIEW-049 | A new comment carries the selected passage as the page reads it | review-annotations | SwRS-REVIEW-014 | review | default |
| SwRS-REVIEW-054 | The host writes a new comment into the document, runs changes of the comments file one after another and drops a malformed create message | review-annotations | SwRS-REVIEW-015 | review | default |
| SwRS-REVIEW-065 | A comment carries the configured, Git or system author name | review-annotations | SwRS-REVIEW-016 | review | default |
| SwRS-REVIEW-074 | Reply, resolve, reopen and delete of a comments-file thread change that thread only, and a malformed message changes nothing | review-annotations | SwRS-REVIEW-017 | review | default |
| SwRS-REVIEW-086 | Resolve, Reopen and a confirmed Delete wait for the host, one action at a time | review-annotations | SwRS-REVIEW-018 | review | default |
| SwRS-REVIEW-094 | Edits move the stored lines of a thread in memory and write nothing to its file | review-annotations | SwRS-REVIEW-019 | review | default |
| SwRS-REVIEW-100 | A thread follows its quote in the plain text, narrowed by its context, or is orphaned and keeps its lines | review-annotations | SwRS-REVIEW-020 | review | default |
| SwRS-REVIEW-107 | A slightly changed quote is followed by a bounded fuzzy search | review-annotations | SwRS-REVIEW-021 | review | default |
| SwRS-REVIEW-119 | A comments file is never written when the document is saved | review-annotations | SwRS-REVIEW-022 | review | default |
| SwRS-REVIEW-125 | A renamed document takes its review comments file along | review-annotations | SwRS-REVIEW-023 | review | default |
| SwRS-REVIEW-133 | HTML comments show as gray chips carried as data | review-annotations | SwRS-REVIEW-024 | review | default |
| SwRS-REVIEW-139 | TODO words and TODO comments show as green chips | review-annotations | SwRS-REVIEW-025 | review | default |
| SwRS-REVIEW-143 | A click or Enter on a chip toggles its comment box | review-annotations | SwRS-REVIEW-026 | review | default |
| SwRS-REVIEW-152 | The showComments setting and the Comments button hide and show every review mark, and a message of another render changes nothing | review-annotations | SwRS-REVIEW-027 | review | default |
| SwRS-REVIEW-160 | The TODO action wraps or unwraps the touched lines in TODO comments | review-annotations | SwRS-REVIEW-028 | review | default |
| SwRS-REVIEW-167 | An inline THREAD comment shows as a thread chip with its messages | review-annotations | SwRS-REVIEW-029 | review | default |
| SwRS-REVIEW-171 | An open inline thread offers Reply and Delete thread | review-annotations | SwRS-REVIEW-030 | review | default |
| SwRS-REVIEW-186 | The host appends a valid reply inside the thread comment under the author | review-annotations | SwRS-REVIEW-031 | review | default |
| SwRS-REVIEW-192 | Deleting an inline thread removes whole lines, and a malformed delete message changes nothing | review-annotations | SwRS-REVIEW-032 | review | default |
| SwRS-REVIEW-195 | The host posts the lines that differ from the last commit, read from Git for small files | review-annotations | SwRS-REVIEW-033 | review | default |
| SwRS-REVIEW-207 | Changed blocks get a thin change bar that moves nothing, and malformed ranges are ignored | review-annotations | SwRS-REVIEW-034 | review | default |
| SwRS-REVIEW-214 | The Diff button and the showIncomingChanges setting hide the change bars | review-annotations | SwRS-REVIEW-035 | review | default |
| SwRS-REVIEW-215 | Changed or added front matter fields get their own change bar | review-annotations | SwRS-REVIEW-036 | review | default |
| SwRS-REVIEW-217 | The comment editors stay inside the window and follow their text | review-annotations | SwRS-REVIEW-037 | review | default |
| SwRS-REVIEW-218 | Escape or a press outside closes a comment editor and asks before dropping a draft | review-annotations | SwRS-REVIEW-038 | review | default |
| SwRS-REVIEW-219 | An orphaned thread whose quote returns is placed again | review-annotations | SwRS-REVIEW-039 | review | default |
| SwRS-REVIEW-220 | A change bar shows the changed lines in a tooltip while the pointer is over it | review-annotations | SwRS-REVIEW-040 | review | default |
| SwRS-REVIEW-221 | A span of removed lines gets a red marker with a tooltip between the blocks around it | review-annotations | SwRS-REVIEW-041 | review | default |
| SwRS-REVIEW-222 | A click on a change bar or removed-lines marker opens the side-by-side diff of that block only | review-annotations | SwRS-REVIEW-042 | review | default |
| SwRS-REVIEW-223 | Saving one comment restyles few elements of a large document | review-annotations | SwRS-REVIEW-043 | review | default |
| SwRS-REVIEW-224 | A posted thread list changes only the elements of the threads that differ | review-annotations | SwRS-REVIEW-044 | review | default |
| SwRS-REVIEW-225 | Review threads in a Markdown source are read from markers and a thread block | review-annotations | SwRS-REVIEW-045 | review | default |
| SwRS-REVIEW-226 | A new thread is written around its passage without changing the rendered page | review-annotations | SwRS-REVIEW-046 | review | default |
| SwRS-REVIEW-227 | A thread of the document is posted anchored or orphaned with its reason | review-annotations | SwRS-REVIEW-047 | review | default |
| SwRS-REVIEW-228 | A comment action edits the open document as one undo step and writes no file | review-annotations | SwRS-REVIEW-048 | review | default |
| SwRS-REVIEW-229 | A thread of a comments file moves into the document on its first reply or state change | review-annotations | SwRS-REVIEW-049 | review | default |
| SwRS-REVIEW-230 | With review comments turned off no review comment is created or changed | review-annotations | SwRS-REVIEW-050 | review | default |
| SwRS-REVIEW-231 | Selection and comment creation on a large document stay under their maximums | review-annotations | SwRS-REVIEW-051 | review | default |
| SwRS-REVIEW-232 | The watcher reports a quiet change with its diff against what it last reported | review-annotations | SwRS-REVIEW-052 | review | default |
| SwRS-REVIEW-233 | The comment CLI lists a thread with its code or picture target and replies in the format Studio reads, leaving it open | review-annotations | SwRS-REVIEW-053 | review | default |
| SwRS-REVIEW-234 | The review skill declares its two forms and stays self-contained | review-annotations | SwRS-REVIEW-054 | review | default |
| SwRS-REVIEW-235 | A start marker written before a heading is moved after its # marks when the document is saved | review-annotations | SwRS-REVIEW-055 | review | default |
| SwRS-REVIEW-236 | A document with no comparison with its last commit says so while the side-by-side diff is on | review-annotations | SwRS-REVIEW-056 | review | default |
| SwRS-REVIEW-237 | A thread block targets a passage of a code block with a target element | review-annotations | SwRS-REVIEW-057 | review | default |
| SwRS-REVIEW-238 | A code target is found again at its stored start, else at the nearest occurrence | review-annotations | SwRS-REVIEW-058 | review | default |
| SwRS-REVIEW-239 | The passage of a code target is highlighted and opens its thread | review-annotations | SwRS-REVIEW-059 | review | default |
| SwRS-REVIEW-240 | A thread whose code target is not found badges its code block and says so | review-annotations | SwRS-REVIEW-060 | review | default |
| SwRS-REVIEW-241 | Grips at both ends of a code target's highlight drag its ends | review-annotations | SwRS-REVIEW-061 | review | default |
| SwRS-REVIEW-242 | Set target gives a thread the selected code passage | review-annotations | SwRS-REVIEW-062 | review | default |
| SwRS-REVIEW-243 | A retarget message is validated and handled whatever revision it names | review-annotations | SwRS-REVIEW-063 | review | default |
| SwRS-REVIEW-244 | The host writes a new code target into the thread block alone | review-annotations | SwRS-REVIEW-064 | review | default |
| SwRS-REVIEW-245 | A thread block names the frames of a picture in a target element | review-annotations | SwRS-REVIEW-065 | review | default |
| SwRS-REVIEW-246 | Images and inline SVG pictures take frames, diagrams and broken pictures do not | review-annotations | SwRS-REVIEW-066 | review | default |
| SwRS-REVIEW-247 | Frames are stored in the pixels of the picture itself | review-annotations | SwRS-REVIEW-067 | review | default |
| SwRS-REVIEW-248 | A picture target is found by its rank and its address between the markers | review-annotations | SwRS-REVIEW-068 | review | default |
| SwRS-REVIEW-249 | A drag on a picture draws frames and saves a comment on them | review-annotations | SwRS-REVIEW-069 | review | default |
| SwRS-REVIEW-250 | The frames of a thread are drawn over its picture | review-annotations | SwRS-REVIEW-070 | review | default |
| SwRS-REVIEW-251 | A framed picture that is no longer there is told, not lost | review-annotations | SwRS-REVIEW-071 | review | default |
| SwRS-REVIEW-252 | Change the frames of an image comment | review-annotations | SwRS-REVIEW-072 | review | default |
| SwRS-REVIEW-253 | Remove a frame of an image comment | review-annotations | SwRS-REVIEW-073 | review | default |
| SwRS-REVIEW-254 | Draw frames on an existing thread | review-annotations | SwRS-REVIEW-074 | review | default |
| SwRS-REVIEW-255 | Write the new image target of a thread | review-annotations | SwRS-REVIEW-075 | review | default |
| SwRS-REVIEW-256 | The web host never reads review threads and names the comment author | review-annotations | SwRS-EMBED-008 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-REVIEW-257 | A comment action whose change is thread-only updates the shown page without a render | review-annotations | SwRS-REVIEW-076 | review | default |
| StRS-LIFE-001 | A writer opens previews beside the editor or as tabs, beside the built-in preview | lifecycle-sync | StRS-WORK-001 | workspace | default |
| StRS-LIFE-003 | The side preview follows the active file and refreshes on demand | lifecycle-sync | StRS-WORK-002 | workspace | default |
| StRS-LIFE-005 | The preview updates in place as the text and its dependencies change | lifecycle-sync | StRS-WORK-003 | workspace | default |
| StRS-LIFE-007 | The reader knows the render state and why a preview has no source | lifecycle-sync | StRS-WORK-004 | workspace | default |
| StRS-LIFE-010 | The panes scroll together and the reading position survives updates | lifecycle-sync | StRS-WORK-005 | workspace | default |
| StRS-LIFE-014 | Previews come back after a reload, and each document keeps its reading place and view choices | lifecycle-sync | StRS-WORK-006 | workspace | default |
| StRS-LIFE-021 | The settings editor lists the Studio settings in clear groups | lifecycle-sync | StRS-WORK-007 | workspace | default |
| StRS-LIFE-022 | Closing a preview or a folder leaves nothing behind | lifecycle-sync | StRS-WORK-008 | workspace | default |
| StRS-LIFE-023 | A reader sees the line of a jump marked in the side preview, opens Studio at a line, and gets the raw text on request | lifecycle-sync | StRS-WORK-009 | workspace | default |
| StRS-LIFE-024 | A writer splits a Studio tab into source and Studio, and both panes follow the next Markdown document | lifecycle-sync | StRS-WORK-010 | workspace | default |
| StRS-LIFE-025 | Embed the Studio in a web application | lifecycle-sync | StRS-EMBED-001 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-001 | The extension activates only on its own entry points | lifecycle-sync | SwRS-WORK-001 | workspace | default |
| SwRS-LIFE-002 | A background failure is logged to the extension output channel | lifecycle-sync | SwRS-WORK-002 | workspace | default |
| SwRS-LIFE-003 | Open Preview to Side opens or reveals a side preview | lifecycle-sync | SwRS-WORK-003 | workspace | default |
| SwRS-LIFE-004 | A long render never blocks the text editor, and a render that a newer edit supersedes stops | lifecycle-sync | SwRS-WORK-004 | workspace | default |
| SwRS-LIFE-018 | The Open With editor shows its own Markdown file | lifecycle-sync | SwRS-WORK-005 | workspace | default |
| SwRS-LIFE-024 | The panel title names the document and whether it follows | lifecycle-sync | SwRS-WORK-006 | workspace | default |
| SwRS-LIFE-026 | The side preview follows the active Markdown editor | lifecycle-sync | SwRS-WORK-007 | workspace | default |
| SwRS-LIFE-032 | Refresh Preview renders the shown document again | lifecycle-sync | SwRS-WORK-008 | workspace | default |
| SwRS-LIFE-038 | Each preview has its own state and only the newest follows | lifecycle-sync | SwRS-WORK-009 | workspace | default |
| SwRS-LIFE-039 | Typing renders the new text after a short pause, without writing files | lifecycle-sync | SwRS-WORK-010 | workspace | default |
| SwRS-LIFE-044 | Changes to files and settings the render depends on render again | lifecycle-sync | SwRS-WORK-011 | workspace | default |
| SwRS-LIFE-049 | The status names the render state and shows pending, failed and recovered notices | lifecycle-sync | SwRS-WORK-012 | workspace | default |
| SwRS-LIFE-059 | The status region is a polite live region of plain text | lifecycle-sync | SwRS-WORK-013 | workspace | default |
| SwRS-LIFE-062 | A preview without a source says why and recovers when it returns | lifecycle-sync | SwRS-WORK-014 | workspace | default |
| SwRS-LIFE-069 | A render of the loaded document updates the page in place | lifecycle-sync | SwRS-WORK-015 | workspace | default |
| SwRS-LIFE-071 | A render that cannot patch loads a new page document | lifecycle-sync | SwRS-WORK-016 | workspace | default |
| SwRS-LIFE-094 | Blocks changed by another tool glow briefly | lifecycle-sync | SwRS-WORK-017 | workspace | default |
| SwRS-LIFE-100 | Scrolling the text editor scrolls the preview to the same line | lifecycle-sync | SwRS-WORK-018 | workspace | default |
| SwRS-LIFE-108 | Scrolling or clicking the preview reveals the source line | lifecycle-sync | SwRS-WORK-019 | workspace | default |
| SwRS-LIFE-119 | Both panes share one reading anchor that survives updates | lifecycle-sync | SwRS-WORK-020 | workspace | default |
| SwRS-LIFE-125 | The reading state of recent documents is saved within bounds | lifecycle-sync | SwRS-WORK-021 | workspace | default |
| SwRS-LIFE-127 | A restored panel reopens its document or explains why it cannot | lifecycle-sync | SwRS-WORK-022 | workspace | default |
| SwRS-LIFE-143 | Closing a preview or folder leaves nothing behind | lifecycle-sync | SwRS-WORK-023 | workspace | default |
| SwRS-LIFE-149 | The Studio runs beside the built-in Markdown preview | lifecycle-sync | SwRS-WORK-024 | workspace | default |
| SwRS-LIFE-151 | A side preview locks its editor group | lifecycle-sync | SwRS-WORK-025 | workspace | default |
| SwRS-LIFE-156 | The settings editor lists the Studio settings in titled groups | lifecycle-sync | SwRS-WORK-026 | workspace | default |
| SwRS-LIFE-169 | A view choice made on the page is stored for the workspace | lifecycle-sync | SwRS-WORK-027 | workspace | default |
| SwRS-LIFE-170 | A new page starts each view choice from the panel, stored or default value | lifecycle-sync | SwRS-WORK-028 | workspace | default |
| SwRS-LIFE-172 | A document opens in preview mode and E switches to edit mode | lifecycle-sync | SwRS-WORK-029 | workspace | default |
| SwRS-LIFE-173 | Save key saves the previewed document | lifecycle-sync | SwRS-WORK-030 | workspace | default |
| SwRS-LIFE-176 | Feature introductions show once and can be shown again | lifecycle-sync | SwRS-WORK-031 | workspace | default |
| SwRS-LIFE-177 | Open as Text replaces a Studio tab by the text editor of the same file | lifecycle-sync | SwRS-WORK-032 | workspace | default |
| SwRS-LIFE-178 | The page marks a requested line with an arrow and a band at the line's place | lifecycle-sync | SwRS-WORK-033 | workspace | default |
| SwRS-LIFE-179 | The line marker stays through scrolls and layout changes and goes on a pointer press, an edit or a new line | lifecycle-sync | SwRS-WORK-034 | workspace | default |
| SwRS-LIFE-180 | The line marker in edit mode covers no handle or action and opens no editor | lifecycle-sync | SwRS-WORK-035 | workspace | default |
| SwRS-LIFE-181 | A requested line reaches the page once it is ready and wins over the restored reading place | lifecycle-sync | SwRS-WORK-036 | workspace | default |
| SwRS-LIFE-186 | The host tells a jump from a cursor move | lifecycle-sync | SwRS-WORK-037 | workspace | default |
| SwRS-LIFE-187 | The side preview that follows the editor marks the line of a jump | lifecycle-sync | SwRS-WORK-038 | workspace | default |
| SwRS-LIFE-188 | The side preview's scroll on a jump follows the anchor setting | lifecycle-sync | SwRS-WORK-039 | workspace | default |
| SwRS-LIFE-189 | The line marker of the side preview goes on an edit of the document or a switch of file | lifecycle-sync | SwRS-WORK-040 | workspace | default |
| SwRS-LIFE-190 | A cursor move never marks the side preview | lifecycle-sync | SwRS-WORK-041 | workspace | default |
| SwRS-LIFE-191 | Links and Back and Next followed in the side preview mark their target line | lifecycle-sync | SwRS-WORK-042 | workspace | default |
| SwRS-LIFE-192 | The line marker marks the table row of the line | lifecycle-sync | SwRS-WORK-043 | workspace | default |
| SwRS-LIFE-193 | The line marker shows the hidden tabs that hold the line and marks its exact line | lifecycle-sync | SwRS-WORK-044 | workspace | default |
| SwRS-LIFE-194 | The line marker marks the front matter property row of the line | lifecycle-sync | SwRS-WORK-045 | workspace | default |
| SwRS-LIFE-195 | The editor association of Markdown files is restored once from the retired Studio setting | lifecycle-sync | SwRS-WORK-046 | workspace | default |
| SwRS-LIFE-196 | A link, Back or Next from a Studio tab opens the target at its line or anchor | lifecycle-sync | SwRS-WORK-047 | workspace | default |
| SwRS-LIFE-197 | The history of a link followed from a Studio tab | lifecycle-sync | SwRS-WORK-048 | workspace | default |
| SwRS-LIFE-198 | Open in Studio at This Line opens a Studio tab at the caret's line and keeps the text tab | lifecycle-sync | SwRS-WORK-049 | workspace | default |
| SwRS-LIFE-199 | Splitting a Studio tab makes a source and Studio pair | lifecycle-sync | SwRS-WORK-050 | workspace | default |
| SwRS-LIFE-200 | The linked pair follows any Markdown document that becomes active in either pane | lifecycle-sync | SwRS-WORK-051 | workspace | default |
| SwRS-LIFE-201 | The Anchor button of the Studio pane links scrolling and document following | lifecycle-sync | SwRS-WORK-052 | workspace | default |
| SwRS-LIFE-202 | The source and Studio pair is restored after a window reload | lifecycle-sync | SwRS-WORK-053 | workspace | default |
| SwRS-LIFE-203 | The source and Studio pair ends when a group closes or a pane loses its role | lifecycle-sync | SwRS-WORK-054 | workspace | default |
| SwRS-LIFE-204 | createStudio shows the given text, loads nothing before the call and reports each change | lifecycle-sync | SwRS-EMBED-009 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-205 | setText replaces the text, or asks first when an open edit would be lost | lifecycle-sync | SwRS-EMBED-010 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-206 | refresh, theme and mode changes of a running Studio reach the page | lifecycle-sync | SwRS-EMBED-011 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-207 | dispose reports the last text and ends, or fails and keeps the Studio | lifecycle-sync | SwRS-EMBED-012 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-208 | A file or URL the page opens is handed to the application | lifecycle-sync | SwRS-EMBED-013 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-209 | Preferences are kept in the browser storage, or in memory when it refuses | lifecycle-sync | SwRS-EMBED-014 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-210 | A key the Studio does not handle is handed back, and the save key writes first | lifecycle-sync | SwRS-EMBED-015 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-211 | One render worker is shared by every Studio of the window | lifecycle-sync | SwRS-EMBED-016 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-212 | The package loads only a thin entry before the first createStudio | lifecycle-sync | SwRS-EMBED-017 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-213 | Each engine is a chunk of its own, loaded on need and shared by instances | lifecycle-sync | SwRS-EMBED-018 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-214 | The package loads no file by URL | lifecycle-sync | SwRS-EMBED-019 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-215 | The package works under the desktop application's content policy with no CORS | lifecycle-sync | SwRS-EMBED-020 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-LIFE-216 | The package name and version follow the extension | lifecycle-sync | SwRS-DELIV-027 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-LIFE-217 | A changed API snapshot needs an Embedding API section in the notes of an untagged version | lifecycle-sync | SwRS-DELIV-028 | delivery | named move: a project requirement (release, CI, checks) is in delivery, never in a product scope |
| SwRS-LIFE-218 | A preview watches the folders of what its render reads, never a whole tree | lifecycle-sync | SwRS-WORK-055 | workspace | default |
| StRS-TRUST-001 | A document opens editable whatever the trust, with narrow reads outside a trusted folder | trust-security | StRS-TRUST-001 | trust | default |
| StRS-TRUST-004 | Local files load only from the allowed folders | trust-security | StRS-TRUST-002 | trust | default |
| StRS-TRUST-006 | The preview runs no foreign code and unsafe HTML is made inert | trust-security | StRS-TRUST-003 | trust | default |
| StRS-TRUST-009 | What the page and the host exchange is checked and never applied to another version | trust-security | StRS-TRUST-004 | trust | default |
| StRS-TRUST-012 | Visible text and the icon speak of the product | trust-security | StRS-TRUST-005 | trust | default |
| StRS-TRUST-014 | The extension is built from pinned dependencies and ships what it loads | trust-security | StRS-TRUST-006 | trust | default |
| StRS-TRUST-015 | The extension collects no data and makes no network call of its own | trust-security | StRS-TRUST-007 | trust | default |
| SwRS-TRUST-001 | A document is editable whatever the trust; only its reads are restricted | trust-security | SwRS-TRUST-001 | trust | default |
| SwRS-TRUST-002 | A preview with restricted reads reads includes and resources from the folder of its document only, and no home folder or dot-directory | trust-security | SwRS-TRUST-002 | trust | default |
| SwRS-TRUST-005 | The host handles the page messages of every preview, whatever the trust | trust-security | SwRS-TRUST-003 | trust | default |
| SwRS-TRUST-007 | A page loads local files only from its resource roots | trust-security | SwRS-TRUST-004 | trust | default |
| SwRS-TRUST-011 | No script of a document reaches the preview | trust-security | SwRS-TRUST-005 | trust | default |
| SwRS-TRUST-012 | Every page carries a deny-by-default content security policy | trust-security | SwRS-TRUST-006 | trust | default |
| SwRS-TRUST-022 | Each page gets a fresh nonce that every extension script and style carries | trust-security | SwRS-TRUST-007 | trust | default |
| SwRS-TRUST-025 | A resource reference resolves only to an existing file inside a root | trust-security | SwRS-TRUST-008 | trust | default |
| SwRS-TRUST-036 | The sanitizer removes active content and keeps the rest | trust-security | SwRS-TRUST-009 | trust | default |
| SwRS-TRUST-042 | The sanitizer rewrites links and records each removal | trust-security | SwRS-TRUST-010 | trust | default |
| SwRS-TRUST-052 | Every page message has a registered type and a valid envelope before any handler runs | trust-security | SwRS-TRUST-011 | trust | default |
| SwRS-TRUST-059 | The page accepts only registered host messages addressed to its render | trust-security | SwRS-TRUST-012 | trust | default |
| SwRS-TRUST-065 | A page message is matched to the shown render or document by the gate of its type | trust-security | SwRS-TRUST-013 | trust | default |
| SwRS-TRUST-070 | Visible text speaks of the product, not of its build tool | trust-security | SwRS-TRUST-014 | trust | default |
| SwRS-TRUST-074 | The package declares its 256 pixel PNG icon | trust-security | SwRS-DELIV-029 | delivery | named move: packaging of the VSIX is a project requirement, kept apart from the sanitizer, CSP and resource policy |
| SwRS-TRUST-075 | The extension is built from pinned, official dependencies | trust-security | SwRS-DELIV-030 | delivery | named move: packaging of the VSIX is a project requirement, kept apart from the sanitizer, CSP and resource policy |
| SwRS-TRUST-086 | The warning banner close message has a bounded key | trust-security | SwRS-TRUST-015 | trust | default |
| SwRS-TRUST-090 | Every page request is answered once by its id and result type, or ends with a readable error | trust-security | SwRS-TRUST-016 | trust | default |
| SwRS-TRUST-091 | A restricted-reads preview shows the images of its folders | trust-security | SwRS-TRUST-017 | trust | default |
| SwRS-TRUST-092 | The package keeps the built-in engine bundle in the VSIX | trust-security | SwRS-DELIV-031 | delivery | named move: packaging of the VSIX is a project requirement, kept apart from the sanitizer, CSP and resource policy |
| SwRS-TRUST-093 | The package step refuses a VSIX that holds a secret | trust-security | SwRS-DELIV-032 | delivery | named move: packaging of the VSIX is a project requirement, kept apart from the sanitizer, CSP and resource policy |
| SwRS-TRUST-094 | The security scan runs the pinned gitleaks on the committed files and the packaged extension | trust-security | SwRS-DELIV-033 | delivery | named move: packaging of the VSIX is a project requirement, kept apart from the sanitizer, CSP and resource policy |
| SwRS-TRUST-095 | The package step refuses a VSIX entry that is not on the allowlist | trust-security | SwRS-DELIV-034 | delivery | named move: packaging of the VSIX is a project requirement, kept apart from the sanitizer, CSP and resource policy |
| SwRS-TRUST-096 | A standalone page holds all it runs as inline text under its own policy | trust-security | SwRS-TRUST-018 | trust | default |
| SwRS-TRUST-097 | A framed page talks to its parent frame only | trust-security | SwRS-TRUST-019 | trust | default |
| SwRS-TRUST-098 | The session refuses, per mode, the page messages that would change the document | trust-security | SwRS-EMBED-021 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-TRUST-099 | Notices, confirmations, pickers, keys and image failures travel as checked messages | trust-security | SwRS-EMBED-022 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-TRUST-100 | The web host asks the application only for files under its root, and never writes | trust-security | SwRS-EMBED-023 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-TRUST-101 | The embedded page is a sandboxed frame whose policy lists the image origins and no self | trust-security | SwRS-EMBED-024 | embed | named move: part of the Studio embedded in a web application: the host contract and what it shows |
| SwRS-TRUST-102 | A repository's settings cannot turn on the Java engine, pick its program or widen the link roots | trust-security | SwRS-TRUST-020 | trust | default |
| SwRS-TRUST-103 | The code the extension ships outside the preview page loads no network module and calls no network API | trust-security | SwRS-TRUST-021 | trust | default |
| SwRS-TRUST-104 | A document sanitized in chunks gives the same page as the same document sanitized whole | trust-security | SwRS-TRUST-022 | trust | default |

## Scenarios of the split requirements

| Old id | Old scenario | New id | New scenario |
| --- | --- | --- | --- |
| StRS-CODE-001 | S1 | StRS-GFM-001 | S1 |
| StRS-CODE-001 | S2 | StRS-GFM-001 | S2 |
| SwRS-CODE-039 | S1 | SwRS-PREVIEW-015 | S1 |
| SwRS-CODE-039 | S2 | SwRS-PREVIEW-015 | S2 |
| SwRS-CODE-039 | S3 | SwRS-PREVIEW-015 | S3 |
| SwRS-CODE-039 | S4 | SwRS-MYST-002 | S1 |
| SwRS-CODE-039 | S5 | SwRS-MYST-002 | S2 |
| SwRS-CODE-039 | S6 | SwRS-MYST-002 | S3 |
| StRS-GFM-002 | S1 | StRS-GFM-003 | S1 |
| StRS-GFM-002 | S2 | StRS-GFM-003 | S2 |
| SwRS-GFM-009 | S1 | SwRS-GFM-015 | S1 |
| SwRS-GFM-009 | S2 | SwRS-GFM-015 | S2 |
| SwRS-GFM-009 | S3 | SwRS-GFM-015 | S3 |
| SwRS-GFM-009 | S4 | SwRS-MDEXT-001 | S1 |
| SwRS-GFM-009 | S5 | SwRS-MDEXT-001 | S2 |
| SwRS-GFM-009 | S6 | SwRS-GFM-015 | S6 |
| SwRS-GFM-009 | S6 | SwRS-MDEXT-001 | S3 |
| SwRS-GFM-009 | S7 | SwRS-GFM-015 | S7 |
| SwRS-GFM-009 | S8 | SwRS-GFM-015 | S8 |
| SwRS-GFM-009 | S9 | SwRS-GFM-015 | S9 |
| SwRS-GFM-009 | S9 | SwRS-MDEXT-001 | S4 |
| SwRS-GFM-009 | S10 | SwRS-GFM-015 | S10 |
| SwRS-GFM-009 | S11 | SwRS-GFM-015 | S11 |
| SwRS-GFM-016 | S1 | SwRS-GFM-016 | S1 |
| SwRS-GFM-016 | S1 | SwRS-MDEXT-002 | S1 |
| SwRS-GFM-016 | S2 | SwRS-GFM-016 | S2 |
| SwRS-GFM-016 | S2 | SwRS-MDEXT-002 | S2 |
| SwRS-GFM-016 | S3 | SwRS-GFM-016 | S3 |
| SwRS-GFM-016 | S4 | SwRS-GFM-016 | S4 |
| SwRS-GFM-016 | S4 | SwRS-MDEXT-002 | S3 |
| SwRS-GFM-016 | S5 | SwRS-MDEXT-002 | S4 |
| SwRS-GFM-016 | S6 | SwRS-GFM-016 | S6 |
| SwRS-GFM-016 | S6 | SwRS-MDEXT-002 | S5 |
| SwRS-GFM-021 | S1 | SwRS-EDIT-001 | S1 |
| SwRS-GFM-021 | S2 | SwRS-MDEXT-003 | S1 |
| SwRS-GFM-021 | S3 | SwRS-EDIT-001 | S3 |
| SwRS-GFM-021 | S4 | SwRS-EDIT-001 | S4 |
| SwRS-GFM-021 | S5 | SwRS-EDIT-001 | S5 |
| SwRS-GFM-021 | S6 | SwRS-EDIT-001 | S6 |
| SwRS-GFM-021 | S7 | SwRS-EDIT-001 | S7 |
| SwRS-GFM-021 | S8 | SwRS-EDIT-001 | S8 |

## Moves out of rendering-core and code-blocks

Every `rendering-core` requirement read under the CommonMark rule and every `code-blocks` requirement read under the code construct rule:

| Old id | New scope | Reason |
| --- | --- | --- |
| SwRS-CORE-028 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: body text, headings, lists and block quotes |
| SwRS-CORE-034 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: long words, URLs, identifiers and CJK text in the column |
| SwRS-CORE-041 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: right-to-left text and the automatic direction of blocks |
| SwRS-CORE-077 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: the tints of a rendered table (kept in gfm with the pipe table it styles; a display style, read in the PR) |
| SwRS-CORE-088 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: CommonMark constructs in every palette mode and in a long document |
| SwRS-CORE-089 | gfm | commonmark rendering: specifies how a CommonMark construct renders, and the GFM spec is a strict superset of CommonMark: inline code |
| StRS-CODE-001 | gfm | split: part 1 of 2 of a split requirement |
| StRS-CODE-001 | myst | split: part 2 of 2 of a split requirement |
| StRS-CODE-004 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-001 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-007 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-008 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-014 | myst | code construct: the code directive (file name or caption) is MyST |
| SwRS-CODE-017 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-019 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |
| SwRS-CODE-039 | preview | split: part 1 of 2 of a split requirement |
| SwRS-CODE-039 | myst | split: part 2 of 2 of a split requirement |
| SwRS-CODE-040 | gfm | code construct: the rendering, highlighting or copy of a fenced code block: a GFM construct |

The 35 `table-editing` requirements were read, one by one: none specifies how a pipe table, a list-table or a `{table}` directive renders (each one edits a table, converts it or moves around in it), so none moved to `gfm` or `myst`.

## Open points for the owner

- SwRS-GFM-004 (the table tints) is now in `gfm`, and the dark background of a code block by setting (old SwRS-GFM-012 and SwRS-CODE-040) is in `gfm` too: both conflict with the rule "`gfm` holds no display setting". They are kept where the specification names them; the owner decides whether they move to `preview`. Resolved on 2026-12-16: the owner decided that they move to `preview`; done as SwRS-MDOKFSTUDIO-PREVIEW-076 (the table tints) and SwRS-MDOKFSTUDIO-PREVIEW-077 (the dark background of a code block), see `requirements/tiers/log.md`.
- StRS-MDEXT-001 was reworded to the Studio-only additions it derives (legacy bold alert markers, coloured spans with safe colours); it is approved and needs the owner's re-approval at the merge. Resolved on 2026-12-16: re-approved by the owner, see `requirements/tiers/log.md`.
- SwRS-CORE-090 moved to `delivery`, a move the specification list does not name.

## Hand changes

Citations the script did not map by rule, each decided by hand (a retired id replaced by its successor, a citation of a split requirement assigned to a part, a relation re-parented, a captured corpus). Invented ids of viewer fixtures (GFM-102, DIAG-900, DIAG-901, DIAG-999, GFM-14) are not requirements and are kept as they were.

- `docs/VISION.md`: StRS-MDOKFSTUDIO-MYST-001 -> StRS-MDOKFSTUDIO-MYST-007: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/guidelines/project.guidelines.md`: (none) -> SwRS-MDOKFSTUDIO-GFM-013 SwRS-MDOKFSTUDIO-GFM-014 SwRS-MDOKFSTUDIO-GFM-017 StRS-MDOKFSTUDIO-MYST-001 SwRS-MDOKFSTUDIO-MYST-002: citation added by hand: the deviations of the GFM conformance note and the two examples to follow
- `src/core/directives/admonition.ts`: (none) -> SwRS-MDOKFSTUDIO-MDEXT-001: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/edits/sourceEdits.ts`: (none) -> SwRS-MDOKFSTUDIO-EDIT-001: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/preview/styles/codeBlockStyles.ts`: (none) -> SwRS-MDOKFSTUDIO-PREVIEW-015: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/render/checkboxMarkers.ts`: (none) -> SwRS-MDOKFSTUDIO-GFM-016: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/render/highlight.ts`: (none) -> SwRS-MDOKFSTUDIO-PREVIEW-015: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/render/highlight.ts`: (none) -> SwRS-MDOKFSTUDIO-MYST-002: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/render/mystGithubAlerts.ts`: (none) -> SwRS-MDOKFSTUDIO-GFM-015 SwRS-MDOKFSTUDIO-MDEXT-001: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/render/mystInlineTransforms.ts`: (none) -> SwRS-MDOKFSTUDIO-MDEXT-002: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/render/mystNormalize.ts`: (none) -> SwRS-MDOKFSTUDIO-MYST-002: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/render/mystNormalize.ts`: (none) -> SwRS-MDOKFSTUDIO-GFM-015: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/security/html-sanitizer.ts`: (none) -> SwRS-MDOKFSTUDIO-GFM-016: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/core/syntax/blockQuoteRange.ts`: (none) -> SwRS-MDOKFSTUDIO-GFM-015: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/page/features/checkboxes.ts`: (none) -> SwRS-MDOKFSTUDIO-MDEXT-003: citation added by hand: the split part that carries the marker, or a re-parented relation
- `src/session/features/sourceEdits.ts`: (none) -> SwRS-MDOKFSTUDIO-EDIT-001: citation added by hand: the split part that carries the marker, or a re-parented relation
- `test/core/frontmatter/requirementSchemas.test.ts`: SwRS-MDOKFSTUDIO-BLOCK-012 SwRS-MDOKFSTUDIO-BLOCK-012 -> SwRS-MDOKFSTUDIO-EDIT-043 SwRS-MDOKFSTUDIO-EDIT-043: retired id cited: replaced by the in-force requirement that supersedes it
- `test/core/frontmatter/schemaParityCaptured.json`: SwRS-MDOKFSTUDIO-BLOCK-012 SwRS-MDOKFSTUDIO-BLOCK-236 SwRS-MDOKFSTUDIO-BLOCK-258 -> SwRS-MDOKFSTUDIO-EDIT-043 SwRS-MDOKFSTUDIO-EDIT-042 SwRS-MDOKFSTUDIO-EDIT-043: retired id cited by a captured parity corpus: replaced by the in-force requirement that supersedes it
- `test/core/frontmatter/schemaParityCaptured.json`: SwRS-MDOKFSTUDIO-BLOCK-012 -> SwRS-MDOKFSTUDIO-EDIT-043: retired id cited by a captured parity corpus: replaced by the in-force requirement that supersedes it
- `test/core/render/alertSourceLines.test.ts`: (none) -> SwRS-MDOKFSTUDIO-GFM-015#S9: citation added by hand: the split part that carries the marker, or a re-parented relation
- `test/core/render/checkboxMarkers.test.ts`: (none) -> SwRS-MDOKFSTUDIO-MDEXT-002#S1: citation added by hand: the split part that carries the marker, or a re-parented relation
- `test/core/render/mystFeatures.test.ts`: (none) -> SwRS-MDOKFSTUDIO-MDEXT-001#S1: citation added by hand: the split part that carries the marker, or a re-parented relation
- `test/site/requirementsViewer/fixture.ts`: StRS-MDOKFSTUDIO-GFM-001 StRS-MDOKFSTUDIO-GFM-002 -> StRS-MDOKFSTUDIO-GFM-001 StRS-MDOKFSTUDIO-GFM-002: invented fixture ids of a viewer test, kept as they were (not requirements; the script's rewrite collided with a real id)
- `test/site/requirementsViewer/searchMatch.test.ts`: SwRS-MDOKFSTUDIO-GFM-014 -> SwRS-MDOKFSTUDIO-GFM-014: citation of a split requirement assigned to the part that carries it
- `requirements/tiers/strs/editing/StRS-MDOKFSTUDIO-EDIT-001.md`: (none) -> SwRS-MDOKFSTUDIO-GFM-016: citation added by hand: the split part that carries the marker, or a re-parented relation
- `requirements/tiers/strs/myst/StRS-MDOKFSTUDIO-MYST-007.md`: StRS-MDOKFSTUDIO-MYST-001 -> StRS-MDOKFSTUDIO-MYST-007: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/strs/myst/StRS-MDOKFSTUDIO-MYST-008.md`: StRS-MDOKFSTUDIO-MYST-001 -> StRS-MDOKFSTUDIO-MYST-007: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/strs/myst/StRS-MDOKFSTUDIO-MYST-009.md`: StRS-MDOKFSTUDIO-MYST-001 -> StRS-MDOKFSTUDIO-MYST-007: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/strs/myst/StRS-MDOKFSTUDIO-MYST-010.md`: StRS-MDOKFSTUDIO-MYST-001 -> StRS-MDOKFSTUDIO-MYST-007: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/editing/SwRS-MDOKFSTUDIO-EDIT-005.md`: SwRS-MDOKFSTUDIO-BLOCK-258 -> SwRS-MDOKFSTUDIO-EDIT-043: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/editing/SwRS-MDOKFSTUDIO-EDIT-008.md`: SwRS-MDOKFSTUDIO-BLOCK-258 -> SwRS-MDOKFSTUDIO-EDIT-043: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-015.md`: (none) -> SwRS-MDOKFSTUDIO-MYST-002: citation added by hand: the split part that carries the marker, or a re-parented relation
- `requirements/tiers/swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-017.md`: SwRS-MDOKFSTUDIO-DIAG-101 -> SwRS-MDOKFSTUDIO-DIAG-018: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/gfm/SwRS-MDOKFSTUDIO-GFM-016.md`: StRS-MDOKFSTUDIO-GFM-003 -> StRS-MDOKFSTUDIO-GFM-003 SwRS-MDOKFSTUDIO-EDIT-001 SwRS-MDOKFSTUDIO-MDEXT-003: citation of a split requirement assigned to the part that carries it
- `requirements/tiers/swrs/editing/SwRS-MDOKFSTUDIO-EDIT-001.md`: (none) -> SwRS-MDOKFSTUDIO-MDEXT-003 SwRS-MDOKFSTUDIO-GFM-016: citation added by hand: the split part that carries the marker, or a re-parented relation
- `requirements/tiers/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-020.md`: SwRS-MDOKFSTUDIO-LAYOUT-018 -> SwRS-MDOKFSTUDIO-PREVIEW-019: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/myst/SwRS-MDOKFSTUDIO-MYST-024.md`: SwRS-MDOKFSTUDIO-BLOCK-258 -> SwRS-MDOKFSTUDIO-EDIT-043: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-007.md`: StRS-MDOKFSTUDIO-GFM-001 -> StRS-MDOKFSTUDIO-GFM-003: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-009.md`: StRS-MDOKFSTUDIO-GFM-001 -> StRS-MDOKFSTUDIO-GFM-003: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/tables/SwRS-MDOKFSTUDIO-TABLE-013.md`: SwRS-MDOKFSTUDIO-TABLE-102 -> SwRS-MDOKFSTUDIO-TABLE-014: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-026.md`: SwRS-MDOKFSTUDIO-THEME-013 -> SwRS-MDOKFSTUDIO-WORK-027: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-027.md`: SwRS-MDOKFSTUDIO-THEME-013 -> SwRS-MDOKFSTUDIO-WORK-027: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-051.md`: SwRS-MDOKFSTUDIO-TRUST-006 -> SwRS-MDOKFSTUDIO-TRUST-003: retired id cited: replaced by the in-force requirement that supersedes it
- `requirements/tiers/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-061.md`: SwRS-MDOKFSTUDIO-TRUST-006 -> SwRS-MDOKFSTUDIO-TRUST-003: retired id cited: replaced by the in-force requirement that supersedes it
- `src/core/preview/styles/codeBlockStyles.ts`: (none) -> SwRS-MDOKFSTUDIO-MYST-002: citation added by hand: the split part that carries the marker (the styles of the file name and the emphasized lines)
- `requirements/tiers/swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-007.md`: StRS-MDOKFSTUDIO-GFM-001 -> StRS-MDOKFSTUDIO-GFM-003: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-009.md`: StRS-MDOKFSTUDIO-GFM-001 -> StRS-MDOKFSTUDIO-GFM-003: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/strs/gfm/StRS-MDOKFSTUDIO-GFM-001.md`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (2 citations, each read in context)
- `requirements/tiers/swrs/gfm/SwRS-MDOKFSTUDIO-GFM-007.md`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (2 citations, each read in context)
- `requirements/tiers/swrs/gfm/SwRS-MDOKFSTUDIO-GFM-009.md`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/myst/SwRS-MDOKFSTUDIO-MYST-001.md`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/gfm/SwRS-MDOKFSTUDIO-GFM-012.md`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md`: SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-GFM-015: split citation set by hand to the part it means (2 citations, each read in context)
- `requirements/tiers/strs/editing/StRS-MDOKFSTUDIO-EDIT-001.md`: SwRS-MDOKFSTUDIO-GFM-016 SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-GFM-016 SwRS-MDOKFSTUDIO-EDIT-001 SwRS-MDOKFSTUDIO-MDEXT-002 SwRS-MDOKFSTUDIO-MDEXT-003: split citation set by hand to the part it means (4 citations, each read in context); the two options MDEXT-002 and MDEXT-003 were added to its main paths
- `requirements/tiers/swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-005.md`: SwRS-MDOKFSTUDIO-GFM-016 -> SwRS-MDOKFSTUDIO-GFM-016: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-006.md`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (3 citations, each read in context)
- `requirements/tiers/strs/myst/StRS-MDOKFSTUDIO-MYST-009.md`: StRS-MDOKFSTUDIO-GFM-002 -> StRS-MDOKFSTUDIO-GFM-003: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/myst/SwRS-MDOKFSTUDIO-MYST-003.md`: SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-GFM-015 SwRS-MDOKFSTUDIO-MDEXT-001: split citation set by hand: the GitHub marker belongs to GFM-015, the bold marker to MDEXT-001 (1 citation)
- `requirements/tiers/swrs/editing/SwRS-MDOKFSTUDIO-EDIT-005.md`: SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-GFM-015: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/editing/SwRS-MDOKFSTUDIO-EDIT-093.md`: SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-GFM-015: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/trust/SwRS-MDOKFSTUDIO-TRUST-011.md`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (2 citations, each read in context)
- `docs/VISION.md`: StRS-MDOKFSTUDIO-GFM-002 -> StRS-MDOKFSTUDIO-GFM-003: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/configuration/settingsRegistry.ts`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/directives/admonition.ts`: SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-GFM-015: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/edits/sourceEdits.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/preview/styles/codeBlockStyles.ts`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/protocol/pageToHost.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/render/checkboxMarkers.ts`: SwRS-MDOKFSTUDIO-GFM-016 -> SwRS-MDOKFSTUDIO-GFM-016: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/render/highlight.ts`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (2 citations, each read in context)
- `src/core/render/mystGithubAlerts.ts`: SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-GFM-015: split citation set by hand to the part it means (2 citations, each read in context)
- `src/core/render/mystInlineTransforms.ts`: SwRS-MDOKFSTUDIO-GFM-016 -> SwRS-MDOKFSTUDIO-GFM-016: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/render/mystNormalize.ts`: SwRS-MDOKFSTUDIO-CODE-039 SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-PREVIEW-015 SwRS-MDOKFSTUDIO-GFM-015: split citation set by hand to the part it means (2 citations, each read in context)
- `src/core/security/html-sanitizer.ts`: SwRS-MDOKFSTUDIO-GFM-016 -> SwRS-MDOKFSTUDIO-GFM-016: split citation set by hand to the part it means (1 citation, each read in context)
- `src/core/syntax/blockQuoteRange.ts`: SwRS-MDOKFSTUDIO-GFM-009 -> SwRS-MDOKFSTUDIO-GFM-015: split citation set by hand to the part it means (1 citation, each read in context)
- `src/page/features/checkboxes.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (2 citations, each read in context)
- `src/page/features/contentPatch.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (1 citation, each read in context)
- `src/page/pageSettings.ts`: SwRS-MDOKFSTUDIO-CODE-039 -> SwRS-MDOKFSTUDIO-PREVIEW-015: split citation set by hand to the part it means (1 citation, each read in context)
- `src/session/features/sourceEdits.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (2 citations, each read in context)
- `src/session/pageMessages.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (1 citation, each read in context)
- `test/core/protocol/pageStateMessages.test.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (1 citation, each read in context)
- `test/core/render/alertInsideColonContainer.test.ts`: SwRS-MDOKFSTUDIO-GFM-009#S9 -> SwRS-MDOKFSTUDIO-GFM-015#S9 SwRS-MDOKFSTUDIO-MDEXT-001#S4: split citation set by hand to the part it means (1 citation, each read in context)
- `test/core/render/alertSourceLines.test.ts`: SwRS-MDOKFSTUDIO-GFM-009#S9 -> SwRS-MDOKFSTUDIO-GFM-015#S9 SwRS-MDOKFSTUDIO-MDEXT-001#S4: split citation set by hand to the part it means (12 citations, each read in context)
- `test/core/render/alertTitle.test.ts`: SwRS-MDOKFSTUDIO-GFM-009#S6 -> SwRS-MDOKFSTUDIO-GFM-015#S6 SwRS-MDOKFSTUDIO-MDEXT-001#S1 SwRS-MDOKFSTUDIO-MDEXT-001#S3 SwRS-MDOKFSTUDIO-MDEXT-001#S2: split citation set by hand to the part it means (3 citations, each read in context; the marker text test is GFM-015, the legacy bold-marker tests are MDEXT-001, and a test of the bold marker with extra text was added)
- `test/core/render/checkboxMarkers.test.ts`: SwRS-MDOKFSTUDIO-GFM-016#S1 -> SwRS-MDOKFSTUDIO-GFM-016#S1 SwRS-MDOKFSTUDIO-MDEXT-002#S1: split citation set by hand to the part it means (1 citation, each read in context)
- `test/session/alertBlockEditOpen.test.ts`: SwRS-MDOKFSTUDIO-GFM-009#S9 -> SwRS-MDOKFSTUDIO-GFM-015#S9 SwRS-MDOKFSTUDIO-MDEXT-001#S4: split citation set by hand to the part it means (1 citation, each read in context)
- `test/site/requirementsViewer/fixture.ts`: StRS-MDOKFSTUDIO-GFM-001 StRS-MDOKFSTUDIO-GFM-002 -> StRS-MDOKFSTUDIO-GFM-003: split citation set by hand to the part it means (2 citations, each read in context)
- `test/site/requirementsViewer/model.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (1 citation, each read in context)
- `test/site/requirementsViewer/search.test.ts`: SwRS-MDOKFSTUDIO-GFM-021 -> SwRS-MDOKFSTUDIO-EDIT-001: split citation set by hand to the part it means (1 citation, each read in context)
- `requirements/tiers/swrs/myst/SwRS-MDOKFSTUDIO-MYST-001.md`: SwRS-MDOKFSTUDIO-PREVIEW-015 -> SwRS-MDOKFSTUDIO-MYST-002: related requirement re-pointed by hand: the code directive lines are numbered and emphasized by MYST-002
