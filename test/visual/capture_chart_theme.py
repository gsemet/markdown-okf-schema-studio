"""Charts and diagrams take the theme's colours (CR-536), read from the drawn SVG of the `chartThemeChecks` scenarios.

Four checks on the figures of the fixture (a Vega-Lite heatmap, two Vega charts, a Mermaid Sankey and a
Mermaid treemap), on the preview and, for an `exportHtml` scenario, on the exported file opened with
JavaScript off:

- every heatmap cell lies between the low end of the ramp and the accent, and the legend gradient starts
  at the low end and ends at the accent;
- no treemap rectangle is near-black once its fill and its opacity are composed over the page background;
- no Tableau10 colour is left in the Sankey;
- the links of the Vega tree are stroked with the muted colour of the page (not Vega's default blue).

A Mermaid figure is an `<img src="data:image/svg+xml...">`: each one is opened as a document of its own, so
its style sheet applies, and its fills are read as the browser computes them.
"""

from __future__ import annotations

import re
import urllib.parse

from playwright.sync_api import Page

from capture_support import Failure

# The page colours a chart follows, as the browser resolves them to `rgb()`.
READ_THEME = """() => {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const rgb = (value) => { probe.style.color = ''; probe.style.color = value; return getComputedStyle(probe).color; };
  const style = getComputedStyle(document.body);
  const theme = {
    accent: rgb(style.getPropertyValue('--studio-textLink-foreground').trim()),
    background: style.backgroundColor,
    muted: rgb(style.getPropertyValue('--studio-descriptionForeground').trim()),
    rawMuted: style.getPropertyValue('--studio-descriptionForeground').trim(),
    rawAccent: style.getPropertyValue('--studio-textLink-foreground').trim(),
  };
  probe.remove();
  return theme;
}"""

# The Vega charts of the page: the fill of every cell (a rectangle mark), and the first gradient the
# chart refers to with the colours of its stops.
READ_CHARTS = """() => {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const rgb = (value) => { probe.style.color = ''; probe.style.color = value; return getComputedStyle(probe).color; };
  const charts = [...document.querySelectorAll('.myst-vega-diagram')].map((chart) => {
    const svg = chart.querySelector('.myst-vega-view > svg');
    if (!svg) return { state: chart.getAttribute('data-render-state'), drawn: false };
    const reference = [...svg.querySelectorAll('[fill]')].map((element) => element.getAttribute('fill') || '')
      .find((value) => /^url\\(.*#gradient_/.test(value)) || null;
    const gradient = reference ? document.getElementById(/#([^)\\s]+)\\)/.exec(reference)[1]) : null;
    return {
      state: chart.getAttribute('data-render-state'),
      drawn: true,
      cells: [...svg.querySelectorAll('g.mark-rect.role-mark path')].map((cell) => getComputedStyle(cell).fill),
      links: [...svg.querySelectorAll('g.mark-path.role-mark path')].map((link) => ({ stroke: getComputedStyle(link).stroke })),
      reference,
      stops: gradient ? [...gradient.querySelectorAll('stop')].map((stop) => rgb(stop.getAttribute('stop-color') || '')) : [],
    };
  });
  probe.remove();
  return charts;
}"""

# The Mermaid figures of the page: their state and their image.
READ_FIGURES = """() => [...document.querySelectorAll('.myst-mermaid-diagram')].map((diagram) => ({
  state: diagram.getAttribute('data-render-state'),
  src: diagram.querySelector('img.myst-mermaid-image')?.getAttribute('src') || '',
}))"""

# In the document of a treemap image: the fill and opacity of its sections and leaves.
READ_TREEMAP = """() => [...document.querySelectorAll('rect.treemapSection, rect.treemapLeaf')].map((rect) => {
  const style = getComputedStyle(rect);
  const box = rect.getBoundingClientRect();
  return { kind: rect.getAttribute('class') || '', fill: style.fill, opacity: Number(style.fillOpacity), width: box.width, height: box.height };
})"""

# In the document of a Sankey image: every colour of a fill, a stroke or a gradient stop.
READ_COLOURS = """() => {
  const colours = [];
  for (const element of document.querySelectorAll('*')) {
    const style = getComputedStyle(element);
    for (const value of [style.fill, style.stroke, style.stopColor]) colours.push(value);
  }
  return { colours, nodes: document.querySelectorAll('rect').length, links: document.querySelectorAll('path').length };
}"""

# d3's Tableau10, the colours Mermaid's Sankey draws with when nothing recolours it.
TABLEAU10 = {"#4e79a7", "#f28e2c", "#e15759", "#76b7b2", "#59a14f", "#edc949", "#af7aa1", "#ff9da7", "#9c755f", "#bab0ab"}

