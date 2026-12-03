# Excalidraw Drawings

An [Excalidraw](https://excalidraw.com) drawing is drawn in the preview as a picture, in every palette
mode, with the fonts of the drawing. It is drawn by the Excalidraw package bundled with the extension:
no server, no network request and no executable, so it also works in Restricted Mode. The drawer is loaded
only on a page that holds a drawing, and the page keeps its strict Content Security Policy.

The drawing takes the colours of the preview theme: on the Cream and White pages the scene is drawn as
saved, on the Dark page with Excalidraw's own dark filter, and always on a transparent background so the
page shows through. A theme switch draws it again; a drawing already made for the same theme and scene is
shown without being drawn twice.

## Three ways to write a drawing

A scene written in the document, in a fence (the scene is the JSON the Excalidraw editor saves):

````markdown
```excalidraw
{
  "type": "excalidraw",
  "version": 2,
  "elements": [
    {"id": "box", "type": "rectangle", "x": 0, "y": 0, "width": 200, "height": 60, "backgroundColor": "#a5d8ff", "fillStyle": "solid", "roundness": {"type": 3}},
    {"id": "label", "type": "text", "x": 50, "y": 17, "width": 100, "height": 25, "text": "Review", "originalText": "Review", "fontSize": 20, "fontFamily": 5}
  ]
}
```
````

A scene kept in its own file, next to the document or in any folder the preview reads:

````markdown
```{excalidraw} diagrams/flow.excalidraw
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
![The review flow](diagrams/flow.excalidraw)
```

The directive also takes the scene as its body, in place of a path. A file is read under the same rules as
a PlantUML file or an `{include}`: a relative path, inside the workspace (inside the document's folder in
Restricted Mode), at most 5 MiB. A file that is created or changed draws again.

Exported pictures are plain images, not drawn again: `![alt](flow.excalidraw.svg)` and
`![alt](flow.excalidraw.png)` show as any other SVG or PNG image.

## Options

| Option | Effect |
| --- | --- |
| `:alt:` | the alternative text of the picture |
| `:width:` | the width of the picture or, for a floating figure, of the figure (`60%`, `300px`) |
| `:align:` | `left`, `center` or `right`; left and right float the figure |
| `:caption:` | a numbered caption under the drawing |
| `:label:` (or `:name:`) | a name that `{ref}` and `{numref}` resolve; `:label:` wins when both are given |

An unknown option, or an `:align:` other than the three values, is ignored with a warning. Excalidraw has no
option of its own.

## Clicks

A drawing of a file is a link to that file: in the reading mode a click opens it, in the edit mode Ctrl or
Cmd click opens it and a plain click opens the source editor of the block. A drawing written in the document
shows its lines on a click in the reading mode, and opens the source editor in the edit mode.

## When a drawing cannot be drawn

The reason shows in place of the drawing, and the source of the scene stays reachable below it:

- the text is not JSON, or the JSON is not an object, or its `type` is not `excalidraw`, or it has no
  `elements` list;
- the scene has no visible element ("The Excalidraw drawing is empty.");
- a file is missing, outside the folders the preview reads, over 5 MiB, or an absolute path or a URL;
- the drawer script did not load: the figure says the renderer is not available.

## Limits

- Text in Chinese, Japanese or Korean is drawn with a system font: the bundled fonts hold none of those
  scripts.
- An image link to a `.excalidraw` file inside a sentence is not drawn; put it on a line of its own.
- Mermaid diagrams inside a scene (the editor's Mermaid-to-Excalidraw import) are not converted: the scene is
  drawn from the elements it already holds.
- A scene picture is kept as it was saved; no picture is resized.
- The drawing is a picture: it is not edited in place. Edit the `.excalidraw` file in an Excalidraw editor, or
  the fence text in the block editor.

The package, React and the fonts are shipped with their licences, in `out/bundle/excalidraw/LICENSE` of the
extension.
