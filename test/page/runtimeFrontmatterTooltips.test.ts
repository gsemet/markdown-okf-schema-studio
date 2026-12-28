import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement } from "./runtimeHarness";

/** Frontmatter link tooltips (features/linkTooltip.ts) and the properties table issue badge. */

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S1
// @tests_req SwRS-MDOKFSTUDIO-FM-016#S8
test("frontmatter tooltips preserve exact safe text and restore accessible metadata on dismissal", () => {
  for (const dismissal of ["leave", "blur", "scroll", "resize", "outside", "Escape", "refresh", "pagehide", "beforeunload"]) {
    const harness = createRuntimeHarness({ viewportHeight: 600, controlsHeight: 116 });
    const title = "fields.path: <script>alert('unsafe')</script>\nFull stakeholder fields";
    const link = new RuntimeElement({
      class: "okf-frontmatter-link", title, "aria-describedby": "existing-description",
    }, harness.windowState, 90, 20, "a");
    link.getBoundingClientRect = () => ({ top: 90, bottom: 110, left: 340, width: 20, height: 20 });
    harness.dispatchDocument(dismissal === "leave" ? "mouseover" : "focusin", { target: link });
    const tooltip = harness.createdElements.find((element) => element.className === "sphinx-preview-link-tooltip");
    assert.ok(tooltip);
    assert.equal(tooltip.getAttribute("role"), "tooltip");
    assert.equal(tooltip.textContent, title);
    assert.equal(tooltip.innerHTML, "");
    assert.equal(link.getAttribute("title"), null);
    assert.equal(link.getAttribute("aria-describedby"), "existing-description " + tooltip.getAttribute("id"));
    assert.equal(tooltip.parentElement, harness.body);
    assert.equal(tooltip.style.getPropertyValue("top"), "124px");
    assert.equal(tooltip.style.getPropertyValue("left"), "152px");
    assert.equal(tooltip.style.getPropertyValue("max-width"), "344px");
    assert.equal(tooltip.style.getPropertyValue("max-height"), "468px");
    harness.dispatchDocument("mouseover", { target: link });
    assert.equal(harness.createdElements.filter((element) => element.className === tooltip.className).length, 1);
    harness.flushFrames(); // A scroll reported before the next frame is the focus's own, not a dismissal.
    if (dismissal === "leave") harness.dispatchDocument("mouseout", { target: link });
    else if (dismissal === "blur") harness.dispatchDocument("focusout", { target: link });
    else if (dismissal === "outside") harness.dispatchDocument("pointerdown", { target: harness.body });
    else if (dismissal === "Escape") harness.dispatchDocument("keydown", { key: "Escape" });
    else if (dismissal === "refresh") harness.refreshButton.dispatch("click");
    else harness.dispatchWindow(dismissal);
    assert.equal(link.getAttribute("title"), title, dismissal);
    assert.equal(link.getAttribute("aria-describedby"), "existing-description", dismissal);
    assert.ok(!harness.body.contains(tooltip), dismissal);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S3
// @tests_req SwRS-MDOKFSTUDIO-FM-015#S6
// @tests_req SwRS-MDOKFSTUDIO-FM-016#S7
test("an invalid link span shows its full message in a tooltip on keyboard focus", () => {
  const harness = createRuntimeHarness({ viewportHeight: 600, controlsHeight: 116 });
  const title = "[E10] target 'missing.py' does not resolve to a file";
  const span = new RuntimeElement({
    class: "okf-frontmatter-link okf-link-invalid", "data-okf-link-status": "invalid", tabindex: "0", title,
  }, harness.windowState, 160, 20, "span");
  harness.dispatchDocument("focusin", { target: span });
  const tooltip = harness.createdElements.at(-1)!;
  assert.equal(tooltip.getAttribute("role"), "tooltip");
  assert.equal(tooltip.textContent, title);
  assert.equal(span.getAttribute("title"), null);
  harness.dispatchDocument("focusout", { target: span });
  assert.equal(span.getAttribute("title"), title);
  assert.ok(!harness.body.contains(tooltip));
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S7
test("a pending link never opens a tooltip", () => {
  const harness = createRuntimeHarness({ viewportHeight: 600, controlsHeight: 116 });
  const span = new RuntimeElement({
    class: "okf-frontmatter-link okf-link-pending", "data-okf-link-status": "pending", title: "Loading linked file",
  }, harness.windowState, 160, 20, "span");
  const before = harness.createdElements.length;
  harness.dispatchDocument("focusin", { target: span });
  assert.equal(harness.createdElements.length, before);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-010#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-010#S3
test("the badge click scrolls to and focuses the first issue row and highlights it briefly", () => {
  const harness = createRuntimeHarness({ viewportHeight: 600 });
  harness.frontmatterRow.setAttribute("class", "okf-error okf-known");
  const badge = new RuntimeElement({ "data-okf-badge": "" }, harness.windowState, 0, 20, "button");
  let prevented = false;
  harness.windowState.scrollY = 900;
  harness.dispatchDocument("click", { target: badge, preventDefault: () => { prevented = true; } });
  assert.ok(prevented);
  assert.equal(harness.frontmatterValueCell.getAttribute("data-okf-issue-highlight"), "true");
  assert.equal(harness.frontmatterValueCell.focusOptions !== undefined || harness.windowState.scrollY !== 900, true);
  harness.flushTimers();
  assert.equal(harness.frontmatterValueCell.getAttribute("data-okf-issue-highlight"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-010#S4
test("the badge click with only an info row scrolls nothing and highlights nothing", () => {
  const harness = createRuntimeHarness({ viewportHeight: 600 });
  // The table's info row has no field name: only a selector which does not ask for one finds it.
  const [info, query] = [new RuntimeElement({}, harness.windowState, 0, 20, "tr"), harness.document.querySelector as (s: string) => unknown];
  harness.document.querySelector = (selector: string) => query(selector) ?? (/(^|,)\s*(tr)?\.okf-info/u.test(selector) ? info : null);
  const badge = new RuntimeElement({ "data-okf-badge": "" }, harness.windowState, 0, 20, "button");
  harness.windowState.scrollY = 900;
  harness.dispatchDocument("click", { target: badge, preventDefault: () => undefined });
  assert.equal(harness.windowState.scrollY, 900);
  assert.equal(harness.frontmatterValueCell.getAttribute("data-okf-issue-highlight"), null);
  assert.equal(harness.frontmatterValueCell.focusOptions, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-021#S3
// @tests_req SwRS-MDOKFSTUDIO-FM-019#S3
test("the badge click expands a table that started collapsed from the carried state and reports it", () => {
  const harness = createRuntimeHarness({ viewportHeight: 600, carriedView: { frontmatterCollapsed: true } });
  harness.frontmatterRow.setAttribute("class", "okf-error okf-known");
  const badge = new RuntimeElement({ "data-okf-badge": "" }, harness.windowState, 0, 20, "button");
  assert.equal(harness.frontmatterToggleButton.getAttribute("aria-expanded"), "false");
  harness.dispatchDocument("click", { target: badge, preventDefault: () => undefined });
  assert.equal(harness.frontmatterToggleButton.getAttribute("aria-expanded"), "true");
  const report = harness.messages.at(-1);
  assert.equal(report?.type, "previewState");
  assert.equal(report?.frontmatterCollapsed, false);
  assert.equal(report?.viewToggle, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S7
test("switching frontmatter tooltip links removes the old tooltip and absent ARIA metadata", () => {
  const harness = createRuntimeHarness({ viewportHeight: 600, viewportWidth: 900, controlsHeight: 116 });
  const first = new RuntimeElement({ class: "okf-frontmatter-link", title: "First fields" },
    harness.windowState, 160, 20, "a");
  const second = new RuntimeElement({ class: "okf-frontmatter-link", title: "Second fields" },
    harness.windowState, 590, 20, "a");
  harness.dispatchDocument("mouseover", { target: first });
  const firstTooltip = harness.createdElements.at(-1)!;
  assert.equal(firstTooltip.style.getPropertyValue("top"), "188px", "below a link near the middle");
  assert.equal(firstTooltip.style.getPropertyValue("max-width"), "480px");
  harness.dispatchDocument("focusin", { target: second });
  const secondTooltip = harness.createdElements.at(-1)!;
  assert.ok(!harness.body.contains(firstTooltip));
  assert.equal(first.getAttribute("title"), "First fields");
  assert.equal(first.getAttribute("aria-describedby"), null);
  assert.equal(secondTooltip.textContent, "Second fields");
  assert.equal(secondTooltip.style.getPropertyValue("top"), "582px", "above a link at the bottom, under the toolbar");
  harness.dispatchDocument("focusout", { target: second });
  assert.equal(second.getAttribute("aria-describedby"), null);
  assert.ok(!harness.body.contains(secondTooltip));
});
