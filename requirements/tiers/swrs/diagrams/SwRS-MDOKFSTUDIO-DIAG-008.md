---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-008
uuid: 6d1d3b08-6778-4104-9ed6-52868a07cc41
title: "The built-in engine refuses a URL, a library or too large a source"
description: "When a built-in diagram needs a URL, a library, a theme read from a
  folder or too large a source, or the built-in engine fails, Markdown OKF Studio
  SHALL show one message that says why instead of a picture, fetch or load nothing,
  and keep the source."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-002
- StRS-MDOKFSTUDIO-DIAG-003
depends_on: []
scenarios:
- id: S1
  title: Library include
- id: S2
  title: Directives that are refused before the engine
- id: S3
  title: Loaders of the built-in engine refuse
- id: S4
  title: Unsupported directive inside an included file
- id: S5
  title: Engine failure shows its reason
- id: S6
  title: Source of 1 MiB
- id: S7
  title: Messages use the error style
- id: S8
  title: The engine's error picture is a failed render
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/page/modules/plantumlDiagram.ts
tested_in_files:
- test/core/preview/diagReq.styles.requirements.test.ts
- test/page/diagramFileErrors.test.ts
- test/page/modules/plantumlDiagram.test.ts
- test/page/plantumlErrorPicture.test.ts
- test/visual/diagramFileScenarios.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The built-in engine refuses a URL, a library or too large a source

### Normative behavior

When a built-in diagram needs a URL, a library, a theme read from a folder or too large a source, or the built-in engine fails, Markdown OKF Studio SHALL show one message that says why instead of a picture, fetch or load nothing, and keep the source.

### Scenario S1 (nominal): Library include
- GIVEN a diagram with an include of the C4 library name in angle brackets on line 3
- WHEN the page draws it
- THEN when a built-in diagram has a line starting with !includeurl, !includedef or !import, an include of a URL or of a library name in angle brackets, or a !theme with from, the page shows one message naming the directive and its line and the useJar hint instead of a picture and sets data-render-state to unavailable
- AND here the message names that directive and line 3 and the useJar hint, there is no picture, the state is unavailable, and the source disclosure keeps the text
- AND the engine is not run and no previewPlantUmlInclude message is sent

### Scenario S2 (boundary): Directives that are refused before the engine
| Input | Outcome |
| --- | --- |
| a line starting with !includeurl, !includedef or !import | the message naming the directive and its line, state unavailable; the engine is not run and the host is not asked for a file |
| an include of a URL, or of a library name in angle brackets | the same message, state unavailable; no engine run and no host request |
| a !theme with from | the same message, state unavailable; no engine run and no host request |
| a source with CRLF line endings and an indented !includeurl line on line 2 | the message names line 2 |
| a diagram with an include of a local file only | not refused: the file is asked of the host and the engine runs (see SwRS-MDOKFSTUDIO-DIAG-010) |

### Scenario S3 (refusal): Loaders of the built-in engine refuse
| Input | Outcome |
| --- | --- |
| the engine asks for a library URL (a standard-library bundle) or an optional script such as emoji | the loader answers with an error saying it is not available in the built-in PlantUML engine; no script tag is added and nothing is fetched |
| the engine globals after installation | no standard-library base address is set, so no remote server is named |
| a diagram renderer created without a host; the engine asks for a local file | the request is refused with a reason naming the file |
| a page that has no connection to the editor; an include request is dispatched | the request is answered with the reason that the page has no connection to the editor; no file text reaches the engine |
| a loader request of kind theme (a !theme read from a folder or a URL, even if the pre-scan did not catch the directive) | the loader answers with an error saying the theme is not available in the built-in PlantUML engine; no theme file is read |
| the same theme refusal during a render | the diagram shows the include failure message with the failure reason as its message, state error, and the result is not kept |

### Scenario S4 (refusal): Unsupported directive inside an included file
- GIVEN an included local file with an include of a library name on line 2
- WHEN the diagram is drawn
- THEN the diagram shows the unavailable message naming the directive, line 2, the file name and the useJar hint, and the state is unavailable
- AND the refusal is not kept: the diagram drawn again after the file was fixed runs the engine again with the new file text

