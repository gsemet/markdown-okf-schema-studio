<h1 align="center">Markdown OKF-Schema Studio 1.14.0</h1>

<p align="center">
  <b>A feature release: Excalidraw and draw.io drawn in the preview, diagram files, theme colours.</b><br>
  <sub>48 changes since 1.13.0 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.14.0/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 🖍 Draw Excalidraw drawings in the preview

An `excalidraw` fence, a `{excalidraw}` directive or an image link to the file is drawn in your theme's colours, with its own fonts. A click on a drawing from a file opens the file.

![An Excalidraw drawing in the preview: two blue boxes and their hand-written labels, in the Cream theme](excalidraw-native.png)

## 🧭 Draw draw.io diagrams in the preview

A `drawio` fence, a `{drawio}` directive or an image link to the file is drawn in your theme's colours. The option `:page:` picks a page by name or number.

![The Flow page of a draw.io file in the preview, with its caption](drawio-native.png)

## 🗂 Keep a Mermaid, PlantUML or chart diagram in a file

Name a `.mmd`, `.puml`, `.vl.json` or `.vg.json` file in a directive, or link it as an image; every kind takes the same options: caption, alternative text, width, alignment and label.

![A Mermaid flow and a PlantUML sequence diagram, each drawn from its own file](diagram-files.png)

## 🛠 Smoother editing

Removed: the source section under a drawn Mermaid or PlantUML diagram or chart; the source is in the text editor and in edit mode.

Known issue: the find bar's next match can still scroll back to the old position when the page changes height at the same moment.

- **Theme colours.** Charts and diagrams follow the editor theme in the preview and the HTML export; your own colours still win.

<details><summary><b>🐞 All fixes</b></summary>

- Fixed: a code block caption written as an inline option with links or bold text shows once, not twice.
- Fixed: a scroll made just after an image loads or a comment closes is kept and reaches the text editor.
- Fixed: a PlantUML diagram from a file or an `{include}`d document draws its `!include` files.

</details>

<details><summary><b>🔎 Details</b></summary>

- The draw.io viewer is bundled and loaded only on a page with a draw.io diagram; `.drawio.svg` and `.drawio.png` stay plain images.
- A diagram file that cannot be read draws nothing and gives one message, with the same layout for every kind.
- A figure that fails to draw still shows its source, closed, under its message.
- Heatmaps and colour ramps run from the page background to the accent, and Vega links and rules use the muted colour.
- Mermaid treemaps, Sankey diagrams, mindmaps, timelines, kanban boards and radar charts use the same palette, with readable labels.

</details>

<details><summary><b>🛠 For contributors</b></summary>

- The site has a **Videos** page with every clip and the demo, and the README shows five GIFs.
- The site's tables take the full width, and its How we ship, How we test and Requirements pages are clearer.
- A security scan runs as a CI job, with a `SECURITY.md`, a Dependabot configuration and a Codex plugin manifest.
- The heavy CI jobs run in parts, and the visual jobs run only when a pull request changes their input.
- The independent steps of `just check` run at the same time.
- The requirements tooling runs on okf-schema 0.19.0, and eight Dependabot updates are taken in.

</details>