# Relative luminance below which a treemap rectangle reads as black on the page.
NEAR_BLACK = 0.03
# The tolerance of the heatmap luminance against its two ends, and of a channel against its expected value.
LUMINANCE_TOLERANCE = 0.01
CHANNEL_TOLERANCE = 2
# The muted colour a chart falls back to when the page sets no `--studio-descriptionForeground` (chartTheme.ts).
MUTED_FALLBACK = {"light": (0x6b, 0x6b, 0x6b), "dark": (0xa0, 0xa0, 0xa0)}
# Vega's own default stroke for a path mark, the colour the links had before the muted colour.
VEGA_DEFAULT_STROKE = (0x4c, 0x78, 0xa8)
# Share of the accent in the low end of a ramp (the rest is the page background), SwRS DIAG-123.
RAMP_LOW_ACCENT_SHARE = 0.1
RGB = re.compile(r"rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)")


# A mixed colour, as a Mermaid diagram computes some of its own: channels from 0 to 1.
SRGB = re.compile(r"color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*/\s*([\d.]+%?))?\s*\)")


def _rgb(colour: str) -> tuple[float, float, float] | None:
  """The channels, 0 to 255, of an `rgb()`, `rgba()` or `color(srgb ...)` colour as the browser computes it;
  None for anything else."""
  found = RGB.fullmatch(colour.strip())
  if found is not None:
    return (float(found.group(1)), float(found.group(2)), float(found.group(3)))
  mixed = SRGB.fullmatch(colour.strip())
  return None if mixed is None else (255 * float(mixed.group(1)), 255 * float(mixed.group(2)), 255 * float(mixed.group(3)))


def _luminance(channels: tuple[float, float, float]) -> float:
  """WCAG relative luminance, 0 to 1."""
  linear = [((value / 255) / 12.92) if value / 255 <= 0.04045 else (((value / 255) + 0.055) / 1.055) ** 2.4 for value in channels]
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def _hex(channels: tuple[float, float, float]) -> str:
  return "#" + "".join(f"{round(value):02x}" for value in channels)


def _near(actual: tuple[float, float, float], expected: tuple[float, float, float]) -> bool:
  return all(abs(first - second) <= CHANNEL_TOLERANCE for first, second in zip(actual, expected))


def check_figures(page: Page, where: str, theme: dict, fail, local_gradient: bool) -> None:
  """The four checks on the charts and diagrams of `page`, the preview or an exported file.
  `theme` holds the accent and the page background as `rgb()` read from the preview."""
  accent = _rgb(theme["accent"])
  background = _rgb(theme["background"])
  if accent is None or background is None:
    fail(f"{where}: the page gives no readable accent ({theme['rawAccent']!r}) or background ({theme['background']!r})")
    return
  low = tuple(back * (1 - RAMP_LOW_ACCENT_SHARE) + front * RAMP_LOW_ACCENT_SHARE for back, front in zip(background, accent))
  check_heatmap(page, where, accent, low, fail, local_gradient)
  muted = _rgb(theme["muted"]) if theme["rawMuted"] else MUTED_FALLBACK["dark" if _luminance(background) < 0.18 else "light"]
  check_tree_links(page, where, muted, fail)
  context = page.context.browser.new_context()
  try:
    scratch = context.new_page()
    check_mermaid(page, scratch, where, background, fail)
  finally:
    context.close()


def check_heatmap(page: Page, where: str, accent: tuple[float, float, float], low: tuple[float, float, float], fail, local_gradient: bool) -> None:
  charts = page.evaluate(READ_CHARTS)
  if len(charts) != 3 or not all(chart["drawn"] for chart in charts):
    fail(f"{where}: expected 3 drawn Vega charts, found {[(chart['state'], chart['drawn']) for chart in charts]}")
    return
  heatmaps = [chart for chart in charts if chart["reference"] is not None]
  if len(heatmaps) != 1:
    fail(f"{where}: expected one chart with a legend gradient (the heatmap), found {len(heatmaps)}")
    return
  heatmap = heatmaps[0]
  low_end, high_end = sorted([_luminance(low), _luminance(accent)])
  cells = [_rgb(fill) for fill in heatmap["cells"]]
  if len(cells) < 6 or any(cell is None for cell in cells):
    fail(f"{where}: the heatmap has {len(cells)} cells ({heatmap['cells'][:3]}), expected at least 6 with an rgb() fill")
  else:
    outside = [fill for fill, cell in zip(heatmap["cells"], cells)
               if not low_end - LUMINANCE_TOLERANCE <= _luminance(cell) <= high_end + LUMINANCE_TOLERANCE]
    if outside:
      fail(f"{where}: {len(outside)} heatmap cell(s) lie outside the ramp from {_hex(low)} to {_hex(accent)} "
           f"(luminance {low_end:.3f} to {high_end:.3f}): {outside}")
  if local_gradient and not heatmap["reference"].startswith("url(#"):
    fail(f"{where}: the legend gradient reference {heatmap['reference']!r} does not stay in the file")
  stops = [_rgb(stop) for stop in heatmap["stops"]]
  if len(stops) < 2 or any(stop is None for stop in stops):
    fail(f"{where}: the legend gradient has {len(stops)} readable stops")
    return
  if not _near(stops[0], low):
    fail(f"{where}: the first legend stop is {_hex(stops[0])}, the low end of the ramp is {_hex(low)}")
  if not _near(stops[-1], accent):
    fail(f"{where}: the last legend stop is {_hex(stops[-1])}, the accent is {_hex(accent)}")


