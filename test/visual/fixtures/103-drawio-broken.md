# A draw.io diagram that cannot be drawn

A plain code block, then a file that is not well-formed XML:

```text
not a diagram
```

```{drawio} drawio/broken.drawio
```

A page that the file does not have:

```{drawio} drawio/pages.drawio
:page: Missing
```

Text after the broken diagrams stays readable.
