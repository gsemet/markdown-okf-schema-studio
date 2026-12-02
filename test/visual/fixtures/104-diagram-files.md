# Diagram files for every kind

A Mermaid, PlantUML or chart file is drawn by a directive that names it, or by an image link alone
in its paragraph, and the options are the same for every kind.

```{mermaid} diagram-files/flow.mmd
:alt: A request goes from the client to the server
:width: 60%
:caption: A Mermaid file
:label: flow-file
```

![The sequence of a greeting](plantuml/sequence.puml)

```{vega-lite} diagram-files/bars.vl.json
:caption: A chart file
```

![Bars by letter](diagram-files/bars.vl.json)

A file that cannot be read draws nothing and says why, with one layout for every kind:

:::{mermaid} diagram-files/gone.mmd
:::

:::{uml} diagram-files/gone.puml
:::

:::{vega-lite} diagram-files/gone.vl.json
:::

A diagram that cannot be drawn shows its reason and keeps its source below it:

```vega-lite
{ "mark": "bar", "data": { "values": [ }
```

Text after the diagrams stays readable.
