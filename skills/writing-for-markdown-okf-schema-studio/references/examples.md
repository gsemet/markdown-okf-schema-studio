# More examples for Studio

Each block is a complete document; all of them are rendered by Studio's test.

A plan that asks the reader to decide: each choice is a radio group, the recommended option
preselected, and the reader's click moves the `x` in the file:

````markdown
# Plan: faster preview start

The preview takes two seconds to open on large files.

Approach:

- (x) Render the visible blocks first, the rest in the background
- ( ) Cache the rendered page between sessions
- ( ) Leave as is

Rollout:

- ( ) Behind a setting first
- (x) On by default in the next release

## Tasks

- [ ] Measure the start time on the three largest files
- [ ] Implement the chosen approach
````

Alerts, admonitions, a folding admonition and a version note:

````markdown
> [!WARNING]
> The migration is not reversible.

:::{tip} Rollout order
Ship the reader first, then the writer.
:::

:::{note} Assumptions
:class: dropdown
The pilot team has five people.
:::

:::{versionadded} 0.47
Adds the export command.
:::
````

Front matter, table of contents, label and reference, math, list table:

````markdown
---
title: Export plan
status: draft
---

# Export plan

[TOC]

(cost)=
## Cost

The cost is $c = n \cdot t$ (see {ref}`cost`), with

$$
t = \sum_{i=1}^{n} t_i
$$

```{list-table} Phases
:header-rows: 1

* - Phase
  - Effort
* - Parser
  - 3 d
* - Renderer
  - 5 d
```

- [x] Parser done
- [ ] Renderer started
````

A definition list: a term, then its definition on the next line after `: `:

````markdown
Parser
: Reads the Markdown into a tree.

Renderer
: Turns the tree into the preview page.
````

A PlantUML sequence and a PlantUML diagram kept in its own file (`diagrams/flow.puml`):

````markdown
```plantuml
@startuml
Reader -> Studio: open file
Studio --> Reader: rendered page
@enduml
```

```{uml} diagrams/flow.puml
```
````

A Mermaid diagram and a chart kept in their own files (`diagrams/flow.mmd`, `diagrams/sales.vl.json`), with the shared options, and a PlantUML file as an image link (a line of its own):

````markdown
```{mermaid} diagrams/flow.mmd
:alt: The review flow
:width: 60%
:caption: The review flow
```

```{vega-lite} diagrams/sales.vl.json
:alt: Sales by month
:align: center
```

![The sequence](diagrams/flow.puml)
````

An Excalidraw drawing: the scene pasted in a fence, one kept in its own file (`diagrams/flow.excalidraw`) with options, and the file as an image link (a line of its own):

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

```{excalidraw} diagrams/flow.excalidraw
:alt: The review flow
:width: 60%
:align: center
:caption: The review flow
:label: review-flow
```

![The review flow](diagrams/flow.excalidraw)
````

A draw.io diagram: the XML pasted in a fence, one kept in its own file (`diagrams/flow.drawio`) with options (`:page:` picks a page of the file by name or number, the first page by default), and the file as an image link (a line of its own):

````markdown
```drawio
<mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="box" value="Review" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell>
  <mxCell id="done" value="Done" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="240" y="40" width="120" height="60" as="geometry"/></mxCell>
  <mxCell id="flow" style="endArrow=classic;html=1;" edge="1" parent="1" source="box" target="done"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel>
```

```{drawio} diagrams/flow.drawio
:page: Review
:alt: The review flow
:width: 60%
:align: center
:caption: The review flow
:label: review-flow-drawio
```

![The review flow](diagrams/flow.drawio)
````

A review thread on a passage. The two markers and the thread block carry the same thread ID (`t_`
and 8 hex characters); each message is a `comment` element with an `id` (`c_` and 8 hex), a `name`
and a `date` in UTC. The thread block stands after the block that holds the passage, with a blank
line before and after it; add the word `resolved` after `:thread` to close it. In a message write
`&`, `<` and `>` as `&amp;`, `&lt;` and `&gt;`. Keep both markers and the block when you rewrite a
passage, and add your reply as one more `comment` element before the closing `-->`. Never write the
older `<!-- THREAD ... -->` form: existing ones still show as chips, but new threads use `COMMENT`.

