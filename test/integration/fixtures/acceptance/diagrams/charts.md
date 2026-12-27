# Live chart

A Vega-Lite bar chart:

```vega-lite
{
  "title": "Revenue by region",
  "data": {
    "values": [
      {
        "region": "North",
        "revenue": 28
      },
      {
        "region": "South",
        "revenue": 55
      },
      {
        "region": "East",
        "revenue": 43
      }
    ]
  },
  "mark": "bar",
  "encoding": {
    "x": {
      "field": "region",
      "type": "nominal",
      "title": "Region"
    },
    "y": {
      "field": "revenue",
      "type": "quantitative",
      "title": "Revenue"
    }
  }
}
```

```vega
{"$schema": "https://vega.github.io/schema/vega/v5.json", "width": 200, "height": 100, "title": "Parcels by depot", "data": [{"name": "table", "values": [{"depot": "West", "parcels": 7}, {"depot": "Centre", "parcels": 12}]}], "scales": [{"name": "x", "type": "band", "domain": {"data": "table", "field": "depot"}, "range": "width", "padding": 0.1}, {"name": "y", "domain": {"data": "table", "field": "parcels"}, "range": "height", "zero": true}], "axes": [{"orient": "bottom", "scale": "x"}, {"orient": "left", "scale": "y"}], "marks": [{"type": "rect", "from": {"data": "table"}, "encode": {"enter": {"x": {"scale": "x", "field": "depot"}, "width": {"scale": "x", "band": 1}, "y": {"scale": "y", "field": "parcels"}, "y2": {"scale": "y", "value": 0}}}}]}
```

```{vega-lite}
{"title": "Sales from a file", "data": {"url": "sales.csv"}, "mark": "bar", "encoding": {"x": {"field": "month", "type": "nominal"}, "y": {"field": "sales", "type": "quantitative"}}}
```

![Bars by letter](letters.vl.json)
