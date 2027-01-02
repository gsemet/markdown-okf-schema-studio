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

## Layouts, labels and limits

Studio draws with Mermaid 13. Flowchart, state, class, ER, requirement, use case and agentflow diagrams are
laid out with ELK, and a swimlane keeps its lanes; a diagram's own `layout` wins. `layout: elk`,
`flowchart-elk`, the hand-drawn look (`look: handDrawn`) and math in a label (`$$x^2$$`) work. A mindmap with
no layout of its own is a tree on both sides of its root (Mermaid 12 spread it around the root). A sequence
diagram keeps the text sizes it had with Mermaid 12; Mermaid 13 may wrap the title of a loop or another frame
on two lines. On a dark theme the done, active and critical bars of a Gantt chart are tinted darker, so their
labels can be read.

The labels are text in the picture:

- the tags `<br>`, `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<sub>` and `<sup>` work, as do Markdown strings;
  other tags, such as `<span style="...">`, `<code>` or `<img>`, are shown as written;
- an icon name such as `fa:fa-car` is shown as written: Studio bundles no icon pack.

A source of more than 50,000 characters, or a flowchart of more than 5,000 arrows, is not drawn: the message
of Mermaid shows in its place. A flowchart of more than 500 arrows is drawn, but its boxes, arrows and
subgraphs take no comment of their own: comment it as a whole, with a selection that runs over it. In Windows
high contrast (forced colours), a diagram looks as it does without it: it keeps the colours of the preview
theme and lies on that theme's background, not on the system's.

## Clicks

A diagram of a file is a link to that file: in the reading mode a click opens it, in the edit mode Ctrl or
Cmd click opens it and a plain click opens the source editor of the block. A diagram written in the document
opens the source editor in the edit mode.

In the reading mode, a flowchart, sequence, class, state or entity relationship diagram of a `.mmd` file
takes [comments on its elements](review-comments.md#comments-on-an-element-of-a-diagram). A click on a box,
an arrow or a group then picks it to comment it, or opens its thread, instead of opening the file. A click
beside every element opens the file, and so does Ctrl or Cmd click anywhere on the drawing. With comments
hidden or turned off, a click opens the file.

In VS Code, with comments shown, a double-click on a box or on a labelled arrow of such a diagram opens a
field to [edit its text](#edit-a-text-in-the-drawing).

## Edit a text in the drawing

In the reading mode, double-click a box, or an arrow that has a label, of a diagram written in the
document or kept in a `.mmd` file: its text becomes editable where it stands. Press **Enter** to save.
**Escape**, or a click outside the field, leaves the diagram as it was. With comments shown, a single
click on such a box or arrow also offers **Edit** next to **Comment**, with the hint "Double-click to
edit"; **Edit** does what the double-click does. There is no keyboard way to open the field. On a
diagram written in the document the double-click works with comments shown, hidden or turned off.

![A comment on the box "Check and pay" of an order diagram asks to split it: a scripted agent changes the file and Studio draws "Check stock" then "Pay"; then a double-click on the box "Notify buyer" opens a field over it, "Email the tracking link" is typed, Enter saves it and the diagram is redrawn](../demo-video/clips/edit-mermaid-text/edit-mermaid-text.gif)

This works on flowchart, sequence, class, state and entity relationship diagrams.

- The field holds the text as it is drawn, without its brackets, bars, colon or quotes. It looks like
  the label, and a long text wraps and grows as you type. The wrapping is only on screen: no line break
  can be typed, and a `<br/>` is shown and typed as written.
- Only that text changes in the source. The id, the shape, the arrow style and the classes are kept, and
  quotes or `#…;` entities are added where Mermaid needs them to draw what you typed.
- What you type is drawn as typed: `**bold**` or `$$x$$` shows with its signs, not as bold text or a
  formula. A label written as a Markdown string (backticks inside quotes) stays Markdown.
- A box shown with its id, because the source writes no label, gets a label and keeps its id.
- The comments on the element follow the new text. On a diagram written in the document, one undo takes
  back both.
- An empty text is refused. So is a text that would change the diagram: the reason shows beside the
  field, and your text stays in it.

No field opens on a group, an arrow without a label, a note or a title, on a label written over several
lines, on a diagram of another type, in included content, on the old side of a comparison, in the edit
mode, or in a preview that cannot write. Members of a class and attributes of an entity are not edited:
double-click the name of the box.

### A diagram kept in a `.mmd` file

The document names the file itself, with a `{mermaid}` directive, an image link on a line of its own, or a
`{figure}` or `{image}` directive. A file named by an included document takes no field.

- The text is written in the `.mmd` file, and the file is saved at once. The edit changes only the label: it
  keeps the line endings, the byte order mark, the frontmatter, the directives and the comments of the file.
  The save applies the save settings of your editor, such as trimming trailing spaces, adding a final
  newline or formatting on save: they can change other parts of the file.
- To take the edit back, open the `.mmd` file, undo there and save it.
- The comments on the element are updated in the Markdown document, as an undo step of that document: undo
  there too to take them back. If the document cannot be updated, the new text stays in the file and a
  message says so.
- A `.mmd` file with unsaved changes in an editor is not written: save or revert them first.
- With comments hidden or turned off, a click opens the file, and no field opens.
- This works in VS Code only: not in the embedded Studio of a web application or in the Copilot canvas.

## When a diagram cannot be drawn

The message of Mermaid shows in place of the diagram, with the source below it, closed. A file that cannot
be read shows the reason in the same place.

See also [PlantUML Diagrams](plantuml.md), [Vega-Lite and Vega Charts](charts.md) and
[Excalidraw Drawings](excalidraw.md), which write files the same way.