def check_tree_links(page: Page, where: str, muted: tuple[float, float, float] | None, fail) -> None:
  """The Vega tree (the one chart drawn with path marks) strokes every link with the muted colour of the page."""
  if muted is None:
    fail(f"{where}: the page gives no readable muted colour")
    return
  trees = [chart for chart in page.evaluate(READ_CHARTS) if chart.get("links")]
  if len(trees) != 1:
    fail(f"{where}: expected one Vega chart with path links (the tree), found {len(trees)}")
    return
  links = trees[0]["links"]
  if len(links) < 5:
    fail(f"{where}: the tree has {len(links)} links, expected at least 5")
  strokes = [_rgb(link["stroke"]) for link in links]
  wrong = sorted({link["stroke"] for link, stroke in zip(links, strokes) if stroke is None or not _near(stroke, muted)})
  if wrong:
    fail(f"{where}: tree links are stroked {wrong}, the muted colour of the page is {_hex(muted)}"
         f"{' (Vega default)' if any(stroke is not None and _near(stroke, VEGA_DEFAULT_STROKE) for stroke in strokes) else ''}")


def check_mermaid(page: Page, scratch: Page, where: str, background: tuple[float, float, float], fail) -> None:
  figures = page.evaluate(READ_FIGURES)
  documents = {}
  for figure in figures:
    if figure["state"] in ("error", "unavailable") or not figure["src"].startswith("data:image/svg+xml"):
      fail(f"{where}: a Mermaid figure is {figure['state']!r} with no embedded SVG")
      continue
    role = re.search(r'aria-roledescription="([^"]*)"', urllib.parse.unquote(figure["src"].split(",", 1)[1]))
    documents.setdefault(role.group(1) if role else "", []).append(figure["src"])
  for role in ("sankey", "treemap"):
    if len(documents.get(role, [])) != 1:
      fail(f"{where}: expected one {role} image, found {len(documents.get(role, []))} (roles {sorted(documents)})")
      return
  scratch.goto(documents["treemap"][0])
  rectangles = scratch.evaluate(READ_TREEMAP)
  drawn = [rectangle for rectangle in rectangles if rectangle["width"] > 0 and rectangle["height"] > 0]
  if len(drawn) < 5:
    fail(f"{where}: the treemap has {len(drawn)} drawn rectangles, expected at least 5 (3 sections and leaves)")
  for rectangle in drawn:
    fill = _rgb(rectangle["fill"])
    if fill is None:
      fail(f"{where}: a treemap rectangle has no readable fill ({rectangle['fill']!r})")
      continue
    opacity = rectangle["opacity"]
    composed = tuple(opacity * front + (1 - opacity) * back for front, back in zip(fill, background))
    if _luminance(composed) < NEAR_BLACK:
      fail(f"{where}: a {rectangle['kind']} rectangle is near-black: fill {_hex(fill)} at opacity {opacity} "
           f"over the page is {_hex(composed)}, luminance {_luminance(composed):.3f} < {NEAR_BLACK}")
  scratch.goto(documents["sankey"][0])
  sankey = scratch.evaluate(READ_COLOURS)
  if sankey["nodes"] < 3 or sankey["links"] < 3:
    fail(f"{where}: the Sankey has {sankey['nodes']} nodes and {sankey['links']} links, expected at least 3 of each")
  text = urllib.parse.unquote(documents["sankey"][0].split(",", 1)[1]).lower()
  found = sorted({colour for colour in TABLEAU10 if colour in text}
                 | {_hex(channels) for channels in map(_rgb, sankey["colours"]) if channels is not None and _hex(channels) in TABLEAU10})
  if found:
    fail(f"{where}: the Sankey still holds Tableau10 colours {found}")


# @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
# @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
# @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
def check_chart_theme(page: Page, scenario: dict, failures: list[Failure]) -> None:
  """The heatmap between the ends of its ramp, the treemap not near-black, the Sankey with no Tableau10
  colour and the Vega tree's links in the muted colour, read from the drawn SVG of the page; the exported file of an `exportHtml` scenario is read the same
  way by `check_chart_theme_export`, called from `check_export_html`."""
  if not scenario.get("chartThemeChecks"):
    return

  def fail(detail: str) -> None:
    failures.append(Failure(scenario["page"], f"{scenario['id']} {detail}"))

  check_figures(page, "preview", page.evaluate(READ_THEME), fail, local_gradient=False)


# @tests_req SwRS-MDOKFSTUDIO-DIAG-027#S1
def check_chart_theme_export(page: Page, export: Page, fail) -> None:
  """The same four checks on the file exported from `page`, opened with JavaScript off: the legend
  gradient refers to a gradient of the file, and the colours are the preview's."""
  check_figures(export, "export", page.evaluate(READ_THEME), fail, local_gradient=True)
