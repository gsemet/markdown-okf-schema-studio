# draw.io diagrams

A draw.io file of three pages, Overview, Flow and Network, shown by an image link: the first page is drawn.

![Overview](drawio/pages.drawio)

The second page by its name, with a caption.

```{drawio} drawio/pages.drawio
:page: Flow
:caption: The Flow page of a draw.io file
```

The third page by its number, floated to the right at 40 % of the column.

```{drawio} drawio/pages.drawio
:page: 3
:align: right
:width: 40%
```

The text that follows runs beside the figure, so that the float shows: a drawing is a picture, and the words wrap around it as they
do around any other floating figure of the preview. This paragraph is long enough to run along the whole height of the drawing
and to leave room for the words to flow back under it, which is what a writer sees with a floated image in a long document.

A diagram written in a fence, with two boxes and an edge in the default colours: a dark preview draws them light.

```drawio
<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="Start" style="rounded=0;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell><mxCell id="b" value="End" style="rounded=0;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="240" y="40" width="120" height="60" as="geometry"/></mxCell><mxCell id="e" style="endArrow=classic;html=1;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell></root></mxGraphModel>
```

A file saved without adaptive colours, which a dark preview draws on a light panel.

```{drawio} drawio/theme-none.drawio
```

Text after the diagrams stays readable.
