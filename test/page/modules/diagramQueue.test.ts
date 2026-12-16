import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  createDiagramScheduler,
  FLUSH_DIAGRAMS_EVENT,
  flushPendingDiagrams,
} from "../../../src/page/modules/diagramQueue";

interface MockElement {
  readonly id: string;
  isConnected: boolean;
}

function createMockEnvironment() {
  const docListeners = new Map<string, Array<() => void>>();
  const winListeners = new Map<string, Array<() => void>>();
  let observerCallback: ((entries: Array<{ target: MockElement; isIntersecting: boolean }>) => void) | undefined;
  const observed = new Set<MockElement>();
  const rafQueue: Array<() => void> = [];
  const timerQueue: Array<() => void> = [];

  const document = {
    addEventListener: (type: string, fn: () => void) => {
      docListeners.set(type, [...(docListeners.get(type) ?? []), fn]);
    },
    dispatchEvent: (event: { type: string }) => {
      for (const fn of docListeners.get(event.type) ?? []) fn();
      return true;
    },
  };

  class MockIntersectionObserver {
    constructor(cb: (entries: Array<{ target: MockElement; isIntersecting: boolean }>) => void) {
      observerCallback = cb;
    }
    observe(target: MockElement): void { observed.add(target); }
    unobserve(target: MockElement): void { observed.delete(target); }
  }

  const window = {
    addEventListener: (type: string, fn: () => void) => {
      winListeners.set(type, [...(winListeners.get(type) ?? []), fn]);
    },
    requestAnimationFrame: (cb: () => void) => { rafQueue.push(cb); return rafQueue.length; },
    setTimeout: (cb: () => void) => { timerQueue.push(cb); return timerQueue.length; },
    IntersectionObserver: MockIntersectionObserver,
  };

  const emitIntersecting = (targets: MockElement[]) => {
    observerCallback?.(targets.map((target) => ({ target, isIntersecting: true })));
  };
  const runRaf = () => {
    while (rafQueue.length > 0) rafQueue.shift()!();
  };
  const runTimers = async () => {
    for (let step = 0; step < 30; step += 1) {
      await Promise.resolve();
      await Promise.resolve();
      if (timerQueue.length === 0) break;
      timerQueue.shift()!();
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  const emitWindow = (type: string) => {
    for (const fn of winListeners.get(type) ?? []) fn();
  };

  return { document, window, observed, emitIntersecting, runRaf, runTimers, emitWindow };
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue defers initial drain until after first animation frame and draws visible diagrams first", async () => {
  const env = createMockEnvironment();
  const drawn: string[] = [];
  const a = { id: "offscreen-1", isConnected: true } as unknown as Element & MockElement;
  const b = { id: "offscreen-2", isConnected: true } as unknown as Element & MockElement;
  const c = { id: "visible-3", isConnected: true } as unknown as Element & MockElement;

  const scheduler = createDiagramScheduler<Element & MockElement>({
    document: env.document as unknown as Document,
    window: env.window as unknown as Window & typeof globalThis,
    draw: (el) => { drawn.push(el.id); },
  });

  scheduler.enqueue([a, b, c]);
  await Promise.resolve();
  assert.deepEqual(drawn, [], "nothing draws before the first animation frame");

  // Mark the 3rd diagram as visible in the viewport before first frame runs.
  env.emitIntersecting([c]);
  env.runRaf();
  await env.runTimers();

  assert.deepEqual(drawn, ["visible-3", "offscreen-1", "offscreen-2"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue skips elements detached before their turn and drains immediately on flush event or beforeprint", async () => {
  const env = createMockEnvironment();
  const drawn: string[] = [];
  const keep = { id: "keep", isConnected: true } as unknown as Element & MockElement;
  const gone = { id: "gone", isConnected: true } as unknown as Element & MockElement;

  const scheduler = createDiagramScheduler<Element & MockElement>({
    document: env.document as unknown as Document,
    window: env.window as unknown as Window & typeof globalThis,
    draw: (el) => { drawn.push(el.id); },
  });

  scheduler.enqueue([gone, keep]);
  gone.isConnected = false;

  // Flushing via studio:flush-diagrams bypasses waiting for requestAnimationFrame.
  flushPendingDiagrams(env.document as unknown as Pick<Document, "dispatchEvent">);
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(drawn, ["keep"]);

  // beforeprint also triggers immediate flush.
  const late = { id: "late", isConnected: true } as unknown as Element & MockElement;
  scheduler.enqueue([late]);
  env.emitWindow("beforeprint");
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(drawn, ["keep", "late"]);
  assert.equal(FLUSH_DIAGRAMS_EVENT, "studio:flush-diagrams");
});
