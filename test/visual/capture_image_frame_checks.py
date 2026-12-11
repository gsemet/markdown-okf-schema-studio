"""Frames drawn on pictures (CR 590), in the screenshot campaign: native sizes of the SVG cases and
the same native frame at every zoom and width mode, saved frames over the same area of their picture."""

from __future__ import annotations

from playwright.sync_api import Page

from capture_support import Failure

NEXT_FRAMES = "() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))"
ROOT = "#sphinx-myst-preview-content"

# The picture, its native size and the target that its drag must post (None: it takes no frame).
PICTURES: list[tuple[str, tuple[int, int] | None]] = [
  ('img[alt="size"]', (800, 400)),
  ('img[alt="viewbox"]', (300, 120)),
  ('img[alt="none"]', (300, 150)),
  ('img[alt="png"]', (96, 96)),
  ('svg[aria-label="inline-viewbox"]', (400, 200)),
  ('svg[aria-label="inline-size"]', (400, 200)),
  ('svg[aria-label="inline-none"]', None),
  ('img[alt="narrow"]', (300, 120)),
]

# The frames of the thread of the fixture, as fractions of its picture, which measures 300x120.
SAVED = [(0.1, 0.1, 0.25, 0.2), (0.5, 0.5, 1 / 3, 0.4)]

# The box of a picture where it is drawn: an `<img>` fills its box, an inline SVG keeps its ratio.
DRAWN_AREA = """([selector, native]) => {
  const element = document.querySelector('#sphinx-myst-preview-content ' + selector);
  element.scrollIntoView({block: 'center'});
  const box = element.getBoundingClientRect();
  if (element.tagName === 'IMG' || !native) return {left: box.left, top: box.top, width: box.width, height: box.height};
  const scale = Math.min(box.width / native[0], box.height / native[1]);
  const width = native[0] * scale;
  const height = native[1] * scale;
  return {left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height};
}"""

PAGE_SHAPE = """() => {
  const root = document.querySelector('#sphinx-myst-preview-content');
  return {
    text: root.textContent,
    sizes: [...root.querySelectorAll('img, svg')].map(e => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }),
  };
}"""

ANSWER = """() => {
  const ready = window.visualMessages.find(m => m.type === 'previewReady');
  window.dispatchEvent(new MessageEvent('message', {data: {type: 'previewCommentResult', kind: 'create', ok: true,
    documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId}}));
}"""


def _draw(page: Page, selector: str, native: tuple[int, int] | None) -> dict:
  area = page.evaluate(DRAWN_AREA, [selector, native])
  page.evaluate(NEXT_FRAMES)
  area = page.evaluate(DRAWN_AREA, [selector, native])
  page.mouse.move(area["left"] + area["width"] * 0.1, area["top"] + area["height"] * 0.2)
  page.mouse.down()
  page.mouse.move(area["left"] + area["width"] * 0.6, area["top"] + area["height"] * 0.7, steps=4)
  page.mouse.up()
  page.evaluate(NEXT_FRAMES)
  return area


def _check_drag(page: Page, selector: str, native: tuple[int, int] | None, when: str, failures: list[Failure], name: str) -> None:
  shape = page.evaluate(PAGE_SHAPE)
  area = _draw(page, selector, native)
  box = page.locator("[data-okf-comment-compose]")
  if native is None:
    if box.count():
      failures.append(Failure(name, f"{when}: {selector} has no native size and must take no frame"))
      page.click("[data-okf-comment-compose-cancel]")
    return
  if box.count() != 1:
    failures.append(Failure(name, f"{when}: a drag on {selector} opened no Comment box"))
    return
  after = page.evaluate(PAGE_SHAPE)
  if after != shape:
    failures.append(Failure(name, f"{when}: a drag on {selector} changed the size of a picture or the text"))
  page.fill("[data-okf-comment-compose-input]", "Look here.")
  page.click("[data-okf-comment-compose-save]")
  message = page.evaluate("window.visualMessages.filter(m => m.type === 'previewCommentCreate').at(-1)")
  page.evaluate(ANSWER)
  page.wait_for_function("document.querySelector('[data-okf-comment-compose]') === null")
  target = (message or {}).get("target")
  if not target or (target["width"], target["height"]) != native or len(target["frames"]) != 1:
    failures.append(Failure(name, f"{when}: {selector} must post one frame on a {native} picture: {target}"))
    return
  frame = target["frames"][0]
  expected = {"x": native[0] * 0.1, "y": native[1] * 0.2, "width": native[0] * 0.5, "height": native[1] * 0.5}
  # One and a half CSS pixels, in the native pixels of the picture.
  tolerance = 1.5 * native[0] / area["width"]
  if any(abs(frame[key] - expected[key]) > tolerance for key in expected):
    failures.append(Failure(name, f"{when}: the frame of {selector} is not the drawn area: {frame}, expected {expected}"))


def _check_saved(page: Page, when: str, failures: list[Failure], name: str) -> None:
  area = page.evaluate(DRAWN_AREA, ['img[alt="saved"]', (300, 120)])
  page.evaluate(NEXT_FRAMES)
  area = page.evaluate(DRAWN_AREA, ['img[alt="saved"]', (300, 120)])
  frames = page.evaluate("""() => [...document.querySelectorAll('[data-okf-comment-frame]')].map(e => {
    const b = e.getBoundingClientRect(); return {left: b.left, top: b.top, width: b.width, height: b.height}; })""")
  if len(frames) != len(SAVED):
    failures.append(Failure(name, f"{when}: the saved thread must show {len(SAVED)} frames, not {len(frames)}"))
    return
  for frame, (x, y, width, height) in zip(sorted(frames, key=lambda f: f["left"]), SAVED):
    expected = {"left": area["left"] + x * area["width"], "top": area["top"] + y * area["height"],
                "width": width * area["width"], "height": height * area["height"]}
    if any(abs(frame[key] - expected[key]) > 1.5 for key in expected):
      failures.append(Failure(name, f"{when}: a saved frame is not over its area: {frame}, expected {expected}"))


def _zoom(page: Page, percent: int) -> None:
  """Steps the zoom buttons from the current level to `percent`."""
  while True:
    current = page.evaluate("Number(document.documentElement.getAttribute('data-sphinx-preview-zoom') || 100)")
    if current == percent:
      return
    page.click("[data-sphinx-preview-zoom-in]" if current < percent else "[data-sphinx-preview-zoom-out]")
    page.evaluate(NEXT_FRAMES)


# @tests_req SwRS-MDOKFSTUDIO-REVIEW-247#S2
# @tests_req SwRS-MDOKFSTUDIO-REVIEW-247#S3
def check_image_frames(page: Page, scenario: dict, failures: list[Failure]) -> None:
  """The same drag posts the same native frame at 70 % and 200 % and in each width mode."""
  if not scenario.get("imageFrameChecks"):
    return
  name = scenario["page"]
  page.wait_for_selector("[data-okf-comment-frame]")

  def check_all(when: str) -> None:
    for selector, native in PICTURES:
      _check_drag(page, selector, native, when, failures, name)
    _check_saved(page, when, failures, name)

  for percent in (70, 200, 100):
    _zoom(page, percent)
    check_all(f"zoom {percent} %")
  toggle = page.locator("[data-sphinx-preview-width-toggle]")
  for _ in range(3):
    toggle.click()
    page.evaluate(NEXT_FRAMES)
    mode = page.evaluate("document.documentElement.getAttribute('data-sphinx-preview-width')")
    check_all(f"width {mode}")
  page.evaluate("window.scrollTo(0, 0)")
