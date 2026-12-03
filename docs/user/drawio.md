# draw.io Diagrams

A [draw.io](https://www.drawio.com) diagram (a `.drawio` file, or the XML it saves) is drawn in the preview as
a picture, in every palette mode. It is drawn by the draw.io viewer bundled with the extension, from the shapes
and stencils bundled with it: no server, no network request and no executable, so it also works in Restricted
Mode. The viewer is loaded only on a page that holds a draw.io diagram, and the page keeps its strict Content
Security Policy.

The drawing takes the look of the preview theme. On the Cream and White pages it is drawn as saved. On the Dark
page the colours that draw.io leaves to the theme (the default black lines and text, white fill) are drawn light
on dark, and the colours the diagram sets itself are kept. A theme switch draws it again; a drawing already made
for the same theme, file and page is shown without being drawn twice.

## Three ways to write a diagram

A diagram written in the document, in a fence (the text is the XML draw.io saves, a whole `<mxfile>` or one
`<mxGraphModel>`):

````markdown
```drawio
<mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="box" value="Review" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell>
  <mxCell id="done" value="Done" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="240" y="40" width="120" height="60" as="geometry"/></mxCell>
  <mxCell id="flow" style="endArrow=classic;html=1;" edge="1" parent="1" source="box" target="done"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel>
```
````

A diagram kept in its own file, next to the document or in any folder the preview reads:

````markdown
```{drawio} diagrams/flow.drawio
:page: Review
:alt: The review flow
:width: 60%
:align: center
:caption: The review flow
:label: review-flow
```
````

![A Markdown document in the text editor beside Studio: the drawio and excalidraw directives each name a file, Studio draws the flow and the hand-drawn sketch, and when the draw.io file is saved again with a Review step the flow is drawn again](../demo-video/clips/drawio-excalidraw-files/drawio-excalidraw-files.gif)

The file as an image link on a line of its own:

```markdown
![The review flow](diagrams/flow.drawio)
```

The directive also takes the diagram as its body, in place of a path. A file is read under the same rules as a
PlantUML file or an `{include}`: a relative path, inside the workspace (inside the document's folder in
Restricted Mode), at most 5 MiB. A file that is created or changed draws again. `{figure}` and `{image}` with
a `.drawio` file draw it too, with their own options.

Exported pictures are plain images, not drawn again: `![alt](flow.drawio.svg)` and `![alt](flow.drawio.png)`
show as any other SVG or PNG image. A `.dio` file is not recognised.

## Pages

A `.drawio` file holds one or more pages. The preview draws one of them: the first by default, or the page
that `:page:` names, by its name as shown in draw.io (`:page: Review`) or by its number from 1 (`:page: 2`).
The name wins over the number. To show several pages, write the directive once for each. A diagram that holds
one `<mxGraphModel>` and no page around it is one page. Pages stored compressed (the form draw.io used before
version 14, or with the compression option) are read too.

## Options

| Option | Effect |
| --- | --- |
| `:page:` | the page of the file to draw: a name or a number (the first page by default) |
| `:alt:` | the alternative text of the picture |
| `:width:` | the width of the picture or, for a floating figure, of the figure (`60%`, `300px`) |
| `:align:` | `left`, `center` or `right`; left and right float the figure |
| `:caption:` | a numbered caption under the diagram |
| `:label:` (or `:name:`) | a name that `{ref}` and `{numref}` resolve; `:label:` wins when both are given |

An unknown option, an `:align:` other than the three values, or a `:page:` with no value (the preview reads
`:page: true` the same way, so a page named `true` is picked by its number) is ignored with a warning. `:page:` belongs to
`{drawio}`: on a `{figure}` or an `{image}` the first page is drawn. An image link, which has no options,
draws the first page.

## Clicks

A diagram of a file is a link to that file: in the reading mode a click opens it, in the edit mode Ctrl or Cmd
click opens it and a plain click opens the source editor of the block. A diagram written in the document shows
its lines on a click in the reading mode, and opens the source editor in the edit mode.

## When a diagram cannot be drawn

The reason shows in place of the diagram, and the source stays reachable below it:

- the text is not XML, or is cut short, or its root is not `<mxfile>` or `<mxGraphModel>` ("Not a draw.io file");
- the file has no page, or no page of the name or number `:page:` gives (the message lists the pages);
- a page is stored compressed and cannot be read;
- the page has nothing to draw ("The draw.io page ... is empty.");
- a file is missing, outside the folders the preview reads, over 5 MiB, or an absolute path or a URL;
- the viewer script did not load: the figure says the renderer is not available.

## Limits

- The picture is transparent: the page colour that draw.io saves with a diagram (the `Background` option) is not
  drawn, the Cream, White or Dark page shows through. A diagram saved with its colours set to *none*
  (`adaptiveColors="none"`) is drawn on a light panel in the Dark theme, so that its dark lines stay readable.
- Only the stencils bundled with the extension (draw.io's standard sets) are drawn. A shape from another set
  is drawn as a plain rectangle, and nothing is fetched to find it.
- Nothing remote is loaded: an image of a shape that points to a web address is left out, and web fonts are not
  fetched (the font of the label is used if it is installed, a default one otherwise).
- Mathematical typesetting is off: a label written as LaTeX shows its text.
- Links, tooltips, layers, tabs and plug-ins of draw.io are not carried: the drawing is a picture.
- A diagram inside a `.drawio.svg` or `.drawio.png` file is not read: those are plain images.
- An image link to a `.drawio` file inside a sentence is not drawn; put it on a line of its own.
- The diagram is not edited in place. Edit the `.drawio` file in draw.io, or the fence text in the block editor.

The draw.io viewer, the libraries inside it and the stencil sets are shipped unedited, with their licences, in
`out/bundle/drawio/LICENSE` of the extension. They are kept in `vendor/drawio/` of the source repository, where
`SOURCE.json` records the draw.io release they come from and their checksums.