````markdown
The export ships <!-- COMMENT:t_1a2b3c4d:start -->in week 3<!-- COMMENT:t_1a2b3c4d:end --> after review.

<!-- COMMENT:t_1a2b3c4d:thread
<comment id="c_5e6f7a8b" name="Ada" date="2026-12-03T13:00:00.000Z">
Is week 3 realistic?
</comment>
<comment id="c_9c0d1e2f" name="Bob" date="2026-12-03T14:00:00.000Z">
Yes, the parser is done.
</comment>
<comment id="c_0a1b2c3d" name="Ada" date="2026-12-03T15:00:00.000Z">
Agreed, keep week 3.
</comment>
-->
````

A thread on a passage of a code block. The code holds no marker: the markers stand around the whole
block, each on its own line, and one `target` element, before the first message, names the passage.
`block` is the rank of the code block among the code blocks between the markers (1 for one block),
`start` and `end` are the `line:column` of the first and the last character of the passage, counted
from 1 in the code without its fence, and the body is that text, with `&`, `<` and `>` escaped.

````markdown
<!-- COMMENT:t_5a6b7c8d:start -->

```python
def area(width, height):
    return width * height
```

<!-- COMMENT:t_5a6b7c8d:end -->

<!-- COMMENT:t_5a6b7c8d:thread
<target kind="code" block="1" start="2:12" end="2:25">
width * height
</target>
<comment id="c_5e6f7a8b" name="Ada" date="2026-12-10T13:00:00.000Z">
Should this round the result?
</comment>
-->
````

A thread on frames drawn on a picture (a Markdown image, an `<img>`, an `{image}`, a `{figure}`, an
SVG file or an inline SVG). The picture is never changed: the markers stand around it (around the
whole block for a `{figure}`, an `{image}`, an `svg` fence or a raw `<svg>` block), and one `target`
element names it and each frame. `src` is the address as the source writes it (an inline SVG has
`picture="svg"` instead), `image` is the rank of the picture among the pictures between the markers
(1 for one picture), and each `frame` (at most 20) is in the pixels of the picture itself, from its
top-left corner (of its `viewBox` for an inline SVG), with at most two decimals. A picture with no
size of its own takes no frame.

````markdown
Open <!-- COMMENT:t_8b9c0d1e:start -->![The settings page](images/settings.png)<!-- COMMENT:t_8b9c0d1e:end --> to change it.

<!-- COMMENT:t_8b9c0d1e:thread
<target kind="image" image="1" src="images/settings.png">
<frame x="1210" y="36" width="388.5" height="96"/>
<frame x="64" y="702" width="260" height="88"/>
</target>
<comment id="c_6f7a8b9c" name="Ada" date="2026-12-11T13:00:00.000Z">
Should these two buttons look the same?
</comment>
-->
````

A thread on one box, arrow or group of a Mermaid flowchart, sequence, class, state or ER diagram (a
`mermaid` fence, a `{mermaid}` directive that holds its source, or a `.mmd` file shown by a `{mermaid}`
directive, an image link alone in its paragraph or a figure), or of a PlantUML sequence, class, state,
component, use case or deployment diagram (a `plantuml` fence, or a `{plantuml}` or `{uml}` directive
that holds its source, or a `.puml` file shown by such a directive with a path, an image link alone in
its paragraph or a figure). The diagram holds no marker: the markers
stand around the whole block that writes it or names its file, and one `target` element, before the
first message, names the element. `diagram` is the rank of the diagram among the diagrams between the
markers (1 for one diagram; a diagram file counts, an empty directive does not), `element` is `box`,
`arrow` or `subgraph`, `id` is the id the source writes (a flowchart subgraph written without one and
a sequence `box` have none; an arrow has one only when a flowchart writes `e1@-->`), and an arrow also
has `from` and `to`, the ids of its two ends. A box is a node, a participant, a class, a simple state
or an entity; an arrow is a link, a message, a relation, a transition or a relationship; a `subgraph`
is a subgraph, a sequence `box` with a title or colour, a `namespace` or a composite state. Notes,
sequence blocks and the start, end, choice, fork and join points of a state diagram take none. In
PlantUML, a box is also a component, a use case or a node without braces, a `subgraph` a frame with
braces, and no arrow has an `id`; notes, `return`, points, ports, what an include or a macro writes,
a class `diamond`, the outer frame of `namespace N.sub` and a relation cut by an association class
take none. The body
is the source of the element without what the attributes say (`[Review]`, `-->|yes|`, a subgraph
title; `as Alice` of a participant, `: Hello` with the colon of a labelled arrow, the link of a bare
one; the id of a box written with no label), with `&`, `<` and `>` escaped, and `start` and `end` are the `line:column` of its
first and last character, counted from 1 in the source of the diagram, without its fence (in a `.mmd`
or `.puml` file, in the file, from its line 1).

