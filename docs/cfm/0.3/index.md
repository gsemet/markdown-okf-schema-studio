# Collaborative Flavored Markdown (CFM)

**Version 0.3, draft.** This format may still change before version 1.0. Its version is its own: it is not the version of the Markdown OKF-Schema Studio that reads it.

CFM is Markdown that people can discuss. A comment thread is stored in the Markdown file itself, next to the words, the code or the picture it is about, so the discussion travels with the file and shows in any tool that reads CFM.

Here is the idea before any rule. A sentence has a comment thread on three words. The file holds the two markers around the words and the thread under the sentence.

#### Example 1

````markdown
The export ships <!-- COMMENT:t_1a2b3c4d:start -->in week 3<!-- COMMENT:t_1a2b3c4d:end --> after review.

<!-- COMMENT:t_1a2b3c4d:thread
<comment id="c_5e6f7a8b" name="Ada" date="2026-12-03T13:00:00.000Z">
Is week 3 realistic?
</comment>
<comment id="c_9c0d1e2f" name="Bob" date="2026-12-03T14:00:00.000Z">
Yes, the parser is done.
</comment>
-->
````

Result: the words "in week 3" are highlighted, and the highlight opens an open thread of two messages, one from Ada and one from Bob.

## What CFM is

CFM is made of a base and five modules.

