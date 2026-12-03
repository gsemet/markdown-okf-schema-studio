# Mermaid Diagrams

A `mermaid` fence is drawn in the preview, in every palette mode, by the Mermaid library bundled with the
extension: no server, no network request and no executable, so it also works in Restricted Mode. The diagram
takes the colours of the preview theme, and a theme switch draws it again.

## Three ways to write a diagram

A diagram written in the document, in a fence:

````markdown
```mermaid
flowchart LR
  Write --> Review --> Publish
```
````

A diagram kept in its own `.mmd` file, with the directive:

````markdown
```{mermaid} diagrams/flow.mmd
:alt: The publishing flow
:width: 60%
:align: center
:caption: The publishing flow
:label: publishing-flow
```
````

The file as an image link on a line of its own:

```markdown
![The publishing flow](diagrams/flow.mmd)
```

A file is read under the same rules as a PlantUML file or an `{include}`: a relative path, inside the
workspace (inside the document's folder in Restricted Mode), at most 5 MiB. A file that is created or
changed draws again. A missing file, a path outside those folders, an absolute path or a URL shows a message
in place of the diagram.

## Options

Mermaid, PlantUML and chart diagrams share the same options, on the directive:

| Option | Effect |
| --- | --- |
| `:alt:` | the alternative text of the picture |
| `:width:` | the width of the picture or, for a floating figure, of the figure (`60%`, `300px`) |
| `:align:` | `left`, `center` or `right`; left and right float the figure |
| `:caption:` | a numbered caption under the diagram |
| `:label:` (or `:name:`) | a name that `{ref}` and `{numref}` resolve; `:label:` wins when both are given |

The image link takes its alternative text from the brackets and has no other option. An unknown option is
ignored with a warning.

![A note names three diagram files with three directives, shown as text beside Studio: Studio draws the Mermaid Sankey, the PlantUML sequence and the Vega-Lite bar chart from them, then the view pans from the drawings to the three directive lines](../demo-video/clips/diagram-files-mermaid-plantuml-vega/diagram-files-mermaid-plantuml-vega.gif)

## Clicks

A diagram of a file is a link to that file: in the reading mode a click opens it, in the edit mode Ctrl or
Cmd click opens it and a plain click opens the source editor of the block. A diagram written in the document
opens the source editor in the edit mode.

## When a diagram cannot be drawn

The message of Mermaid shows in place of the diagram, with the source below it, closed. A file that cannot
be read shows the reason in the same place.

See also [PlantUML Diagrams](plantuml.md), [Vega-Lite and Vega Charts](charts.md) and
[Excalidraw Drawings](excalidraw.md), which write files the same way.
