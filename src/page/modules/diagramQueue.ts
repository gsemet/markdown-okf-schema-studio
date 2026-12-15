/**
 * Viewport-first cooperative scheduler for page diagram engines (Mermaid, PlantUML, Vega, Draw.io,
 * Excalidraw).
 *
 * Defers initial offscreen diagram rendering past the first paint frame so `previewReady` and the
 * visible page appear immediately, prioritizes diagrams inside or near the viewport via
 * `IntersectionObserver` (promoting scrolled-to diagrams to the front), yields to the browser every
 * ~12 ms time slice so scrolling and input stay responsive while draining offscreen diagrams, and
 * flushes immediately on `studio:flush-diagrams` (HTML export) or `beforeprint`.
 */

/** Custom document event dispatched when all pending diagrams should finish immediately (export/print). */
export const FLUSH_DIAGRAMS_EVENT = "studio:flush-diagrams";

const VIEWPORT_ROOT_MARGIN = "600px 0px";
const COOPERATIVE_SLICE_MS = 12;

export interface DiagramSchedulerOptions<T extends Element> {
  readonly document: Document;
  readonly window: Window & typeof globalThis;
  /** Draws one diagram element. */
  readonly draw: (element: T) => Promise<void> | void;
  /** Optional hook run once at the start of each drain turn (e.g. read theme/computed style once). */
  readonly beforeTurn?: () => Promise<void> | void;
  /** Defer the very first drain until after the first animation frame (default true). */
  readonly deferFirstFrame?: boolean;
  /** In non-browser mock environments (no rAF), start elements of one batch concurrently. */
  readonly parallelWithoutRaf?: boolean;
}

export interface DiagramScheduler<T extends Element> {
  /** Enqueues `elements` (or a lazy provider evaluated when this batch starts) for viewport-first drawing. */
  enqueue(elements: readonly T[] | (() => readonly T[])): void;
  /** Switches to immediate drain without cooperative yields until the queue empties. */
  flush(): void;
}

