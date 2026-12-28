/**
 * The custom tooltip of frontmatter links: every link that is not still resolving (valid anchors,
 * and invalid or unavailable spans, which are keyboard-focusable) shows its title in a tooltip
 * placed below the link (above when there is no room), clear of the toolbar.
 */

/** Every frontmatter link that is not still resolving. */
const LINK_TOOLTIP_SELECTOR = ".okf-frontmatter-link:not([data-okf-link-status=\"pending\"])";
/** Every frontmatter link, pending ones included, and a row of the properties table. */
const LINK_SELECTOR = ".okf-frontmatter-link";
const FIELD_ROW_SELECTOR = "tr[data-okf-field]";

/** The link tooltip of a page. */
export interface LinkTooltip {
  /** Closes the open tooltip, if any, and gives the link its title back. */
  close(): void;
  /**
   * Called before a swap that may remove the focused frontmatter link; the result, called after it,
   * gives the link at the same place the focus, and the tooltip if it was shown or still to come.
   * Undefined when no link has the focus.
   */
  keepFocus(): (() => void) | undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-FM-016
/** Shows the tooltip on hover and focus; a later scroll, resizing, Escape and leaving the page close it. */
export function installLinkTooltip(document: Document, window: Window & typeof globalThis): LinkTooltip {
  let closeLinkTooltip = (): void => {};
  let placeLinkTooltip = (): void => {};
  // Set from a focus until the next frame: a scroll reported then is the one that brings the link
  // into view (the browser makes it after the focus events) or one made before the focus.
  let focusScroll = false;
  // True from a focus until Escape or a scroll of the reader: a link still resolving has no tooltip
  // to close, so this says whether it gets one once resolved.
  let tooltipDue = false;
  let tooltipLink: Element | undefined;
  let linkTooltipSequence = 0;
  const linkOf = (target: EventTarget | null): Element | null | undefined =>
    (target as Element | null)?.closest?.(LINK_TOOLTIP_SELECTOR);

  function showLinkTooltip(target: EventTarget | null): void {
    const link = linkOf(target);
    if (!link || link === tooltipLink) return;
    closeLinkTooltip();
    const title = link.getAttribute("title");
    if (title === null) return;
    const describedBy = link.getAttribute("aria-describedby");
    const tooltip = document.createElement("div");
    const id = "sphinx-preview-link-tooltip-" + (++linkTooltipSequence);
    tooltip.className = "sphinx-preview-link-tooltip";
    tooltip.setAttribute("id", id);
    tooltip.setAttribute("role", "tooltip");
    tooltip.textContent = title;
    link.removeAttribute("title");
    link.setAttribute("aria-describedby", describedBy ? describedBy + " " + id : id);
    tooltipLink = link;
    closeLinkTooltip = () => {
      tooltip.remove();
      link.setAttribute("title", title);
      if (describedBy === null) link.removeAttribute("aria-describedby");
      else link.setAttribute("aria-describedby", describedBy);
      tooltipLink = undefined;
      closeLinkTooltip = () => {};
      placeLinkTooltip = () => {};
    };
    document.body.appendChild(tooltip);
    placeLinkTooltip = () => place(link, tooltip);
    placeLinkTooltip();
  }

  function place(link: Element, tooltip: HTMLElement): void {
    const margin = 8;
    const controlsHeight = Number.parseFloat(window.getComputedStyle?.(document.documentElement)
      ?.getPropertyValue?.("--sphinx-preview-controls-height")) || 116;
    const minimumTop = controlsHeight + margin;
    tooltip.style.setProperty("max-width", Math.max(1, Math.min(480, window.innerWidth - margin * 2)) + "px");
    tooltip.style.setProperty("max-height", Math.max(1, window.innerHeight - minimumTop - margin) + "px");
    const linkRect = link.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const below = linkRect.bottom + margin;
    const preferredTop = below + tooltipRect.height <= window.innerHeight - margin
      ? below : linkRect.top - tooltipRect.height - margin;
    tooltip.style.setProperty("left", Math.max(margin, Math.min(
      linkRect.left, window.innerWidth - tooltipRect.width - margin,
    )) + "px");
    tooltip.style.setProperty("top", Math.max(minimumTop, Math.min(
      preferredTop, window.innerHeight - tooltipRect.height - margin,
    )) + "px");
  }

  function focusLinkTooltip(target: EventTarget | null): void {
    showLinkTooltip(target);
    if (!(target as Element | null)?.closest?.(LINK_SELECTOR)) return;
    tooltipDue = true;
    focusScroll = true;
    window.requestAnimationFrame(() => { focusScroll = false; });
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-016
  // A new properties table replaces the link that has the focus: the link at the same place in the
  // same field takes it back. Not when the keyboard is elsewhere, such as in the text editor.
  function keepFocus(): (() => void) | undefined {
    const active = document.activeElement;
    const row = active?.classList?.contains("okf-frontmatter-link") ? active.closest(FIELD_ROW_SELECTOR) : null;
    if (!active || !row || document.hasFocus?.() === false) return undefined;
    const reopen = active === tooltipLink
      || (tooltipDue && active.getAttribute("data-okf-link-status") === "pending");
    const field = row.getAttribute("data-okf-field");
    const position = Array.from(row.querySelectorAll(LINK_SELECTOR)).indexOf(active);
    return () => {
      const link = Array.from(document.querySelectorAll(FIELD_ROW_SELECTOR))
        .find((candidate) => candidate.getAttribute("data-okf-field") === field)
        ?.querySelectorAll<HTMLElement>(LINK_SELECTOR)[position];
      if (!link) return;
      link.focus({ preventScroll: true });
      // The focus event of a replaced link has opened the tooltip; a link left in place got none.
      if (reopen) focusLinkTooltip(link);
      else closeLinkTooltip();
      tooltipDue = reopen;
    };
  }

  function leaveLinkTooltip(event: Event): void {
    if (tooltipLink && linkOf(event.target) === tooltipLink
      && !tooltipLink.contains((event as MouseEvent).relatedTarget as Node | null)) closeLinkTooltip();
  }

  document.addEventListener("mouseover", (event) => showLinkTooltip(event.target));
  document.addEventListener("focusin", (event) => focusLinkTooltip(event.target));
  document.addEventListener("mouseout", leaveLinkTooltip);
  document.addEventListener("focusout", leaveLinkTooltip);
  document.addEventListener("pointerdown", (event) => {
    if (linkOf(event.target) !== tooltipLink) closeLinkTooltip();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    tooltipDue = false;
    closeLinkTooltip();
  });
  window.addEventListener("scroll", () => {
    if (focusScroll) {
      placeLinkTooltip();
      return;
    }
    tooltipDue = false;
    closeLinkTooltip();
  }, true);
  window.addEventListener("resize", () => closeLinkTooltip());
  window.visualViewport?.addEventListener("resize", () => closeLinkTooltip());
  window.addEventListener("pagehide", () => closeLinkTooltip());
  window.addEventListener("beforeunload", () => closeLinkTooltip());
  return { close: () => closeLinkTooltip(), keepFocus };
}
