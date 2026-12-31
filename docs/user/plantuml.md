# PlantUML Diagrams

`plantuml` fences and `{plantuml}` directives are drawn by the PlantUML engine bundled with the
extension (the official JavaScript build, `@plantuml/core`). It needs no Java, starts no process
and sends nothing over the network, so it also works in Restricted Mode. The diagrams follow the
preview theme (light or dark), and the bundled `!theme` library and OpenIconic `<&icon>` sprites
are available. Layouts use PlantUML's own Smetana engine instead of Graphviz, so class or
component diagrams can be placed slightly differently than with the JAR.

A diagram can be written in the document or kept in its own file:

````markdown
```plantuml
@startuml
!include styles/common.puml
Alice -> Bob: hello
@enduml
```

```{uml} diagrams/flow.puml
```
````

`{uml} path.puml` is the sphinxcontrib-plantuml directive; `{plantuml} path.puml` without a body
does the same. The file can also be an image link on a line of its own:
`![The sequence](diagrams/flow.puml)`. The directive takes the options shared with Mermaid and the
charts, and shows them: `:alt:`, `:width:`, `:align:`, `:caption:` (a numbered caption) and `:label:`
(or `:name:`, for `{ref}`). An unknown option is ignored with a warning. A diagram of a file is a link to
it: a click opens the file (in the edit mode, Ctrl or Cmd click). In reading mode, a click on an
element that [takes a comment](review-comments.md#comments-on-an-element-of-a-diagram) picks it, or
opens its thread, and does not open the file. The extension reads
the file with the rules of `{include}`: a path relative to the document, inside the workspace (only
the document's folder and below in Restricted Mode), at most 5 MiB. A missing file or a path
outside those folders shows a message instead of the diagram.

Local `!include`, `!include_many`, `!include_once` and `!includesub` files are read the same way.
A top-level include is relative to the document, to the `.puml` file of a `{uml}` diagram, or to
the included document a diagram sits in (`{include}`); a nested include is relative to the file that
contains it. A diagram reads at most 64 files, 8 levels deep, 1 MiB of text in all, and an include
cycle stops with a message. The preview draws a diagram again when one of its files changes on disk.

The built-in engine loads no URL and no library: a diagram with a URL include (`!includeurl`,
`!include https://...`), the standard library (`!include <C4/C4_Context>`), `!includedef`,
`!import`, `!theme ... from` or emoji shows a message instead of a picture. For the standard
library and the other features the JAR supports offline, tick
`markdownOkfSchemaStudio.plantuml.useJar`: the preview then runs Java with `plantuml.jarPath`, or
the `plantuml` command from PATH when the path is empty. Both settings are read from your user
settings only: a value in a workspace or folder settings file is ignored, and the preview says so.
`plantuml.jarPath` must be an absolute path (a relative one is refused with a message on the
diagram), and `java` and `plantuml` are always looked up on the PATH of Visual Studio Code and run
from their full path, never from the document's folder; a name not found there shows a message and
starts nothing. [Comments on an element of a diagram](review-comments.md#with-your-own-plantuml-jar)
are checked with the built-in engine only, in a document and in a `.puml` file: with your JAR they
work when its drawing carries the element information, and with a JAR that counts the lines in
another way a click can land on a neighbouring element. The JAR runs only in a trusted workspace, and the process gets only the usual
variables a Java program needs (`PATH`, `JAVA_HOME`, the home and temporary folders, the locale and,
on Windows, the system ones) plus the PlantUML ones the extension sets; `JAVA_TOOL_OPTIONS`,
`_JAVA_OPTIONS` and your other variables are not passed on.
It runs with the PlantUML `ALLOWLIST` security profile and the workspace folder as allowlist path:
it reads `!include` files inside the workspace folder, while URL includes (and `!theme ... from`
a URL) are refused, so they do not work with the JAR either. The profile is PlantUML's own check;
it is not a guarantee that every include path stays in the workspace. The `plantuml` command from
PATH needs a recent PlantUML to honour the profile.

Before it starts either one, the extension checks the text of the diagram and of the files it
includes. It refuses the diagram when it finds a read of a file outside the workspace folder, or a
file read it cannot follow, even when that file is inside the folder: write such a path out in full.
This is a check of the text, not a sandbox and not a guarantee: PlantUML runs with your own rights,
and a path that the diagram puts together while it runs can pass the check. Use your own JAR or
command only with diagrams you trust.

If you already set `plantuml.jarPath`, the preview now uses the built-in engine until you tick
`plantuml.useJar`; your path is kept and used again as soon as you do. A relative path you had
set must now be made absolute.
