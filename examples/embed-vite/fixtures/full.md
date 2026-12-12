---
type: note
title: The embedded Studio, in full
status: banana
---

# The embedded Studio, in full

A paragraph with a formula, $a^2 + b^2 = c^2$, and a link inside the root: [the plain note](plain.md),
one that names a line: [line 3 of the plain note](plain.md#L3), an external one: [the project](https://example.com/studio),
and one that leaves the root: [outside the root](../outside.md).

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

![A figure](images/figure.svg)

```mermaid
flowchart LR
  A[Application] --> B[Studio]
```

```plantuml
@startuml
Alice -> Bob: Hello
@enduml
```

```drawio
<mxGraphModel dx="800" dy="600" grid="1" gridSize="10" page="1" pageWidth="827" pageHeight="1169"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="Start" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell><mxCell id="b" value="End" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="240" y="40" width="120" height="60" as="geometry"/></mxCell><mxCell id="e" style="endArrow=classic;html=1;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell></root></mxGraphModel>
```

```excalidraw
{"type":"excalidraw","version":2,"source":"sample","elements":[{"id":"r1","type":"rectangle","x":10,"y":10,"width":260,"height":50,"angle":0,"strokeColor":"#1e1e1e","backgroundColor":"#a5d8ff","fillStyle":"solid","strokeWidth":2,"strokeStyle":"solid","roughness":1,"opacity":100,"groupIds":[],"frameId":null,"roundness":{"type":3},"seed":1001,"version":1,"versionNonce":2001,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false}],"appState":{"viewBackgroundColor":"#ffffff"},"files":{}}
```

- [ ] a task to tick
- [ ] another task
