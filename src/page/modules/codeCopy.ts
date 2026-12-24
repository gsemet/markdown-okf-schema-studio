// @implements_req SwRS-MDOKFSTUDIO-GFM-010
import { inAdded, type ContentChange } from "./contentChange";

/**
 * Copy button over the hovered or keyboard-focused code block. Each code block of the preview is a
 * tab stop; focusing it shows the button, Tab moves to the button and Enter or Space copies.
 */
export function installCodeCopy(
  document: Document,
  window: Window & typeof globalThis,
  post: (text: string, done: (result: { ok?: boolean; reason?: string }) => void, userGesture: boolean) => void,
  /** Runs a scroll the page makes on purpose: the one to the block Shift+Tab goes back to. */
  ownScroll: (run: () => void) => void = (run) => run(),
): { hide(): void; refresh(change?: ContentChange): void } {
  const contentId = "sphinx-myst-preview-content";
  const size = 26;
  const inset = 6;
  const minimumVisibleHeight = 30;
  const copyIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/>'
    + '<path d="M10.5 3.5v-.5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5"/></svg>';
  const checkIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>';
  // Created on the first hover, so a page nobody points a code block on carries no extra element.
  let button: HTMLButtonElement | undefined;
  let current: Element | undefined;
  let copiedTimer: number | undefined;
  let settleTimer: number | undefined;
  let pointerX = 0;
  let pointerY = 0;

  const refusedIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  // Counts the clicks: an answer of an older click, or of a block left since, shows nothing.
  let clickSequence = 0;

  const resetCopied = (): void => {
    clickSequence++;
    if (copiedTimer !== undefined) window.clearTimeout(copiedTimer);
    copiedTimer = undefined;
    if (!button) return;
    button.setAttribute("aria-label", "Copy code");
    button.removeAttribute("title");
    button.innerHTML = copyIcon;
  };
  // The latest element the pointer went to, until the next frame shows or hides the button for it.
  // What acts on the button directly drops that move (show, hide) or applies it first.
  let pointed: { target: EventTarget | null } | undefined;
  let pointFrame: number | undefined;
  const hide = (): void => {
    pointed = undefined;
    current = undefined;
    if (button) button.hidden = true;
    resetCopied();
  };
  const isButton = (node: unknown): boolean =>
    !!button && node instanceof Element && (node === button || button.contains(node));
  const createButton = (): HTMLButtonElement => {
    const created = document.createElement("button");
    created.setAttribute("type", "button");
    created.setAttribute("data-sphinx-preview-code-copy", "");
    created.setAttribute("aria-label", "Copy code");
    created.innerHTML = copyIcon;
    created.hidden = true;
    document.body.appendChild(created);
    created.addEventListener("mousedown", (event) => event.preventDefault());
    created.addEventListener("click", (event) => {
      event.stopPropagation();
      const pre = current;
      if (!pre) return;
      // A click the user made (`isTrusted`); a script's dispatched click is not one.
      const userGesture = event.isTrusted === true;
      resetCopied();
      const mine = clickSequence;
      // "Copied" only when the host says the clipboard was written; otherwise its reason.
      post(textOf(pre), (result) => {
        if (mine !== clickSequence) return;
        const copied = result.ok === true;
        const label = copied ? "Copied" : (result.reason || "Could not copy.");
        created.setAttribute("aria-label", label);
        if (copied) created.removeAttribute("title");
        else created.setAttribute("title", label);
        created.innerHTML = copied ? checkIcon : refusedIcon;
        copiedTimer = window.setTimeout(resetCopied, copied ? 1500 : 3000);
      }, userGesture);
    });
    return created;
  };
  // @implements_req SwRS-MDOKFSTUDIO-GFM-011
  // Raw code. Wrapped blocks (diff, line numbers, emphasized lines) hold one span per line, each
  // ending with its own newline (older markup has none): the lines are joined again with exactly one
  // newline each, and the trailing newline matches plain blocks. A line number is generated content
  // (a CSS pseudo-element), so it is never part of the text.
  const textOf = (pre: Element): string => {
    const code = pre.querySelector("code");
    if (!code) return pre.textContent ?? "";
    const lines = Array.from(code.children).filter((child) => child.classList.contains("myst-code-line"));
    if (lines.length === 0) return code.textContent ?? "";
    return lines.map((line) => (line.textContent ?? "").replace(/\n$/u, "")).join("\n") + "\n";
  };
  const blockOf = (node: unknown): Element | undefined => {
    if (!(node instanceof Element)) return undefined;
    const pre = node.closest("pre");
    const content = document.getElementById(contentId);
    if (!pre || !content || !content.contains(pre)) return undefined;
    if (pre.getAttribute("data-sphinx-preview-editing") === "true"
      || pre.closest(".myst-mermaid-figure, .myst-plantuml-figure, .myst-vega-figure, .myst-diagram-figure, [data-sphinx-preview-block-editor]")) {
      return undefined;
    }
    return pre;
  };
  // @implements_req SwRS-MDOKFSTUDIO-GFM-010
  // Makes every copyable block a tab stop; run again after the content is replaced.
  const refresh = (change?: ContentChange): void => {
    const content = document.getElementById(contentId);
    if (!content) return;
    // A block a patch kept is a tab stop already: only the blocks it made are looked at.
    for (const pre of change && !change.whole ? inAdded(change, "pre") : Array.from(content.querySelectorAll("pre"))) {
      if (blockOf(pre) && !pre.hasAttribute("tabindex")) pre.setAttribute("tabindex", "0");
    }
  };
  const place = (): void => {
    const pre = current;
    if (!pre || !pre.isConnected || pre.getAttribute("data-sphinx-preview-editing") === "true") {
      hide();
      return;
    }
    const control = (button ??= createButton());
    const bounds = pre.getBoundingClientRect();
    let usableTop = Math.max(bounds.top, 0);
    const band = document.querySelector("[data-sphinx-preview-sticky-headings]");
    if (band && !(band as HTMLElement).hidden) {
      const bandBounds = band.getBoundingClientRect();
      if (Number.isFinite(bandBounds.bottom)) usableTop = Math.max(usableTop, bandBounds.bottom);
    }
    const visibleBottom = Math.min(bounds.bottom, window.innerHeight);
    if (visibleBottom - usableTop < minimumVisibleHeight) {
      // Hidden for now; it comes back when the block scrolls into view again.
      control.hidden = true;
      return;
    }
    let top = usableTop + inset;
    let left = Math.min(bounds.right, window.innerWidth) - inset - size;
    const toolbar = document.querySelector("[data-sphinx-preview-toolbar]");
    const controls = toolbar?.getBoundingClientRect();
    if (controls && Number.isFinite(controls.bottom) && controls.width > 0
      && left < controls.right && left + size > controls.left && top < controls.bottom + 4) {
      top = controls.bottom + 4;
    }
    if (top + size > visibleBottom) {
      control.hidden = true;
      return;
    }
    control.style.setProperty("top", `${Math.round(top)}px`);
    control.style.setProperty("left", `${Math.round(Math.max(0, left))}px`);
    control.hidden = false;
  };
  const show = (pre: Element): void => {
    pointed = undefined;
    if (current !== pre) resetCopied();
    current = pre;
    place();
  };

  const pointTo = (target: EventTarget | null): void => {
    if (isButton(target)) return;
    const pre = blockOf(target);
    if (!pre) {
      if (current) hide();
    } else if (pre !== current || !button || button.hidden) {
      show(pre);
    }
  };
  const applyPointer = (): void => {
    const waiting = pointed;
    pointed = undefined;
    if (waiting) pointTo(waiting.target);
  };
  // @implements_req SwRS-MDOKFSTUDIO-GFM-010
  // The pointer crosses many elements between two frames: the button follows the latest of them,
  // once per frame.
  const pointAtFrame = (target: EventTarget | null): void => {
    pointed = { target };
    if (pointFrame !== undefined) return;
    pointFrame = window.requestAnimationFrame(() => {
      pointFrame = undefined;
      applyPointer();
    });
  };
  document.addEventListener("mouseover", (event) => pointAtFrame(event.target));
  document.addEventListener("mouseout", (event) => {
    const related = event.relatedTarget;
    if (isButton(related)) return;
    if (related instanceof Element && current && current.contains(related)) return;
    // A pointer that left the window goes to no element: the button goes at once.
    if (related) pointAtFrame(related);
    else hide();
  });
  document.addEventListener("mousemove", (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    pointAtFrame(event.target);
  }, { passive: true });
  // Keyboard path: focusing a block reveals the button, Tab goes on to it, Shift+Tab comes back.
  document.addEventListener("focusin", (event) => {
    if (isButton(event.target)) return;
    const pre = blockOf(event.target);
    if (pre && pre === event.target) show(pre);
  });
  document.addEventListener("focusout", (event) => {
    applyPointer();
    const related = event.relatedTarget;
    if (isButton(related) || (related instanceof Element && current && current.contains(related))) return;
    if (current && event.target === button && related === current) return;
    hide();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
    applyPointer();
    if (!current || !button || button.hidden) return;
    if (!event.shiftKey && event.target === current) {
      event.preventDefault();
      button.focus();
    } else if (event.shiftKey && isButton(event.target)) {
      event.preventDefault();
      // @implements_req SwRS-MDOKFSTUDIO-WORK-020
      ownScroll(() => (current as HTMLElement).focus());
    }
  });
  // Scroll events can arrive several times per frame; the three rect reads and the style writes of
  // `place` run once per frame, for the position the block has then.
  let placeFrame: number | undefined;
  const placeOnFrame = (): void => {
    if (placeFrame !== undefined) return;
    placeFrame = window.requestAnimationFrame(() => {
      placeFrame = undefined;
      if (current) place();
    });
  };
  window.addEventListener("scroll", () => {
    if (!current) return;
    placeOnFrame();
    if (settleTimer !== undefined) window.clearTimeout(settleTimer);
    // When scrolling stops, the button stays only if the pointer is still over its block.
    settleTimer = window.setTimeout(() => {
      settleTimer = undefined;
      if (!current) return;
      // Keyboard focus on the block or the button keeps the button, wherever the pointer rests.
      const active = document.activeElement;
      if (active && (active === current || isButton(active))) {
        place();
        return;
      }
      const under = document.elementFromPoint(pointerX, pointerY);
      if (isButton(under)) return;
      const pre = blockOf(under);
      if (pre === current) place();
      else hide();
    }, 120);
  }, { passive: true, capture: true });
  window.addEventListener("resize", () => {
    if (current) place();
  }, { passive: true });

  // A click inside the hovered block may open its editor: the button goes away and comes back
  // with the next pointer move over a block that is not being edited.
  document.addEventListener("click", (event) => {
    applyPointer();
    if (current && !isButton(event.target) && event.target instanceof Element && current.contains(event.target)) {
      hide();
    }
  });

  refresh();
  return { hide, refresh };
}
