# Studio Canvas demo

This synthetic document is open in the real Studio editor. Change this paragraph in
VS Code, save, and watch the canvas update. The floating toolbar also lets you edit
the source of a block from the canvas.

Select this sentence to start a review thread. With notifications enabled, mention
`@copilot` in a new comment to invite a reply in the same thread.

## Diagrams

```mermaid
flowchart LR
  Canvas --> Studio
  Studio --> Markdown
```

```vega-lite
{
  "data": {"values": [{"source": "Canvas", "score": 8}, {"source": "VS Code", "score": 5}]},
  "mark": "bar",
  "encoding": {"x": {"field": "source", "type": "nominal"}, "y": {"field": "score", "type": "quantitative"}}
}
```

```{vega-lite} bars.vl.json
```

```{drawio} architecture.drawio
```
