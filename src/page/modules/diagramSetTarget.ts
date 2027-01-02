/**
 * "Set target" on an element of a diagram (CR 698): the button beside Comment that gives the thread
 * of the popover the picked element. As the one of a code passage (codeRetarget.ts), it waits for the
 * host's answer, disabled, and shows a refusal, or a missing answer, beside it.
 */

import type { DiagramTarget } from "../../core/comments/diagramTarget";
import { RETARGET } from "./codeRetarget";
import { ANSWER_TIMEOUT_MS } from "./gripDrag";

/** The value of the attribute that tells this button from the one of a code passage. */
export const ELEMENT_RETARGET = `[${RETARGET}="element"]`;
// Where the button sits beside the tooltip of the element, whose sides it is given.
const GAP = 6;
/** The room the tooltip needs on its left for the button to stand there rather than on its right. */
export const ROOM_ON_THE_LEFT = 120;

/** A thread the picked element can be given to, and the target that names it. */
export interface ElementOffer {
  key: string;
  /** The ID the host knows the thread by. */
  hostId: string;
  target: DiagramTarget;
  /** Where the tooltip of the element sits now, which the control stands beside. */
  place(): { left: number; top: number; right: number };
}

export function createElementSetTarget(
  document: Document,
  window: Window & typeof globalThis,
  send: (threadId: string, target: DiagramTarget) => void,
  /** The host took the target. */
  taken: () => void,
): {
  offer(offered: ElementOffer): void;
  /** The pick is gone: the button stays only while its answer is awaited or its refusal shows. */
  drop(): void;
  /** A press elsewhere takes a refusal away. */
  dismiss(): void;
  press(): void;
  /** Shows, moves or removes the button, beside where the element of its offer stands now. */
  paint(): void;
  shown(): boolean;
  pending(key: string | undefined): boolean;
  result(message: { threadId?: unknown; ok?: unknown; reason?: unknown }): boolean;
} {
  let offered: ElementOffer | undefined;
  let sent: ElementOffer | undefined;
  let timer: number | undefined;
  let refused: string | undefined;
  let control: HTMLElement | undefined;
  // Of the offer the control was built for: it keeps following the element once the pick is gone.
  let place: ElementOffer["place"] | undefined;

  const paint = (): void => {
    if (!offered && timer === undefined && refused === undefined) {
      control?.remove();
      control = undefined;
      return;
    }
    let button = control?.querySelector("button");
    if (!control || !button) {
      control = document.createElement("div");
      control.setAttribute(RETARGET, "element");
      button = document.createElement("button");
      button.setAttribute("type", "button");
      button.textContent = "Set target";
      control.appendChild(button);
      document.body.appendChild(control);
    }
    if (timer !== undefined || !offered) button.setAttribute("disabled", "true");
    else button.removeAttribute("disabled");
    let line = control.querySelector("[data-okf-comment-error]");
    if (refused === undefined) line?.remove();
    else {
      if (!line) {
        line = document.createElement("div");
        line.setAttribute("data-okf-comment-error", "true");
        line.setAttribute("role", "alert");
        control.appendChild(line);
      }
      line.textContent = refused;
    }
    if (!place) return;
    const at = place();
    const room = at.left >= ROOM_ON_THE_LEFT;
    control.style.setProperty("left", `${room ? at.left - GAP : at.right + GAP}px`);
    control.style.setProperty("top", `${at.top}px`);
    control.style.setProperty("transform", room ? "translateX(-100%)" : "none");
  };

  const settle = (): void => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-092
  return {
    offer(next) {
      if (timer !== undefined) return;
      offered = next;
      place = next.place;
      refused = undefined;
    },
    drop() {
      offered = undefined;
      paint();
    },
    dismiss() {
      if (refused === undefined) return;
      refused = undefined;
      paint();
    },
    press() {
      if (!offered || timer !== undefined) return;
      sent = offered;
      refused = undefined;
      // The request stays `sent` after the timeout: a late answer counts.
      timer = window.setTimeout(() => {
        timer = undefined;
        refused = "No answer from the editor. Nothing changed here: try again.";
        paint();
      }, ANSWER_TIMEOUT_MS);
      send(sent.hostId, sent.target);
      paint();
    },
    paint,
    shown: () => control !== undefined,
    pending: (key) => timer !== undefined && sent?.key === key,
    result(message) {
      if (!sent || message.threadId !== sent.hostId) return false;
      settle();
      sent = undefined;
      if (message.ok === true) {
        offered = undefined;
        refused = undefined;
        taken();
      } else {
        refused = typeof message.reason === "string" && message.reason !== ""
          ? message.reason.slice(0, 500) : "The change was not saved.";
      }
      paint();
      return true;
    },
  };
}