- **The base** is [GitHub Flavored Markdown](https://github.github.com/gfm/) (GFM) plus raw HTML, with the three differences listed in "Where CFM 0.3 differs from GFM".
- **Annotations** defines comments and threads. It is the heart of CFM.
- **Extensions** defines radio lists, checkboxes outside lists, colour spans and context tags, and lists GitHub alerts, table of contents markers, wikilinks and SVG.
- **MyST** lists the directives, roles and other [MyST Markdown](https://mystmd.org/guide) syntax that CFM supports.
- **Diagrams** lists the diagram and chart languages that CFM supports.
- **Properties** lists the front matter that CFM supports, with schemas from [OKF](https://github.com/okf-tools/okf) and OKF-Schema.

A tool claims support for the whole format as "CFM 0.3", or for one module, such as "CFM 0.3, Annotations module".

## How to read the examples

Each example is a whole document, written in a block of code, followed by one sentence that says what a reader of that document sees. A tool follows this specification when it gives each example that result. The examples are numbered through the page, and each has its own link.

Contents: [the base](#gfm-base), [Annotations](#annotations), [Extensions](#extensions), [MyST](#myst), [Diagrams](#diagrams), [Properties](#properties), [the licence](#licence).

## GFM base

CFM contains everything that [GFM](https://github.github.com/gfm/) defines, except for the differences listed below. This page does not repeat GFM.

### Raw HTML

A CFM document may hold raw HTML. A tool keeps the elements and attributes below, and removes the other elements and attributes, in particular event handlers. The nine tags that GFM disallows are shown as text, not removed.

#### Example 2

````markdown
<div align="center">

**Centred** text

</div>
````

Result: the text "Centred text" is centred on the page.

#### Example 3

````markdown
<img src="files/settings.svg" alt="The settings page" width="160">
````

Result: a picture of the settings page, 160 pixels wide.

#### Example 4

````markdown
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="files/settings.svg">
  <img src="files/settings.svg" alt="The settings page">
</picture>
````

Result: a picture of the settings page, written as a picture element with a dark and a light image.

#### Example 5

````markdown
<details>
<summary>More</summary>

The hidden part.

</details>
````

Result: a closed section titled "More" that opens to show "The hidden part."

#### Example 6

````markdown
Press <kbd>Ctrl</kbd> and H<sub>2</sub>O and x<sup>2</sup>.
````

Result: the text shows a key cap "Ctrl", a subscript 2 and a superscript 2.

#### Example 7

````markdown
<table>
  <tr><th colspan="2">Wide header</th></tr>
  <tr><td>One</td><td>Two</td></tr>
</table>
````

Result: a table whose header cell spans two columns above the cells "One" and "Two".

#### Example 8

````markdown
<img src="files/settings.svg" alt="The settings page" width="80" onerror="alert(1)">
````

Result: a picture of the settings page, 80 pixels wide, without the event handler.

### Where CFM 0.3 differs from GFM

| Written | GFM | CFM 0.3 |
| --- | --- | --- |
| `react@19.0.0-rc`, `pkg@1.x`, `lodash@4.17.21`, `ana@163.com` or `x@1password.com` | GitHub links all but `lodash@4.17.21`, and the wording of the GFM specification links all five | Text: an address is a link only if its last character is a letter and the part after the `@` does not start with a digit, even for a real address |
| `5~10 and 20~30` | "10 and 20" is struck through | As written: a single tilde between two letters or digits neither opens nor closes a strikethrough |
| An unclosed `<strong>` or `<em>` | The formatting runs on into the next block | The formatting ends with its paragraph |

Everything else that GFM defines for links, strikethrough and disallowed HTML is the same in CFM. The examples below state it. A bare e-mail address is a link, except when its last character is not a letter or the part after the `@` starts with a digit; `mailto:` and `xmpp:` addresses and `www.` addresses are links; one or two tildes strike, three or more do not, and a single tilde between two letters or digits does not strike; the tags that GFM disallows are `title`, `textarea`, `style`, `xmp`, `iframe`, `noembed`, `noframes`, `script` and `plaintext`, and CFM shows them as text, as GFM does.

#### Example 9

````markdown
Write to ada@example.com today, but not to lodash@4.17.21, react@19.0.0-rc or pkg@1.x.
````

Result: the address "ada@example.com" is a link, and "lodash@4.17.21", "react@19.0.0-rc" and "pkg@1.x" are plain text.

#### Example 10

````markdown
Write to mailto:ada@example.com or xmpp:ada@example.com today.
````

Result: both addresses are links.

#### Example 11

````markdown
This is ~x~ here, from 5~10 and 20~30.
````

Result: the letter "x" is struck through, and its tildes are not shown; "5~10 and 20~30" is shown as written, with its tildes.

#### Example 12

````markdown
This is ~~~x~~~ here.
````

Result: the text shows "~~~x~~~", with its tildes and without a strike.

#### Example 13

````markdown
Visit www.example.com now.
````

Result: "www.example.com" is a link to http://www.example.com.

#### Example 14

````markdown
a <script>T</script> b

<strong>Never closed

Next paragraph.
````

Result: the first paragraph reads "a <script>T</script> b", with its tags shown as text; "Never closed" is bold and the second paragraph is not.

#### Example 15

````markdown
Before

<script>
T
</script>

After
````

Result: the page shows "Before", then the three lines "<script>", "T" and "</script>" as text, then "After".

## Annotations

This module defines how a comment is written in the file. A tool that claims it reads these forms and writes them back unchanged.

**Plain comment.** An HTML comment that is not one of the thread forms below is a plain comment. A comment that starts with `TODO`, in any case, with or without a colon after it, is a to-do. So is the word TODO in a sentence.

#### Example 16

````markdown
<!-- TODO: confirm the budget with finance -->

Remember the TODO about the budget.
````

Result: the page shows two to-do items: the text "confirm the budget with finance", and the sentence with the word TODO.

**A thread** has two parts, and an identifier that ties them together.

- **The markers** `<!-- COMMENT:<id>:start -->` and `<!-- COMMENT:<id>:end -->` stand around the commented passage, each exactly once, the start first.
- **The thread block** is an HTML comment of its own at the top level of the document, never in a list, a quote or a paragraph. Its first line is `<!-- COMMENT:<id>:thread` and its last line is `-->`. The word `resolved` after `thread` on the first line marks a resolved thread; without it, the thread is open.
- **The identifier** is 1 to 64 letters, digits, `_` or `-`. It is the same for a thread and its two markers, and a thread block exists once per identifier. A message has an identifier of the same kind.

**A message** is `<comment id="..." name="..." date="...">`, the text on the lines below, and `</comment>`. The three attributes are required, once each, and no other attribute is allowed. A thread holds at most 200 messages, each of at most 10 000 UTF-16 code units once the escapes are undone.

`name` is free text. `date` is an ISO 8601 date and time in UTC that names a real day, such as `2026-12-03T13:00:00.000Z`. It must end in `Z`: an offset such as `+00:00` is not valid. The seconds are optional, and so is their fraction, of 1 to 9 digits.

**Escaping.** In a text, `&`, `<` and `>` are written `&amp;`, `&lt;` and `&gt;`. In an attribute, `"` is also written `&quot;`.

#### Example 17

````markdown
Done <!-- COMMENT:t_2b3c4d5e:start -->last week<!-- COMMENT:t_2b3c4d5e:end -->.

<!-- COMMENT:t_2b3c4d5e:thread resolved
<comment id="c_4d5e6f7a" name="Ada" date="2026-12-03T13:00:00Z">
Which week, 3 &amp; 4 or 5 &lt; 6?
</comment>
-->
````

Result: the words "last week" are highlighted and their thread is resolved; its one message, from Ada, reads "Which week, 3 & 4 or 5 < 6?".

**Where the markers go.** The end marker goes right after the last selected character. Just outside a code span, a role, inline math, an image or a web, e-mail, `mailto:` or `xmpp:` address, a marker goes before or after the whole construct. A line never starts with a start marker followed by text, because a reader that does not know CFM would read the line as raw HTML. The start marker goes where the word the passage starts on allows:

| The word | The start marker |
| --- | --- |
| Does not open its line | Right before the word, on the same line |
| Follows a sign that keeps its content inline: the `#` marks of an ATX heading, the first pipe of a table row, the box of a task item, a word of the title of a container (an admonition, a dropdown, a card, a tab) | Right after the sign and its space, on the same line (`## <!-- COMMENT:t_x:start -->Title`, `:::{admonition} <!-- COMMENT:t_x:start -->Title`); a task item keeps its box when the marker is behind two spaces (`- [x]  <!-- COMMENT:t_x:start -->Item`) |
| Opens a line of text (a paragraph, a quote, a note or an alert body, a later paragraph of a list item) | Alone on the line above the word, in the same block, with the prefix of that line (the quote marks, the indentation) |
| Is the first word of a list item or of a footnote | Alone right after the mark of the item or footnote (`2. <!-- COMMENT:t_x:start -->`), the text moving to the next line, indented to the content (`   Installer<!-- COMMENT:t_x:end --> le serveur`) |
| Opens a line that continues the paragraph of the line before | At the end of the line before (before its trailing spaces or backslash): an own line would split the paragraph |
| Is a whole code block, math, raw HTML block, diagram, figure or image alone, or the passage starts in a container's title and ends in its body | Each marker on a line of its own, before and after the whole block (the whole container for a title) |

A start marker is never written on the line of a thread block: it goes on a line of its own before the block. In code, in a code span and in the front matter, the same text is only text.

**Where a passage starts.** The passage starts at the first visible character after the start marker when only white space follows the marker on its line: blank lines, the marks of a line (quote, list, task, footnote, definition and alert marks), the opening line of a container with no title, option lines, closing `:::` lines, other threads' markers and thread blocks are skipped; the title of a container is visible. Otherwise it starts where the marker is. A document written by an earlier version of the Studio, with a start marker at the end of the line before the word, is read the same way and is rewritten into the places above at its next save, never by opening it.

**What a thread can be attached to.**

| Attached to | Form |
| --- | --- |
| Words, a link, a table cell, a heading | The two markers, no target |
| A whole code block | The markers around the block, no target |
| A passage of a code block | The markers around the block, and a `target` of kind `code` |
| A whole image | The markers around the image, no target |
| Frames on an image file | A `target` of kind `image`, with `src` and 1 to 20 frames |
| Frames on an SVG written in the document | A `target` of kind `image`, with `picture="svg"` and no `src` |
| A whole diagram | The markers around the diagram, no target |
| A box, an arrow or a group of a Mermaid or PlantUML box-and-arrow diagram | The markers around the diagram, and a `target` of kind `diagram` |

A thread on a whole code block is not orphaned: the Studio highlights the code block as a whole and shows the comment badge below it. A thread on a passage of a code block highlights that passage.

#### Example 18

````markdown
## Plan <!-- COMMENT:t_3c4d5e6f:start -->and budget<!-- COMMENT:t_3c4d5e6f:end -->

<!-- COMMENT:t_3c4d5e6f:thread
<comment id="c_5e6f7a8b" name="Bob" date="2026-12-04T09:00:00.000Z">
Should the budget have its own heading?
</comment>
-->
````

Result: the words "and budget" in the heading are highlighted, with an open thread from Bob.

#### Example 19

````markdown
| Step | Time |
| --- | --- |
| Backend | <!-- COMMENT:t_4d5e6f7a:start -->120 ms<!-- COMMENT:t_4d5e6f7a:end --> |

<!-- COMMENT:t_4d5e6f7a:thread
<comment id="c_6f7a8b9c" name="Ada" date="2026-12-04T09:10:00.000Z">
Measured on which machine?
</comment>
-->
````

Result: the table cell "120 ms" is highlighted, with an open thread from Ada.

#### Example 20

````markdown
<!-- COMMENT:t_5e6f7a8b:start -->

```python
def area(width, height):
    return width * height
```

<!-- COMMENT:t_5e6f7a8b:end -->

<!-- COMMENT:t_5e6f7a8b:thread
<comment id="c_7a8b9c0d" name="Bob" date="2026-12-05T10:00:00.000Z">
Is this the right formula?
</comment>
-->
````

Result: the whole code block is highlighted, with an open thread from Bob; the comment badge stands below the block.

**A passage of a code block** is named by a `target` element of kind `code`, before the first message and at most once:

`<target kind="code" block="1" start="2:12" end="2:25">`, then the text of the passage, then `</target>`.

- **`block`** is the rank, from 1, among the code blocks between the two markers, in the order the page shows them, those inside a list, a quote, a note or another container included. Fenced code, indented code, and the `code`, `code-block`, `sourcecode` and `code-cell` directives count. A diagram, math and a `literalinclude` do not.
- **`start` and `end`** are `line:column`, both counted from 1, and both ends are included. Line 1 is the first line of the content of the block: the fence, the option lines and the indentation of a container are not counted. A column counts Unicode code points, so an emoji of one code point is one column.
- **The text** of the passage is 1 to 10 000 UTF-16 code units once the escapes are undone, so the same emoji counts for two units here.

#### Example 21

````markdown
<!-- COMMENT:t_6f7a8b9c:start -->

```python
name = "😀 Ada"
print(name)
```

<!-- COMMENT:t_6f7a8b9c:end -->

<!-- COMMENT:t_6f7a8b9c:thread
<target kind="code" block="1" start="1:11" end="1:13">
Ada
</target>
<comment id="c_8b9c0d1e" name="Ada" date="2026-12-05T11:00:00.000Z">
Use a longer name here.
</comment>
-->
````

Result: the three letters "Ada" of the first line of the code are highlighted, after the emoji, with an open thread from Ada.

**Frames on a picture** are named by a `target` element of kind `image`, before the first message and at most once. `image` is the rank, from 1, of the picture among the pictures between the markers. `src` is the address of the image file as the document writes it. Each `frame` is `<frame x="" y="" width="" height=""/>`, in the pixels of the image itself, counted from its top-left corner, with at most two decimals; a thread has at most 20 frames. For an SVG written in the document, the target has `picture="svg"` and no `src`, and the units are those of the `viewBox` or, without one, of the `width` and `height` of the SVG.

#### Example 22

````markdown
Open <!-- COMMENT:t_7a8b9c0d:start -->![The settings page](files/settings.svg)<!-- COMMENT:t_7a8b9c0d:end --> to change it.

<!-- COMMENT:t_7a8b9c0d:thread
<comment id="c_9c0d1e2f" name="Bob" date="2026-12-06T08:00:00.000Z">
Is this the right page?
</comment>
-->
````

Result: the whole picture of the settings page is highlighted, with an open thread from Bob.

#### Example 23

````markdown
Open <!-- COMMENT:t_8b9c0d1e:start -->![The settings page](files/settings.svg)<!-- COMMENT:t_8b9c0d1e:end --> to change it.

<!-- COMMENT:t_8b9c0d1e:thread
<target kind="image" image="1" src="files/settings.svg">
<frame x="20" y="90" width="120" height="44"/>
<frame x="180" y="90" width="120" height="44"/>
</target>
<comment id="c_0d1e2f3a" name="Ada" date="2026-12-06T09:00:00.000Z">
Should these two buttons look the same?
</comment>
-->
````

Result: two frames are drawn on the picture, around its two buttons, with an open thread from Ada.

#### Example 24

````markdown
<!-- COMMENT:t_9c0d1e2f:start -->

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
  <circle cx="50" cy="50" r="30" fill="#3b7dd8"/>
  <circle cx="150" cy="50" r="30" fill="#d8503b"/>
</svg>
```

<!-- COMMENT:t_9c0d1e2f:end -->

<!-- COMMENT:t_9c0d1e2f:thread
<target kind="image" image="1" picture="svg">
<frame x="120" y="20" width="60" height="60"/>
</target>
<comment id="c_1e2f3a4b" name="Bob" date="2026-12-06T10:00:00.000Z">
Why is this one red?
</comment>
-->
````

Result: one frame is drawn around the right-hand circle of the drawing, with an open thread from Bob.

#### Example 25

````markdown
<!-- COMMENT:t_0d1e2f3a:start -->

```mermaid
flowchart LR
  Draft --> Review --> Publish
```

<!-- COMMENT:t_0d1e2f3a:end -->

<!-- COMMENT:t_0d1e2f3a:thread
<comment id="c_2f3a4b5c" name="Ada" date="2026-12-06T11:00:00.000Z">
Add a step for the legal check.
</comment>
-->
````

Result: the whole diagram is highlighted, with an open thread from Ada.

**An element of a diagram** is named by a `target` element of kind `diagram`, before the first message and at most once. The markers stand around the whole diagram, and its source is not changed.

- **A box-and-arrow diagram** is a Mermaid diagram whose first statement is one of those of the first table below, or a PlantUML diagram of one of the types of the second, which the rules on PlantUML below describe. The source of a Mermaid one is written in the document, in a `mermaid` fence or a `mermaid` directive, or it is a `.mmd` file that a `mermaid` directive with a path, an image link alone in its paragraph or the picture of a `figure` or `image` directive shows. The markers then stand around the block that names the file, and the file is not changed. Front matter, `%%` comments and `%%{...}%%` directives before it are not statements. The source of a PlantUML one is written in the document, in a `plantuml` fence or a `plantuml` or `uml` directive, or it is a `.puml` file that a `plantuml` or `uml` directive with a path, an image link alone in its paragraph or the picture of a `figure` or `image` directive shows; the files that it includes are not its source. A diagram of any other type, in either language, has no element to name.
- **An element** is a box, an arrow or a group, named `box`, `arrow` or `subgraph` whatever the type of the diagram.

| First statement | `box` | `arrow` | `subgraph` |
| --- | --- | --- | --- |
| `flowchart`, `graph`, `flowchart-elk` | A node | A link between two ends, whatever its line and its heads | A subgraph |
| `sequenceDiagram` | A participant or an actor, declared or only named by a message | A message, to oneself or inside a block included | A `box` frame with a title or a colour |
| `classDiagram`, `classDiagram-v2` | A class | A relation, the link of an interface circle included | A `namespace` |
| `stateDiagram`, `stateDiagram-v2` | A simple state | A transition | A composite state, which is not also a box |
| `erDiagram` | An entity | A relationship | A `subgraph` |

- **Not elements** of a Mermaid diagram are: an invisible link (`~~~`); notes and the links that tie them; the `alt`, `loop`, `opt` and other blocks of a sequence, its activation bars, lifelines and title; the `[*]`, `<<choice>>`, `<<fork>>` and `<<join>>` points of a state diagram and the regions of a concurrent state; a `box` without colour or title; the interface circle of a class diagram. The arrows of these points are elements, with `[*]` or the id of the point as their end, and so is the link of an interface circle, whose end is the name the source writes (`bar ()-- foo` goes from `bar` to `foo`). The outer namespace `A` that Mermaid draws for `namespace A.B` is not an element.
- **The source of the diagram** is the content of its block: the fence, the option lines and the indentation of a container are not counted. Blank lines at the start of a `mermaid` or `plantuml` fence are counted. In a directive the source starts at its first line that is not blank, after the option lines: the blank lines before it are not counted. The source of a diagram file is the whole text of the file, from its line 1; a byte order mark at its start is no character of it.
- **The label of an arrow** is, in a flowchart, the text its link carries, when it is not blank, written as `-->|yes|` or as `-- yes -->`, and the same with `==` and `-.`. In the other types, those of PlantUML included, it is the text after the colon of its statement, and the stored text of a labelled arrow starts with that colon.

The target is `<target kind="diagram" diagram="1" element="box" id="B" start="2:19" end="2:26">`, then the text of the element, then `</target>`. It has no other attribute than the ones below, each once.

- **`diagram`** is the rank, from 1, of the diagram among the diagrams between the two markers, in the order the page shows them. Every diagram language of the Diagrams module written as a fence, or as a directive with its source, counts, and so does every diagram file (a link, the picture of a figure or of an image directive, a directive with a path), also one that cannot be read, so that a rank keeps its meaning. An empty directive and the diagrams of included content do not count.
- **`element`** is `box`, `arrow` or `subgraph`.
- **`id`** is the id the source writes. A box always has one. A group has one only when the source writes one (`subgraph Two words` of a flowchart has none, and a `box` frame of a sequence never has one), and an arrow only when it is named (`e1@-->`, in a flowchart).
- **`from` and `to`** are on an arrow only, both required: the ids of its two ends, in the order the source writes them, the id of a group included.
- **`start` and `end`** are `line:column` of the first and the last character of the text, in the source of the diagram, counted as for code: from 1, both included, in Unicode code points.
- **The text** is the source text of the element without what its attributes already name, escaped as a message, 1 to 10 000 UTF-16 code units once the escapes are undone:
  - for a box of a flowchart, what follows its id (`[Review]`, `{q}`, `@{ shape: circle }`), where the source gives the label the diagram draws, which is the last such place; a box that is only named has its id as text, at its first mention;
  - for an arrow of a flowchart, the link between its ends (`-->`, `-->|yes|`, `-- yes -->`), without `e1@`. In `A & D --> E`, both arrows have the same link text and differ by `from`;
  - for a subgraph of a flowchart, its title as written after its id (`[Group one]`), else what follows the word `subgraph`;
  - for a box of another type, what gives the label the diagram draws, without its id (`as Alice`, `["Living being"]`, `: Waiting for a reply`), else its id, at its first mention;
  - for an arrow of another type, its label with the colon (`: Hello`), else the link between its ends (`-->`, `||--o{`), cardinalities included;
  - for a group of another type, its title when it is written apart from its id, else what follows its keyword.

**The elements of a PlantUML diagram.** Its source says what an element is, not its drawing: a composite state or a `node N { }` with nothing inside is a group, though it can be drawn as a box. Nothing above the first line that begins with `@start` is read, only the first `@startuml` block is, and its type is chosen from its first page. In a sequence diagram, a participant first written after a `newpage` is a box too, since the first page draws it: declared, or named by a message, a note, a `ref` or `activate`. A later page changes nothing of what the first page names, its messages and its `box` frames are no element, and when one of its lines cannot be read the later pages add none. In a diagram of another type, what follows the first `newpage` is no element.

| Type | `box` | `arrow` | `subgraph` |
| --- | --- | --- | --- |
| Sequence | A participant of any keyword (`participant`, `actor`, `database`), declared or only named by a message | A message: to oneself, from or to the outside, or inside a block included | A `box` frame with a title or a colour |
| Class | A class, an interface, an enum | A relation | A `package` or a `namespace` |
| State | A simple state | A transition | A composite state, which is not also a box |
| Component, use case, deployment | A component, an interface, an actor, a use case, a node, without braces | A link | A frame with braces: `package`, `node`, `cloud`, `database`, `folder`, `frame`, `rectangle`, `component` |

- **The id** is the name of the element without the signs around it: `First step` for `[First step]`, `Pay` for `(Pay)`, `User` for `:User:`, `fc` for `[First step] as fc`. It is the name as written, without the names of the frames around it. A `box` frame of a sequence has no id, and no arrow has one.
- **The ends of an arrow** are in the order the source writes them, also for `A <- B`. An end that is not an element keeps the name the source gives it: `[*]`; the name of a `<<choice>>`, `<<fork>>`, `<<join>>`, `<<end>>`, `diamond` or port; the name of an interface circle (`bar ()-- foo` goes from `bar` to `foo`); and for a message from or to the outside, the outside sign: `[`, `]` or `?`.
- **The text** of a box is what gives the label the diagram draws, when it is written apart from the id (`"Long name"` in `class "Long name" as L`, `[First step]` in `[First step] as fc`), else its id, at its first mention. The text of an arrow is its label with the colon (`: Hello`), else the link between its ends (`-->`, `<|--`, `"1" *-- "many"`), without the outside sign. The text of a group is its title when it is written apart from its id, else what follows its keyword.
- **What the source does not write** is no element: what an `!include` brings, what is written in the body of a `!procedure`, `!function`, `!definelong`, `!while` or `!foreach`, and an element whose name, end or label comes from a variable, a `!define` or a call. The elements written around them are named as usual.
- **Not elements** of a PlantUML diagram are: notes and the links to them; the `alt`, `loop`, `opt` and other blocks of a sequence, `ref`, separators, activation bars, lifelines, titles, headers, footers and legends; `return`; the `[*]` points and the regions of a concurrent state; a `box` without title or colour; the `<<choice>>`, `<<fork>>`, `<<join>>` and `<<end>>` points and the ports of a component; a hidden link; and the interface circle that a link makes (an interface that is declared, `() bar`, is a box). Three parts of a class diagram are not elements either: a `diamond`; the outer frame `N` of `namespace N.sub`, while `N.sub` is a group; and a relation cut by an association class, with the association (in `A -- B` with `(A, B) .. C`, neither line is an element).

**Finding the element.** A tool that reads a thread with a diagram target looks in the source of the diagram of that rank between the markers, and nowhere else, among the elements of the same kind (`element`). This rule is for diagram elements only.

1. **By identity.** The element with the stored `id`; for an arrow without an `id`, or whose `id` is gone, the arrows with the stored `from` and `to`. One match is the element, whatever its text and its place now.
2. **By text.** Several matches (parallel arrows) keep those with exactly the stored text; when none has it, the element is not found. With no match, or no stored id, a box or a subgraph is looked for by its exact text among all those of the diagram. An arrow is looked for the same way only when its stored text carries a label: a bare link (`-->`) names no arrow, so an arrow without a label whose end was renamed is not found.
3. **By position.** Among several with that text, the one nearest to the stored `start`, counted in code points through the source, a line break counting for one; of two at the same distance, the one after.
4. Otherwise the element is **not found**: also when the rank names no diagram, a diagram of a type that has no element to name, or a diagram file that cannot be read.

An element that is not found leaves the thread valid, on the whole diagram. What a tool shows then is its own behaviour.

#### Example 26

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

Result: the box "Review" of the diagram is highlighted, with an open thread from Ada.

#### Example 27

````markdown
<!-- COMMENT:t_6a7b8c9d:start -->

```mermaid
sequenceDiagram
  Ada->>Bob: Ready?
  Bob-->>Ada: Not yet
```

<!-- COMMENT:t_6a7b8c9d:end -->

<!-- COMMENT:t_6a7b8c9d:thread
<target kind="diagram" diagram="1" element="arrow" from="Bob" to="Ada" start="3:13" end="3:21">
: Not yet
</target>
<comment id="c_3d4e5f6a" name="Ada" date="2026-12-29T09:00:00.000Z">
What is missing?
</comment>
-->
````

Result: the message "Not yet" of the diagram is highlighted, with an open thread from Ada.

#### Example 28

````markdown
<!-- COMMENT:t_2b3c4d5e:start -->

```plantuml
@startuml
participant "Web shop" as Shop
User -> Shop : Order
@enduml
```

<!-- COMMENT:t_2b3c4d5e:end -->

<!-- COMMENT:t_2b3c4d5e:thread
<target kind="diagram" diagram="1" element="box" id="Shop" start="2:13" end="2:22">
"Web shop"
</target>
<comment id="c_6d7e8f9a" name="Ada" date="2026-12-29T10:00:00.000Z">
Which shop is this?
</comment>
-->
````

Result: the participant "Web shop" of the diagram is highlighted, with an open thread from Ada.

#### Example 29

````markdown
Not a thread: `<!-- COMMENT:t_1e2f3a4b:start -->`.

```
<!-- COMMENT:t_1e2f3a4b:start -->words<!-- COMMENT:t_1e2f3a4b:end -->
```
````

Result: the page shows the two marker texts as code, and no thread.

**Invalid forms.** A thread that breaks a rule above is not a valid thread. This page says no more about what a tool shows for it: that is the behaviour of the tool, not the format. Three examples follow, each with the rule it breaks.

#### Example 30

````markdown
Some <!-- COMMENT:t_2f3a4b5c:start -->words here.

<!-- COMMENT:t_2f3a4b5c:thread
<comment id="c_3a4b5c6d" name="Ada" date="2026-12-07T08:00:00.000Z">
No end marker.
</comment>
-->
````

Result: this is not a valid thread, because the end marker is missing.

#### Example 31

````markdown
Some <!-- COMMENT:t_3a4b5c6d:start -->words<!-- COMMENT:t_3a4b5c6d:end --> here.

<!-- COMMENT:t_3a4b5c6d:thread
<comment id="c_4b5c6d7e" name="Ada">
No date.
</comment>
-->
````

Result: this is not a valid thread, because the message has no date.

#### Example 32

````markdown
<!-- COMMENT:t_4b5c6d7e:start -->

```python
x = 1
```

<!-- COMMENT:t_4b5c6d7e:end -->

<!-- COMMENT:t_4b5c6d7e:thread
<comment id="c_5c6d7e8f" name="Ada" date="2026-12-07T09:00:00.000Z">
Why one?
</comment>
<target kind="code" block="1" start="1:5" end="1:5">
1
</target>
-->
````

Result: this is not a valid thread, because the target comes after a message.

The first three things that version 0.3 does not define are: a target on an element of any other diagram; a thread on an image from the web; and how a tool finds a passage of code again once the code above it has changed, since a stored position is the one at the time of writing.

## Extensions

### Radio list

Two or more consecutive items of one list, bulleted or numbered, that each start with `( )`, `(x)` or `(X)` followed by a space or a tab, form a radio group. `(x)` and `(X)` both select the option. A blank line between two items ends the group. A group has at most one selected option: two selected options in one group are not valid CFM.

#### Example 33

````markdown
Fix direction:

- (x) Render the visible blocks first
- ( ) Cache the page between sessions
- ( ) Leave as is
````

Result: three round options labelled by the line "Fix direction:", the first one selected.

#### Example 34

````markdown
- ( ) Only one option
````

Result: the text "( ) Only one option" stays plain text in a list, and there is no radio button.

#### Example 35

````markdown
Pick one:

1. ( ) Slow
2. (X) Fast

- ( ) Alone after a blank line
````

Result: the numbered list is one radio group of two options with the second selected, and the last bullet is plain text.

### Checkbox outside a list

`[ ]`, `[x]` or `[X]` in a paragraph, a table cell, the body of a directive or the title of an admonition is a checkbox; `[x]` and `[X]` are checked. It stays text in a heading, in code, when its bracket is escaped and in the text of a link.

#### Example 36

````markdown
Ready? [x] yes [ ] no

| Done | Task |
| --- | --- |
| [x] | Write |
| [ ] | Review |
````

Result: the paragraph shows a checked box before "yes" and an unchecked box before "no", and the table shows a checked box then an unchecked one.

#### Example 37

````markdown
## [ ] Heading

`[ ]` and \[ ] and [x](https://example.com)
````

Result: the page shows no checkbox: the brackets are text in the heading, in the code, after the backslash and in the link.

### Colour span

A `span` whose `style` holds a `color` or a `background-color` shows that colour. The accepted colours are names such as `red`, hexadecimal forms such as `#f00`, `rgb()`, `rgba()`, `hsl()` and `hsla()` with valid numbers, and `currentcolor`. Any other declaration in the style is removed, and so is a colour that is not accepted: the text stays.

#### Example 38

````markdown
<span style="color: #f00; background-color: rgba(0,0,0,50%)">Red on grey</span>
````

Result: the text "Red on grey" is red on a half-transparent black background.

#### Example 39

````markdown
<span style="color: red; position: fixed">Kept</span> and <span style="color: red !important">plain</span>
````

Result: "Kept" is red, and "plain" has no colour, because its colour is not accepted.

### Context tags

A lower-case tag alone on its line, made of letters, digits, hyphens and underscores, with a matching closing tag, makes a titled panel around the Markdown between the tags. Panels can be nested. A tag with attributes, a self-closing tag, an upper-case tag, an unpaired tag and the common HTML block tags never make a panel.

#### Example 40

````markdown
<context>

See **the plan** and [a link](https://example.com).

</context>
````

Result: a panel titled "<context>" holds the sentence, with the words "the plan" in bold and a link.

#### Example 41

````markdown
<context>

No closing tag.
````

Result: the tag and its text show as text, and there is no panel.

### GitHub alerts

`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]` and `> [!CAUTION]` start an alert as GitHub shows it. The alert ends at the first line that is not part of the quote.

#### Example 42

````markdown
> [!WARNING]
> The migration is not reversible.
````

Result: a warning panel that holds the text "The migration is not reversible."

### Table of contents marker

`[TOC]` or `[[_TOC_]]` alone on a line shows the table of contents of the document. The `contents` directive of the MyST module does the same, with options.

#### Example 43

````markdown
[TOC]

# First

## Second
````

Result: a table of contents that lists "First" and "Second".

### Wikilinks

`[[name]]` links to the file called `name`, and `[[name|label]]` shows `label`.

#### Example 44

````markdown
See [[related|the related note]].
````

Result: the text "the related note" is a link.

### SVG

An `svg` fence, or a raw `<svg>` block, draws the SVG on the page. Scripts and event handlers are removed from the drawing. An `<svg>` in the middle of a sentence is not drawn.

#### Example 45

````markdown
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="100" height="50">
  <rect x="5" y="5" width="90" height="40" fill="#3b7dd8"/>
</svg>
```
````

Result: a blue rectangle is drawn.

## MyST

CFM supports the following [MyST](https://mystmd.org/guide) syntax. Only the behaviour shown here is part of CFM.

#### Example 46

````markdown
:::{tip} Rollout order
Ship the reader first, then the writer.
:::
````

Result: a tip panel titled "Rollout order" that holds the sentence.

#### Example 47

````markdown
:::{note} Assumptions
:class: dropdown
The pilot team has five people.
:::
````

Result: a note titled "Assumptions" that is folded, and shows its sentence when opened.

#### Example 48

````markdown
::::{tab-set}
:::{tab-item} One
First tab.
:::
:::{tab-item} Two
Second tab.
:::
::::
````

Result: two tabs, "One" and "Two", the first showing "First tab."

#### Example 49

````markdown
:::{figure} files/settings.svg
:alt: The settings page
:width: 200px

The settings page.
:::
````

Result: a picture of the settings page, 200 pixels wide, with the caption "The settings page."

#### Example 50

````markdown
```{code-block} python
:caption: area.py
:linenos:

def area(width, height):
    return width * height
```
````

Result: a code block with the caption "area.py", the Python code and line numbers.

#### Example 51

````markdown
```{list-table}
:header-rows: 1

* - Step
  - Time
* - Backend
  - 120 ms
```
````

Result: a table with the header cells "Step" and "Time" and one row, "Backend" and "120 ms".

#### Example 52

````markdown
The area is $w \times h$.

$$
a^2 + b^2 = c^2
$$
````

Result: the sentence shows a formula inline, and the second formula stands on its own line.

#### Example 53

````markdown
(goal)=
## The goal

Back to {ref}`the goal <goal>`, press {kbd}`Ctrl+S`.
````

Result: the text "the goal" is a link to the heading, and "Ctrl+S" is a key cap.

#### Example 54

````markdown
Term
: Its definition.

A claim.[^1]

[^1]: The source.
````

Result: the term "Term" has the definition "Its definition.", and the claim ends with a numbered mark that leads to the note "The source."

#### Example 55

````markdown
```{include} files/included.md
```
````

Result: the page shows the paragraph "This paragraph comes from another file."

#### Example 56

````markdown
```{toctree}
files/part-one
```
````

Result: the page lists the document "Part one" as a link.

#### Example 57

````markdown
```{contents}
:depth: 1
```

# First

## Second
````

Result: a table of contents that lists "First" and not "Second".

## Diagrams

CFM supports these diagram and chart languages: [Mermaid](https://mermaid.js.org/), [PlantUML](https://plantuml.com/), [Vega-Lite](https://vega.github.io/vega-lite/), [Vega](https://vega.github.io/vega/), [Excalidraw](https://excalidraw.com/) and [draw.io](https://www.drawio.com/). A diagram is written in a fence, in a directive with a body, in a directive with a file, or as an image link alone in its paragraph. The options `:alt:`, `:width:`, `:align:`, `:caption:` and `:label:` are shared; `:page:` is for draw.io.

#### Example 58

````markdown
```mermaid
flowchart LR
  Draft --> Review --> Publish
```
````

Result: a diagram of three boxes, "Draft", "Review" and "Publish", joined by arrows.

#### Example 59

````markdown
```plantuml
@startuml
Ada -> Bob : Is it ready?
Bob --> Ada : Yes
@enduml
```
````

Result: a sequence diagram of two participants, Ada and Bob, with two messages.

#### Example 60

````markdown
```vega-lite
{
  "data": { "values": [
    { "month": "Jan", "sales": 12 },
    { "month": "Feb", "sales": 18 }
  ] },
  "mark": "bar",
  "encoding": {
    "x": { "field": "month", "type": "nominal" },
    "y": { "field": "sales", "type": "quantitative" }
  }
}
```
````

Result: a bar chart of two bars, for "Jan" and "Feb".

#### Example 61

````markdown
```{vega-lite} files/sales.vl.json
:alt: Sales by month
:width: 300px
```
````

Result: a bar chart of three bars, read from a file, with the description "Sales by month".

#### Example 62

````markdown
![The flow](files/flow.mmd)
````

Result: a diagram of three boxes joined by arrows, read from a file.

#### Example 63

````markdown
```{excalidraw} files/flow.excalidraw
:alt: A hand-drawn flow
```
````

Result: a hand-drawn flow diagram, read from a file.

#### Example 64

````markdown
```{drawio} files/flow.drawio
:alt: A flow drawn in draw.io
```
````

Result: a flow diagram of boxes joined by arrows, read from a file.

## Properties

A document may start with front matter: a YAML mapping between two lines of `---` at the top of the file. A tool shows it as a table of properties. The `type` of the front matter names a schema of [OKF-Schema](https://github.com/okf-tools/okf), which is looked for in a `_schema` folder, from the folder of the document up to the root of the workspace. A schema may declare that a field holds links to other documents. A field of the front matter shows in the text between backticks with a leading `= `, as in `= this.title`.

#### Example 65

````markdown
---
title: Export plan
status: draft
---

# Export plan

The status is `= this.status`.
````

Result: a table of the properties "title" and "status", and the text "The status is draft."

#### Example 66

````markdown
---
type: note
title: Export plan
related:
  - files/related.md
---

# Export plan
````

Result: a table of three properties checked against the schema of "note", where the field "related" is a link to the file "related.md".

## Licence

This specification, its examples and its pictures are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) (CC BY 4.0). To credit it, name "the Markdown OKF-Schema Studio project" and link to this page.
