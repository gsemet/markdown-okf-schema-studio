# Diagram files that cannot be drawn

A diagram file that can be read but not drawn keeps its source below its reason, in the same layout as a
diagram written in the document. An ordinary code block, for comparison:

```text
the source of a diagram is in a panel like this one
```

```{mermaid} diagram-files/broken.mmd
```

```{uml} diagram-files/broken.puml
```

```{vega-lite} diagram-files/broken.vl.json
```

The same three, written in the document:

```mermaid
graph TD; B-->
```

```plantuml
@startuml
Alice -> Bob: hello
this is also not plantuml ((( ###
@enduml
```

```vega-lite
{ "mark": "line", "data": { "values": [ }
```

Text after the failed diagrams stays readable.
