/**
 * Viewport-first cooperative scheduler for page diagram engines (Mermaid, PlantUML, Vega, Draw.io,
 * Excalidraw).
 *
 * Defers initial offscreen diagram rendering past the first paint frame so `previewReady` and the
 * visible page appear immediately, prioritizes diagrams inside or near the viewport via
 * `IntersectionObserver` among every waiting request (the most recent request first, so a diagram
 * just edited goes before those that already waited), yields to the browser every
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
  /**
   * Enqueues `elements` (or a provider read no later than the next choice of a diagram, so its
   * elements can be reported visible while older requests wait) for viewport-first drawing.
   */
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

/** One call of `enqueue`: its diagrams, still waiting, or the function that lists them when first read. */
interface QueuedRequest<T extends Element> {
  /** Order of arrival, from 1. */
  readonly seq: number;
  provider: (() => readonly T[]) | undefined;
  elements: T[];
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-003
/** Creates a viewport-first cooperative diagram scheduler for one diagram engine or kind. */
export function createDiagramScheduler<T extends Element>(
  options: DiagramSchedulerOptions<T>,
): DiagramScheduler<T> {
  const { document, window, draw, beforeTurn, deferFirstFrame = true, parallelWithoutRaf = false } = options;
  const requests: Array<QueuedRequest<T>> = [];
  // How many waiting requests hold each element: it stays observed and visible until the last one lets go.
  const holds = new Map<T, number>();
  const visible = new Set<T>();
  let observer: IntersectionObserver | undefined;
  let flushing = false;
  let scheduled = false;
  let draining = false;
  let requestCount = 0;
  // Number of requests that existed when `beforeTurn` last started: a request after it needs a new run.
  let turnRequestCount = 0;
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

  const hold = (element: T): void => {
    const count = holds.get(element) ?? 0;
    holds.set(element, count + 1);
    if (count === 0) observer?.observe(element);
  };

  const release = (element: T): void => {
    const count = holds.get(element) ?? 0;
    if (count > 1) {
      holds.set(element, count - 1);
      return;
    }
    holds.delete(element);
    observer?.unobserve(element);
    visible.delete(element);
  };

  const dedupe = (elements: readonly T[]): T[] => {
    const seen = new Set<T>();
    const unique: T[] = [];
    for (let index = 0; index < elements.length; index += 1) {
      const element = elements[index]!;
      if (seen.has(element)) continue;
      seen.add(element);
      unique.push(element);
    }
    return unique;
  };

  /** Evaluates the requests given as a function and observes their elements, so they can be reported visible. */
  const materialize = (): void => {
    for (let index = 0; index < requests.length; index += 1) {
      const request = requests[index]!;
      const provider = request.provider;
      if (!provider) continue;
      request.elements = dedupe(provider());
      request.provider = undefined;
      for (const element of request.elements) hold(element);
    }
  };

  const prune = (): void => {
    for (let index = requests.length - 1; index >= 0; index -= 1) {
      const request = requests[index]!;
      if (!request.provider && request.elements.length === 0) requests.splice(index, 1);
    }
  };

  /** Forgets every waiting request and stops observing their elements. */
  const dropAll = (): void => {
    for (const request of requests) {
      for (const element of request.elements) release(element);
    }
    requests.length = 0;
  };

  /** Removes the diagram at `index` from its request, which no longer holds it. */
  const takeAt = (request: QueuedRequest<T>, index: number): T => {
    const [element] = request.elements.splice(index, 1);
    release(element!);
    return element!;
  };

  /**
   * Chooses the next diagram without taking it: one known to be near the viewport, from the most
   * recent request that has one; otherwise the first of the oldest request.
   */
  const choose = (): { readonly request: QueuedRequest<T>; readonly index: number } | undefined => {
    if (visible.size > 0) {
      for (let requestIndex = requests.length - 1; requestIndex >= 0; requestIndex -= 1) {
        const request = requests[requestIndex]!;
        const index = request.elements.findIndex((candidate) => visible.has(candidate));
        if (index >= 0) return { request, index };
      }
    }
    const request = requests[0];
    return request && request.elements.length > 0 ? { request, index: 0 } : undefined;
  };

  const yieldMacrotask = (): Promise<void> =>
    hasBrowserLoop
      ? new Promise((resolve) => { window.setTimeout(resolve, 0); })
      : Promise.resolve();

  const now = (): number => (typeof performance !== "undefined" ? performance.now() : 0);

  /**
   * Runs `beforeTurn`. When it fails, the waiting requests are dropped and the failure is reported
   * once: the queue does not start again by itself, a later `enqueue` does.
   */
  const runBeforeTurn = async (): Promise<void> => {
    if (!beforeTurn) return;
    turnRequestCount = requestCount;
    try {
      await beforeTurn();
    } catch (error) {
      dropAll();
      console.error("Diagram queue: the preparation before drawing failed, the waiting diagrams were not drawn.", error);
    }
  };

  const isDetached = (element: T): boolean => (element as { isConnected?: boolean }).isConnected === false;

  const drain = async (): Promise<void> => {
    if (draining) return;
    draining = true;
    try {
      let sliceStart = now();
      for (;;) {
        materialize();
        prune();
        const parallel = !hasBrowserLoop && parallelWithoutRaf;
        const choice = parallel ? (requests[0] ? { request: requests[0], index: 0 } : undefined) : choose();
        if (!choice) break;
        const request = choice.request;
        if (beforeTurn && request.seq > turnRequestCount) {
          // `beforeTurn` reads state (the theme) that a request made after its last run may depend on;
          // the next choice is made again after it, as it may have queued or dropped requests.
          await runBeforeTurn();
          continue;
        }
        if (parallel) {
          requests.shift();
          for (const element of request.elements) release(element);
          await Promise.all(request.elements.map((element) => (isDetached(element) ? Promise.resolve() : draw(element))));
          continue;
        }
        const element = takeAt(request, choice.index);
        // Skip elements detached by a newer content patch before their turn came.
        if (isDetached(element)) continue;
        const wasVisible = visible.size > 0;
        await draw(element);
        materialize();
        prune();
        if (requests.length > 0 && !flushing && hasBrowserLoop) {
          const elapsed = typeof performance !== "undefined" ? performance.now() - sliceStart : COOPERATIVE_SLICE_MS;
          if (elapsed >= COOPERATIVE_SLICE_MS) {
            // Yield to let the browser paint, process user input, and update IntersectionObserver.
            await yieldMacrotask();
            await runBeforeTurn();
            sliceStart = now();
          } else if (!wasVisible) {
            // Check microtask queue so newly observed visible items can move ahead.
            await Promise.resolve();
          }
        }
      }
    } finally {
      draining = false;
      flushing = false;
      if (requests.length > 0) scheduleDrain();
    }
  };

  const scheduleDrain = (): void => {
    if (draining || scheduled || requests.length === 0) return;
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
    if (!draining && requests.length > 0) {
      scheduled = false;
      void Promise.resolve().then(drain);
    }
  };

  document.addEventListener?.(FLUSH_DIAGRAMS_EVENT, flush);
  window.addEventListener?.("beforeprint", flush);

  return {
    enqueue(elements) {
      if (typeof elements === "function") {
        requestCount += 1;
        requests.push({ seq: requestCount, provider: elements, elements: [] });
        scheduleDrain();
        return;
      }
      if (elements.length === 0) return;
      const batch = dedupe(elements);
      for (const element of batch) hold(element);
      requestCount += 1;
      requests.push({ seq: requestCount, provider: undefined, elements: batch });
      scheduleDrain();
    },
    flush,
  };
}