### Scenario S5 (failure): Engine failure shows its reason
| Input | Outcome |
| --- | --- |
| the engine answers a diagram with a reason instead of a picture | the message reads "The built-in PlantUML engine could not render this diagram: " followed by the reason as plain text and the useJar hint, no picture, state error, and the source is kept |
| a reason beginning with java.lang.IllegalStateException followed by a colon | the class prefix is removed |
| an empty reason | the text unknown error is used |
| the engine throws | the same message with the thrown message as the reason, state error |

### Scenario S6 (boundary): Source of 1 MiB
| Input | Outcome |
| --- | --- |
| a diagram source of 1,048,577 characters (over 1 MiB) | "The PlantUML source exceeds the 1 MiB preview limit." appears, the state is unavailable and the engine is not run |
| a diagram source of exactly 1,048,576 characters | the engine runs normally |

### Scenario S7 (nominal): Messages use the error style
| Input | Outcome |
| --- | --- |
| a PlantUML diagram that shows a message | the paragraph of the classes myst-plantuml-error and myst-diagram-error uses --studio-errorForeground (fallback #f14c4c) and italic text |
| a theme without --studio-errorForeground | the fallback red is used |

### Scenario S8 (refusal): The engine's error picture is a failed render
| Input | Outcome |
| --- | --- |
| a source the engine cannot draw and answers with a picture of the lines it read under a "[From ... (line N) ]" banner (a line that is not PlantUML, a broken class body, a diagram with nothing in it), its banner drawn plain or by hand (sketchy-outline, handwritten) | the engine's picture is shown as it is, with no message, state error, and the "Diagram source" disclosure is shown, closed, in the preview and the HTML export |
| a diagram kind answered with the picture "Diagram not supported by this release of PlantUML" | the same |
| JSON (a start word that begins with json, such as @startjson, @startjson5 or @startjsonc) or YAML (one that begins with yaml) that does not parse, answered with the picture "Your data does not sound like JSON data" (or YAML) | the same |
| an EBNF grammar (a start word that begins with ebnf, such as @startebnf, @startebnf2 or @startebnfx) with a rule the engine cannot read, which it draws as a "Syntax error!" line | the same |
| the start line read as the engine reads it: the first line of the source that begins with @start in lower case, after any characters from U+0001 to U+0020 and no-break spaces, a line inside a /' '/ comment of several lines included; the kind is the start of the word that follows, in any case and whatever is glued after it (@startJSON5, @startjson_x, @startjsonyaml, @startEBNF123), with or without an @end line; `\start`, `@START` and `@ start` do not begin a start line, nor does @start after U+200B or U+0085, or after a U+0000 typed in a fenced block (Markdown turns it into U+FFFD), at the start of the block or under a comment, nor @start after U+2003, U+3000, U+FEFF or U+202F under a comment: the engine draws the banner | the same |
| U+2003, U+3000, U+FEFF or U+202F before @start at the very start of the block, with at most other white space before it: the page trims it off before the engine and the error-picture check read the source | a valid diagram is drawn: state rendered, the source disclosure is hidden; a JSON, YAML or EBNF diagram that does not parse ends in the state error with its source disclosure shown, under its own message |
| a U+0000 before @start in a .puml file, at the start of the file or under a comment: the page does not hold the character | a JSON diagram that does not parse ends in the state error with its source disclosure shown, under its own message |
| any of these pictures with more than its message: a title, a background (!theme blueprint, a <style> document background, skinparam backgroundColor), a theme's shapes, header and legend lines, whatever comes before the @start line (comments, !theme, !option, a !$ variable, skinparam, YAML front matter, blank lines), in the light and dark modes, under any style or bundled theme | the same: a figure failed when the texts of its picture, joined, write one of these messages more often than its source does outside its ' and /' '/ comments (spaces ignored); the JSON, YAML and EBNF messages count only for their kind |
| such a source that also writes its message in a title the error picture draws, or in a comment | the same |
| a drawn diagram that writes one of these messages in a JSON or YAML value, a title, a note, a message, a salt text, a creole text, a boxless mind map or WBS root, a mainframe, header, footer, legend, caption, comment, terminal or special sequence, under any style or bundled theme (handwritten, sketchy-outline included) | drawn: state rendered, the source disclosure is hidden |
| a JSON or YAML message in a diagram of another kind, an EBNF "Syntax error!" in a diagram that is not EBNF | drawn: state rendered |
| a drawn diagram under a suffixed start word (@startjson5, @startyamlx, @startebnf2, @startuml5, @startsalt5) that writes its message once, as its source does | drawn: state rendered |
| a diagram with an include answered with an error picture, drawn again from memory, then drawn after the included file changed | state error both times without a second engine run, then state rendered |

### Verification notes
- Method: test/page/modules/plantumlDiagram.test.ts (library include, directives table, loaders, included file directive, engine failure, 1 MiB boundary)
- Method: test/visual/scenarioDefinitions2.ts, visual scenario diagrams v12 (library include: message, useJar hint, source kept)
- Method: test/core/preview/diagReq.styles.requirements.test.ts (messages use the error style: theme colour with a red fallback, in italics)
- Method: test/page/plantumlErrorPicture.test.ts (headless Chromium, the real engine: the error pictures, with a title, a background, a theme and lines before the @start line, JSON, YAML, EBNF, banner and unsupported kinds, with the words written by the source, a banner under sketchy-outline, and the drawn diagrams that write their words (JSON value and title, salt, creole, mind map and WBS root, handwritten, sketchy and mainframe included), suffixed and other start words (@startjson5, @startjsonc, @startJSON5 with no end line, @startjsonyaml, @startjson_x, a tab or a no-break space before @startjson, @startyaml5, @startyamlc, @startyaml_x, @startebnf2, @startebnfx, @startEBNF123, a start line inside a /' '/ comment of several lines) and drawn diagrams under suffixed start words, light and dark, in the preview and the HTML export; skipped where no Chromium starts)
- Method: test/page/modules/plantumlDiagram.test.ts (an error picture kept in memory and drawn again after a changed include)
- Method: test/page/modules/plantumlDiagram.test.ts with test/page/modules/plantuml-fixtures/syntax-error-pictures.json (the real engine's error pictures of every kind, with titles, backgrounds and themes, and the drawn pictures that write their messages, light and dark, answered by a fake engine: error and rendered states; it runs where no Chromium starts)
- Criteria: The engine is not run and the host is not asked for an unsupported directive; every library request ends in an error and nothing is loaded; no file text reaches the engine without a render or a host; no theme file is read; the refusing file is named and the result is not cached; the reason is text and the prefix is stripped; the comparison with the limit is strictly greater than; error colour and italic style hold; an error picture stays shown with the state error and its source disclosure shown and closed; a picture that writes an engine message (the banner, the unsupported kind, or the JSON, YAML or EBNF message of its kind) more often than its source, comments aside, ends with the state error, whatever it draws around the message and whatever comes before the @start line; the kind is the start of the word after the first @start line, as the engine reads it, so a suffixed start word keeps its kind; a drawn diagram that writes the same words ends rendered.
- Detail: the render state is unavailable or error; the message carries the useJar hint where it applies; the source limit is 1 MiB.

### Known issues
- Known issue: The directive is matched at the start of a line only; one placed after other text on the line is not detected and falls under the generic engine failure message.
- Known issue: A refused emoji script surfaces as the generic engine failure message.
- Known issue: The no-connection branch of askHost in plantumlPreview.ts is untested.
- Known issue: No diagnostic reaches the status line; only the picture area shows the message.
- Known issue: A plain engine error without a refused include is kept by the result cache and shown again from memory (see SwRS-MDOKFSTUDIO-DIAG-009).
- Known issue: The limit is counted in UTF-16 code units and is the same constant as the JAR pipeline's; docs/user/plantuml.md states 1 MiB only for includes.
- Known issue: The error pictures are recognised as the bundled engine (@plantuml/core 1.2026.10) draws them: by the messages it writes (the banner, the unsupported kind, the JSON, YAML and EBNF messages), counted against the source. A later engine release that draws them otherwise needs the fixture test/page/modules/plantuml-fixtures/syntax-error-pictures.json captured again: each source it holds passed, split in lines, to the new engine's renderToString in the light and dark modes, the pictures stored in place of the old ones. The picture the engine draws when it crashes could not be produced and is not recognised, and a source the engine draws only in part (a YAML flow left open) counts as drawn.
- Known issue: The engine writes no mark in its SVG that tells an error picture from a drawn diagram, so the recognition by the words of the error picture stays. This was examined with @plantuml/core 1.2026.9 and not repeated with a later release: for one failed source of each message (the banner, the unsupported kind, JSON, YAML, EBNF), light and dark, the engine draws another, valid source into an SVG that differs from the error picture only in the plantuml-src processing instruction, which holds an encoding of the diagram's source, and, for the banner and the unsupported kind, in the words of its texts.
- Known issue: The engine's picture of one source can differ from one draw to the next. With @plantuml/core 1.2026.9, 84 of 2842 renders differed when 1421 cases, one source each, were drawn a second time in another order, light and dark: 82 banner pictures under a bundled theme, where only the assumed diagram type changed ("class", then "sequence") and the state stayed error, and the two renders of one diagram with a malformed font name, whose title moved. The cause was not looked for.
- Known issue: An empty @startuml diagram with a skinparam line, a <style> block, a scale line or most bundled themes, or with only a title, header, footer, caption, legend or mainframe, is drawn by the engine as an empty picture or as those texts, with no banner, and counts as drawn.
- Known issue: An error picture carries no useJar hint.
- Known issue: The kind (JSON, YAML, EBNF) is read from the start line of the diagram source itself (the S8 row on the start line). That row follows what the bundled engine was seen to do with the start-line forms it names; a form it reads otherwise, if one exists, is a miss or a false alarm.
- Known issue: A failed diagram counts as drawn when its source also writes its message where the error picture does not draw it: in a legend, header or footer of a JSON or YAML diagram, in the title or a legend of a diagram kind the engine does not support, in a title, legend or other text of an empty @startuml diagram, in the data or rule that fails, after the line where the engine stopped reading, on the @start line, on a line before it outside a comment, after the @end line, in a variable or function never used, in an !if branch not taken, or in a link tooltip. Some of these forms still end in the state error, because the picture writes the message more often than the source. Among them: for the banner, the message in the line that fails, on the @start line or in the link tooltip of a title; for a kind the engine does not support, on the @start line; for EBNF, in a rule, a title or a comment after the rule that fails.
- Known issue: A drawn diagram counts as failed when its picture writes a message more often than its source: a sequence participant named with the banner or the unsupported sentence (the engine draws each participant twice), words produced by the preprocessor (a variable or function used more than once, words joined from parts), by an included file, or by an escape (`<U+0021>`, `&#33;`); texts drawn one after the other that read a message together, such as the EBNF terminals "Syntax" and "error!" or a JSON title whose creole splits the JSON message; or the marks /' and '/ written inside strings, which are read as a comment.
- Known issue: Some sources that look wrong, such as a rule ending in two semicolons, are drawn by the engine without an error and count as drawn.

### Related requirements
- SwRS-MDOKFSTUDIO-DIAG-010: local includes are asked of the host and refusals reach the diagram
- SwRS-MDOKFSTUDIO-DIAG-009: the result cache that keeps or drops a failed render
- SwRS-MDOKFSTUDIO-DIAG-014: the include nesting, file count and size limits

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-002](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-002.md): A writer reads PlantUML diagrams without any setup
  - [StRS-MDOKFSTUDIO-DIAG-003](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-003.md): A writer renders PlantUML with an own JAR or command, safely bounded
<!-- okf:links:end -->