````markdown
<!-- COMMENT:t_9c8d7e6f:start -->

```mermaid
flowchart LR
  A[Request] --> B[Review]
  B -->|yes| C[Merge]
```

<!-- COMMENT:t_9c8d7e6f:end -->

<!-- COMMENT:t_9c8d7e6f:thread
<target kind="diagram" diagram="1" element="box" id="B" start="2:19" end="2:26">
[Review]
</target>
<comment id="c_1f2e3d4c" name="Ada" date="2026-12-25T13:00:00.000Z">
Who reviews here?
</comment>
-->
````

Two threads in a row, the second on the first item of a list that follows the first thread:

````markdown
The <!-- COMMENT:t_1a2b3c4d:start -->first words<!-- COMMENT:t_1a2b3c4d:end --> are firm.

<!-- COMMENT:t_1a2b3c4d:thread
<comment id="c_1a2b3c4d" name="Ada" date="2026-12-11T13:00:00.000Z">
Are they?
</comment>
-->

- <!-- COMMENT:t_5e6f7a8b:start -->
  Second item<!-- COMMENT:t_5e6f7a8b:end -->

<!-- COMMENT:t_5e6f7a8b:thread
<comment id="c_5e6f7a8b" name="Bo" date="2026-12-11T14:00:00.000Z">
And this one?
</comment>
-->
````

Where the markers go. The end marker is right after the last selected character. A start marker
never begins a line of text followed by text, and goes where the word allows. A word that does not
open its line: right before it. A word after a sign of its line: right after the sign, on the same
line (`## <!-- COMMENT:t_1a2b3c4d:start -->Title`, the first pipe of a table row, the box of a task
item written with two spaces after it, a word of a note's or card's title). A word that opens a line of
text (a paragraph, a quote, a note or alert body, a later paragraph of an item): the marker alone on
the line above it, in the same block, with the prefix of that line (under `:::{note}` and its option
lines, under `> [!NOTE]`, after the `> `). The first word of a list item or of a footnote: the marker
alone after the item's mark or the footnote's (`2. <!-- COMMENT:t_1a2b3c4d:start -->`), the text
moving to the next line, indented to the item's text (example below). A word that opens a line
continuing the paragraph above: the marker at the end of the line before, before any trailing spaces
or backslash. The same holds after a thread block: a start marker is never written on the line of the
`-->` that closes it, but on a line of its own before the block it opens. A marker
never goes inside a code span, a role, inline math, an image, a URL (`<https://...>`, bare or an
email address) or an `<img>` tag: a passage that starts or ends in one takes the whole construct,
with its marker just outside it: before the first character of the construct (the opening backtick,
the `{role}`, the `$`, the `![`, the `<` or the URL) or after its last one. A URL in the text of a
link is words. Inside a note or a list
table fenced with backticks, the markers stay around the words, but a reader without MyST shows that
fence as code, markers included (known limit): prefer colon fences. A marker never goes in a link
address. For a code block, math, a diagram, a figure or a `csv-table`, put each marker on a line of
its own before and after the whole block. At top level, in a quote or in a loose list, an `<img>`
tag that is a block of its own (a blank line or a list marker before it) takes both markers on its
line when the passage is only that tag: `<!-- COMMENT:t_1a2b3c4d:start --><img src="a.png"><!-- COMMENT:t_1a2b3c4d:end -->`.
When the passage starts earlier, its end marker goes on the line under the tag (with the quote or
list prefix), never after it on the same line, also when the tag closes a directive or an alert (the
marker stays inside it). For example:

````markdown
| Step | Time |
| --- | --- |
| Backend | <!-- COMMENT:t_2b3c4d5e:start -->120 ms<!-- COMMENT:t_2b3c4d5e:end --> |

- First item<!-- COMMENT:t_3c4d5e6f:start -->
- Second<!-- COMMENT:t_3c4d5e6f:end --> item

<!-- COMMENT:t_6f7a8b9c:start -->
:::{note}
Freeze<!-- COMMENT:t_6f7a8b9c:end --> the schema before week 3.
:::

<!-- COMMENT:t_2b3c4d5e:thread
<comment id="c_4d5e6f7a" name="Ada" date="2026-12-03T13:00:00.000Z">
Measured on which machine?
</comment>
-->

<!-- COMMENT:t_3c4d5e6f:thread
<comment id="c_5e6f7a8b" name="Bob" date="2026-12-03T13:10:00.000Z">
Merge these two items?
</comment>
-->

<!-- COMMENT:t_6f7a8b9c:thread
<comment id="c_7a8b9c0d" name="Ada" date="2026-12-03T13:20:00.000Z">
Freeze or review?
</comment>
-->
````

Known limits, where the preview highlights more than the passage (often the whole quote, note, list
or directive around it, from its start) or shows a badge instead. "Selection only" marks a limit of a
passage selected in the preview: a thread moved from an earlier `.comments.json` file keeps its
markers around its passage there.

- a footnote definition whose whole text is one token (`[^1]: ![alt](a.png)`, `[^1]: Word.`), or
  one token followed only by a title (`[^1]: See (accessed today)`); a moved thread on
  `[^1]: ![alt](a.png)` shows neither a highlight nor a badge;
- a passage that starts or ends in a later paragraph, heading or table of a
  footnote or definition list indented four spaces or more (`    See https://example.com/x now`
  after `[^1]: First.` and a blank line);
- a passage that starts at the first character of a footnote definition (right under another
  definition, or at top level right under body text, the highlight takes instead the passage and
  what the page shows before it);
- selection only: the first paragraph of a definition of a definition list that `$$` follows with
  no blank line;
- selection only: the words under a heading that opens an item of a tight list (`- ## Title`, then
  `  plain words`), at top level, nested or in a quote, not in a note or an alert;
- a passage that starts at the first character of a paragraph or list item right after a footnote
  definition and a blank line, or right under a footnote definition that is a heading (a badge);
  after raw HTML such as `<div>raw</div>` (not an HTML comment) and a blank line (a badge, or the
  whole quote or alert); inside a quote, an alert, a list or a directive, after a table, or after a
  rule, a target line, `$$`, a `%` comment or a link definition with or without a blank line (the
  whole container from its start); inside a quote or an alert, after a fenced code block and a blank
  line. A start later in the line is exact. At top level,
  a start right under `$$` with no blank line is refused, and so is moving a thread there or right
  under a `%` comment with no blank line;
- words, or the image, of a tag line that opens a block of raw HTML with words under it
  (`<img src="a.png">` then `caption words` on the next line); a moved thread on the words shows a
  badge. Inside a list item, under a tag line that closes its own tag (`- <div>alpha</div>`), the
  thread shows a badge instead;
- a passage that starts in raw HTML inside a list item, a quote or a note and ends after it;
- selection only: a passage in a paragraph or list item where the `(…)` part of a link, or an HTML
  tag other than `<img>`, is broken over two lines;
- selection only: a passage in a paragraph, quote or list item that holds `$$…$$` math written
  inside a line (`a $$x + y$$ now`);