/** Dispatches {@link FLUSH_DIAGRAMS_EVENT} so every diagram scheduler drains without yielding. */
export function flushPendingDiagrams(document: Pick<Document, "dispatchEvent">): void {
  if (typeof document.dispatchEvent !== "function") return;
  const event = typeof CustomEvent === "function"
    ? new CustomEvent(FLUSH_DIAGRAMS_EVENT)
    : ({ type: FLUSH_DIAGRAMS_EVENT } as Event);
  document.dispatchEvent(event);
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-009
/** Creates a viewport-first cooperative diagram scheduler for one diagram engine or kind. */
export function createDiagramScheduler<T extends Element>(
  options: DiagramSchedulerOptions<T>,
): DiagramScheduler<T> {
  const { document, window, draw, beforeTurn, deferFirstFrame = true, parallelWithoutRaf = false } = options;
  const batches: Array<T[] | (() => readonly T[])> = [];
  const visible = new Set<T>();
  let observer: IntersectionObserver | undefined;
  let flushing = false;
  let scheduled = false;
  let draining = false;
  // Treat as a real browser UI loop only when requestAnimationFrame is present (mock/vm unit tests
  // settle via microtasks/setImmediate without animation frames).
  const hasBrowserLoop = typeof window.requestAnimationFrame === "function" && typeof window.setTimeout === "function";
  let firstFrameDone = !deferFirstFrame || !hasBrowserLoop;

  if (typeof window.IntersectionObserver === "function") {
    observer = new window.IntersectionObserver(
      (entries) => {
        for (let index = 0; index < entries.length; index += 1) {
          const entry = entries[index]!;
          const target = entry.target as T;
          if (entry.isIntersecting) visible.add(target);
          else visible.delete(target);
        }
      },
      { rootMargin: VIEWPORT_ROOT_MARGIN },
    );
  }

  const pickNextFrom = (batch: T[]): T | undefined => {
    if (batch.length === 0) return undefined;
    if (visible.size > 0) {
      for (let index = 0; index < batch.length; index += 1) {
        const candidate = batch[index]!;
        if (visible.has(candidate)) {
          batch.splice(index, 1);
          observer?.unobserve(candidate);
          visible.delete(candidate);
          return candidate;
        }
      }
    }
    const candidate = batch.shift()!;
    observer?.unobserve(candidate);
    visible.delete(candidate);
    return candidate;
  };

  const yieldMacrotask = (): Promise<void> =>
    hasBrowserLoop
      ? new Promise((resolve) => { window.setTimeout(resolve, 0); })
      : Promise.resolve();

  const drain = async (): Promise<void> => {
    if (draining) return;
    draining = true;
    try {
      while (batches.length > 0) {
        const raw = batches[0]!;
        let batch: T[];
        if (typeof raw === "function") {
          const seen = new Set<T>();
          batch = [];
          for (const element of raw()) {
            if (seen.has(element)) continue;
            seen.add(element);
            batch.push(element);
            observer?.observe(element);
          }
          batches[0] = batch;
        } else {
          batch = raw;
        }
        if (batch.length === 0) {
          batches.shift();
          continue;
        }
        if (beforeTurn) await beforeTurn();
        if (!hasBrowserLoop && parallelWithoutRaf) {
          batches.shift();
          await Promise.all(batch.map((element) => (
            (element as { isConnected?: boolean }).isConnected === false ? Promise.resolve() : draw(element)
          )));
          continue;
        }
        let sliceStart = typeof performance !== "undefined" ? performance.now() : 0;
        while (batch.length > 0) {
          const element = pickNextFrom(batch);
          if (!element) break;
          // Skip elements detached by a newer content patch before their turn came.
          if ((element as { isConnected?: boolean }).isConnected === false) continue;
          const wasVisible = visible.size > 0;
          await draw(element);
          if ((batch.length > 0 || batches.length > 1) && !flushing && hasBrowserLoop) {
            const elapsed = typeof performance !== "undefined" ? performance.now() - sliceStart : COOPERATIVE_SLICE_MS;
            if (elapsed >= COOPERATIVE_SLICE_MS) {
              // Yield to let the browser paint, process user input, and update IntersectionObserver.
              await yieldMacrotask();
              if (beforeTurn) await beforeTurn();
              sliceStart = typeof performance !== "undefined" ? performance.now() : 0;
            } else if (!wasVisible) {
              // Check microtask queue so newly observed visible items can move ahead.
              await Promise.resolve();
            }
          }
        }
        batches.shift();
      }
    } finally {
      draining = false;
      flushing = false;
      if (batches.length > 0) scheduleDrain();
    }
  };

  const scheduleDrain = (): void => {
    if (draining || scheduled || batches.length === 0) return;
    scheduled = true;
    if (flushing || !hasBrowserLoop || firstFrameDone) {
      scheduled = false;
      void Promise.resolve().then(drain);
      return;
    }
    window.requestAnimationFrame(() => {
      firstFrameDone = true;
      scheduled = false;
      // One macrotask after the first animation frame so the frame commits to screen before heavy
      // diagram drawing starts.
      window.setTimeout(() => { void drain(); }, 0);
    });
  };

  const flush = (): void => {
    flushing = true;
    firstFrameDone = true;
    if (!draining && batches.length > 0) {
      scheduled = false;
      void Promise.resolve().then(drain);
    }
  };

  document.addEventListener?.(FLUSH_DIAGRAMS_EVENT, flush);
  window.addEventListener?.("beforeprint", flush);

  return {
    enqueue(elements) {
      if (typeof elements === "function") {
        batches.push(elements);
        scheduleDrain();
        return;
      }
      if (elements.length === 0) return;
      const seen = new Set<T>();
      const batch: T[] = [];
      for (let index = 0; index < elements.length; index += 1) {
        const element = elements[index]!;
        if (seen.has(element)) continue;
        seen.add(element);
        batch.push(element);
        observer?.observe(element);
      }
      if (batch.length > 0) {
        batches.push(batch);
        scheduleDrain();
      }
    },
    flush,
  };
}
