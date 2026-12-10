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

Where the markers go. Around words of a paragraph, a heading, a table cell, a list item, a quote or
an admonition, the markers go right around them. A marker never begins a line of text: a passage that
starts at the first character of a line (a list item, a table row, a line of a note) has its start
marker at the end of the line of text before it, before any trailing spaces or backslash, which is the
header row for the first body row of a table. The first line of a note or an alert with no title is
the exception: its start marker goes on a line of its own just before the container, never after
`:::{note}` or `> [!NOTE]`, where it would take the place of the title or stop the alert. A marker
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

Known limits, where the markers go around the whole top-level block (the whole quote, note or list
around it):

- a footnote definition whose whole text is one token (`[^1]: ![alt](a.png)`, `[^1]: Word.`), or
  one token followed only by a title (`[^1]: See (accessed today)`);
- a passage that starts or ends in a later paragraph, heading or table of a
  footnote or definition list indented four spaces or more (`    See https://example.com/x now`
  after `[^1]: First.` and a blank line);
- words, or the image, of a tag line that opens a block of raw HTML with words under it
  (`<img src="a.png">` then `caption words` on the next line). Inside a list item, under a tag line
  that closes its own tag (`- <div>alpha</div>`), the thread shows a badge instead;
- a passage in a paragraph or list item where the `(…)` part of a link, or an HTML tag other than
  `<img>`, is broken over two lines;
- a passage in a paragraph, quote or list item that holds `$$…$$` math written inside a line
  (`a $$x + y$$ now`);
- a passage that ends on a literal backslash at the end of a line (`words here\`);
- a passage that starts at the first character of a footnote definition (right under another
  definition, or at top level right under body text, the highlight takes instead the passage and
  what the page shows before it);
- a passage that ends on an `<img>` tag on its own line right under a one-token footnote definition
  (`[^1]: first`, not `[^1]: first note`) or a block of raw HTML (`<div>raw</div>`), in a quote, an
  alert, a list item or a directive too. The same, after a blank line, under raw HTML in a list
  item, and for the tag that closes a directive after a footnote definition or raw HTML; also for
  that closing tag after a link definition. The thread can show a badge;
- a passage in a paragraph, quote or list item with a later line that starts like a numbered item
  without being one (`2019. was good`);
- the first paragraph of a definition of a definition list that `$$` follows with no blank line;
- the words under a heading inside a tight list item (`- ## Title`, then `  plain words`);
- a list table written inside a note or another admonition, a `{dropdown}`, a version note
  (`{versionadded}`, `{versionchanged}`, `{deprecated}`), a quote or an alert, except one that a
  `{tab-item}` holds inside a note, another admonition or a dropdown.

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

The `treemap` transform; each category takes a palette colour:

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
```
````

### Vega tree

The `tree` transform and `linkpath`; the links take the muted colour:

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
      - {type: linkpath, orient: horizontal, shape: diagonal}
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
        x: {field: y, offset: 10}
        y: {field: x}
        text: {field: name}
        baseline: {value: middle}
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