- a passage that ends on a literal backslash at the end of a line (`words here\`);
- a passage that starts or ends on an `<img>` tag on its own line:
  - right under a footnote definition with no blank line whose text is one token (`[^1]: first`)
    or ends in a list or a quote: the image shows in the footnote and is not highlighted; the tag
    alone shows a badge at top level. Under `[^1]: first note`, the tag alone is exact, but a passage
    from words before it highlights all the page shows up to the image in the footnotes;
  - right under raw HTML (not an HTML comment) with no blank line: a badge at top level (a passage
    from the tag to words after it takes the raw HTML), the whole container from its start elsewhere;
  - starting on the tag right under a heading footnote, or after a footnote and a blank line: a
    badge; the tag alone too right under the heading, or after the blank line where it closes a
    note, a warning, an admonition, a dropdown, a card or a tab item;
  - starting on the tag that closes a note, a warning, an admonition, a dropdown, a card or a tab
    item, after a table, a rule, a target line, `$$`, a `%` comment, a link definition, or a footnote
    ending in an indented heading, an indented code block, a fence, a rule or a table: the directive
    from its start. After raw HTML (not an HTML comment) and a blank line, the tag alone shows a
    badge (and about 15 px of space under the image in a note, a warning, an admonition or a tab
    item);
  - starting on the tag inside a quote, an alert, a list item or a note it does not close, right
    under a `%` comment, a target line or `$$` with no blank line, or after a target line and a blank
    line outside a list item: the container from its start;
- selection only: a passage in a paragraph, quote or list item with a later line that starts like a
  numbered item without being one (`2019. was good`);
- selection only: a list table written inside a note or another admonition, a `{dropdown}`, a quote
  or an alert, except one that a `{tab-item}` holds inside a note, another admonition or a dropdown;
- selection only: a passage in a tab item that holds `$$` or a footnote definition takes the whole
  tab set (inside a note, the whole note);
- a passage in a version note (`{versionadded}`, `{versionchanged}`, `{deprecated}`) takes the
  whole note with its title.

A web address that touches the text before it (`ab_https://example.com/x`) is not a link: put the
start marker before its underscores, or before the whole word, never between them and the address.

In a backtick-fenced directive, an end inside an image or a URL, beside an image that is a
paragraph of its own, or in text that holds an `<img>` tag, `![label]`, a wrapped image, an image
after a link or one with brackets or parentheses inside, widens to the whole block.

Bracketed words after `!` with no matching reference are text and take markers like any words:
`![<!-- COMMENT:t_4d5e6f7a:start -->citation needed<!-- COMMENT:t_4d5e6f7a:end -->]`.

Review notes for the reader, and README-style HTML:

````markdown
<!-- TODO: confirm the budget with finance -->

<div align="center">

**Export plan** v0.47

</div>
````

A front matter value in the text. Inline code that is exactly `= this.<field>` (or `=this.<field>`,
and `this.a.b` for a nested field) shows the value of that field of the same document's front
matter; no other document is read. A string or a number shows as text, a boolean as `true` or
`false`, a list as its items joined with `, `, an object as its YAML on one line. The value is
plain text, never Markdown or HTML. A field that is missing or empty leaves the code as written,
with a warning colour and a warning in the diagnostics: write only fields the front matter holds.
Any other inline code, and code in a fenced block, is not changed. To show the form itself, keep a
backtick inside the code, as the last line of the example does, or put it in a fenced block. More
backticks around the code are not enough: the code text is the same.

````markdown
---
title: Export plan
status: draft
tags: [export, csv]
owner:
  name: Ada
---

# `= this.title`

Status: `= this.status`. Tags: `=this.tags`. Owner: `= this.owner.name`.

The form itself, shown as code: `` `= this.status` ``.
````

## Charts and diagrams in theme colours

Charts and diagrams take their colours from the editor theme, in light and dark. Write no colour
in them: no hex value, no `rgb(`, no `scheme`. A colour you write wins over the theme, so leave it
out unless the document needs one. Heatmaps and colour ramps run from the page background to the
accent colour, categories use the theme palette, and links and rules use the muted text colour.

### Vega-Lite heatmap

A `rect` mark with a quantitative `color`:

````markdown
```vega-lite
data:
  values:
    - {day: Mon, slot: Morning, load: 2}
    - {day: Mon, slot: Afternoon, load: 5}
    - {day: Tue, slot: Morning, load: 8}
    - {day: Tue, slot: Afternoon, load: 3}
    - {day: Wed, slot: Morning, load: 6}
    - {day: Wed, slot: Afternoon, load: 9}
mark: rect
encoding:
  x: {field: day, type: nominal}
  y: {field: slot, type: nominal}
  color: {field: load, type: quantitative}
```
````

### Vega treemap

The `treemap` transform; each category takes a palette colour. Text on a coloured mark needs its own
colour, so the labels set `fill`:

````markdown
```vega
width: 400
height: 220
data:
  - name: tree
    values:
      - {id: 1, name: Studio}
      - {id: 2, parent: 1, name: Core, size: 40}
      - {id: 3, parent: 1, name: Page, size: 25}
      - {id: 4, parent: 1, name: Session, size: 15}
      - {id: 5, parent: 1, name: Host, size: 10}
    transform:
      - {type: stratify, key: id, parentKey: parent}
      - {type: treemap, field: size, method: squarify, round: true, size: [{signal: width}, {signal: height}]}
  - name: leaves
    source: tree
    transform:
      - {type: filter, expr: "datum.children == 0"}
scales:
  - {name: color, type: ordinal, domain: {data: leaves, field: name}, range: category}
marks:
  - type: rect
    from: {data: leaves}
    encode:
      enter:
        x: {field: x0}
        y: {field: y0}
        x2: {field: x1}
        y2: {field: y1}
        fill: {scale: color, field: name}
        tooltip: {field: name}
  - type: text
    from: {data: leaves}
    encode:
      enter:
        x: {field: x0, offset: 6}
        y: {field: y0, offset: 14}
        text: {field: name}
        fill: {value: black}
```
````

### Vega tree

The `tree` transform and `linkpath`; the links take the muted colour. Nodes drawn with `x` and `y`
swapped, as here, need the same swap in `linkpath`. The label of a node with children sits above it,
so no link crosses it:

````markdown
```vega
width: 360
height: 200
padding: 5
data:
  - name: tree
    values:
      - {id: 1, name: Studio}
      - {id: 2, parent: 1, name: Core}
      - {id: 3, parent: 1, name: Page}
      - {id: 4, parent: 1, name: Host}
      - {id: 5, parent: 2, name: Parser}
      - {id: 6, parent: 2, name: Renderer}
    transform:
      - {type: stratify, key: id, parentKey: parent}
      - {type: tree, method: tidy, size: [{signal: height}, {signal: "width - 110"}]}
  - name: links
    source: tree
    transform:
      - {type: treelinks}
      - type: linkpath
        orient: horizontal
        shape: diagonal
        sourceX: source.y
        sourceY: source.x
        targetX: target.y
        targetY: target.x
marks:
  - type: path
    from: {data: links}
    encode:
      enter:
        path: {field: path}
  - type: symbol
    from: {data: tree}
    encode:
      enter:
        x: {field: y}
        y: {field: x}
        size: {value: 120}
  - type: text
    from: {data: tree}
    encode:
      enter:
        x: {field: y}
        y: {field: x}
        dx: {signal: "datum.children ? 0 : 10"}
        dy: {signal: "datum.children ? -10 : 0"}
        align: {signal: "datum.children ? 'center' : 'left'"}
        baseline: {signal: "datum.children ? 'bottom' : 'middle'"}
        text: {field: name}
```
````

### Mermaid Sankey (beta)

`sankey-beta` takes the theme palette. Node names are ASCII only:

````markdown
```mermaid
sankey-beta

Solar,Grid,40
Wind,Grid,35
Grid,Homes,50
Grid,Industry,25
```
````

### Mermaid treemap (beta)

`treemap-beta` takes the theme palette:

````markdown
```mermaid
treemap-beta
"Studio"
    "Core": 40
    "Page": 25
    "Session": 15
"Tools"
    "Build": 12
    "Tests": 18
```
````
