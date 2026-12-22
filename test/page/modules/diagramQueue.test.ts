import * as assert from "node:assert/strict";
import { afterEach, test } from "node:test";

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

type MockDiagram = Element & MockElement;

const diagram = (id: string): MockDiagram => ({ id, isConnected: true }) as unknown as MockDiagram;
/** A real macrotask: every microtask of the queue has run when it resolves. */
const tick = (): Promise<void> => new Promise((resolve) => { setImmediate(resolve); });

let restoreClock: (() => void) | undefined;
afterEach(() => {
  restoreClock?.();
  restoreClock = undefined;
});

/**
 * Freezes `performance.now` for the test: the queue's 12 ms slice never ends, so a slow first test
 * (a cold start) cannot make the drain wait for a timer that the mock `setTimeout` only queues.
 */
function freezeClock(): void {
  restoreClock?.();
  const original = Object.getOwnPropertyDescriptor(globalThis.performance, "now");
  Object.defineProperty(globalThis.performance, "now", { configurable: true, writable: true, value: () => 0 });
  restoreClock = () => {
    if (original) Object.defineProperty(globalThis.performance, "now", original);
    else delete (globalThis.performance as { now?: unknown }).now;
  };
}

function createQueueHarness(options: {
  readonly beforeTurn?: (events: string[]) => Promise<void> | void;
} = {}) {
  freezeClock();
  const env = createMockEnvironment();
  const events: string[] = [];
  const gates = new Map<string, () => void>();
  const scheduler = createDiagramScheduler<MockDiagram>({
    document: env.document as unknown as Document,
    window: env.window as unknown as Window & typeof globalThis,
    // Each drawing lasts until the test releases it, so a request can arrive in the middle of one.
    draw: (element) => {
      events.push(`draw:${element.id}`);
      return new Promise<void>((resolve) => { gates.set(element.id, resolve); });
    },
    beforeTurn: options.beforeTurn ? () => options.beforeTurn!(events) : undefined,
  });
  const start = async (): Promise<void> => {
    env.runRaf();
    await env.runTimers();
  };
  const finish = async (id: string): Promise<void> => {
    const gate = gates.get(id);
    assert.ok(gate, `${id} is drawing`);
    gates.delete(id);
    gate();
    await tick();
  };
  const drawn = (): string[] => events.filter((event) => event.startsWith("draw:")).map((event) => event.slice(5));
  return { env, events, scheduler, start, finish, drawn };
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue draws an edited visible diagram queued as an array before the offscreen diagrams that waited", async () => {
  const queue = createQueueHarness();
  const waiting = ["off-1", "off-2", "off-3", "off-4"].map(diagram);
  const edited = diagram("edited");
  queue.scheduler.enqueue(waiting);
  await queue.start();
  assert.deepEqual(queue.drawn(), ["off-1"]);

  queue.scheduler.enqueue([edited]);
  queue.env.emitIntersecting([edited]);
  await queue.finish("off-1");
  assert.deepEqual(queue.drawn(), ["off-1", "edited"], "the drawing in progress ends first, then the edited diagram");

  for (const id of ["edited", "off-2", "off-3", "off-4"]) await queue.finish(id);
  assert.deepEqual(queue.drawn(), ["off-1", "edited", "off-2", "off-3", "off-4"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue observes the diagrams of a request given as a function before the older request ends, then draws the visible one next", async () => {
  const queue = createQueueHarness();
  const waiting = ["off-1", "off-2", "off-3"].map(diagram);
  const edited = diagram("edited");
  queue.scheduler.enqueue(waiting);
  await queue.start();

  queue.scheduler.enqueue(() => [edited]);
  await queue.finish("off-1");
  // The browser reports visibility after a rendering step: one offscreen diagram may still be drawn.
  assert.deepEqual(queue.drawn(), ["off-1", "off-2"]);
  assert.ok(queue.env.observed.has(edited), "observed while the older request still waits");

  queue.env.emitIntersecting([edited]);
  await queue.finish("off-2");
  assert.deepEqual(queue.drawn(), ["off-1", "off-2", "edited"], "drawn before off-3");
  await queue.finish("edited");
  await queue.finish("off-3");
  assert.deepEqual(queue.drawn(), ["off-1", "off-2", "edited", "off-3"]);
  assert.equal(queue.env.observed.size, 0, "nothing stays observed once everything is drawn");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue draws first the visible diagram of the most recent request when two requests have one", async () => {
  const queue = createQueueHarness();
  const [first, near, far] = ["off-1", "visible-old", "off-2"].map(diagram);
  const edited = diagram("visible-new");
  queue.scheduler.enqueue([first, near, far]);
  await queue.start();

  queue.scheduler.enqueue([edited]);
  queue.env.emitIntersecting([near, edited]);
  await queue.finish("off-1");
  assert.deepEqual(queue.drawn(), ["off-1", "visible-new"]);
  await queue.finish("visible-new");
  await queue.finish("visible-old");
  await queue.finish("off-2");
  assert.deepEqual(queue.drawn(), ["off-1", "visible-new", "visible-old", "off-2"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S9
test("diagramQueue drops the waiting requests when beforeTurn throws, reports once, and draws a later request", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  let failing = true;
  let calls = 0;
  const queue = createQueueHarness({
    beforeTurn: () => {
      calls += 1;
      // The test stops the failure itself, so that a retry loop ends in a failed assertion, not a hang.
      if (calls > 200) return;
      if (failing) throw new Error("theme unreadable");
    },
  });
  const [a, b] = ["a", "b"].map(diagram);
  let callsWhenTimerRan = -1;
  queue.scheduler.enqueue([a, b]);
  setImmediate(() => { callsWhenTimerRan = calls; });
  await queue.start();
  await tick();
  await tick();

  assert.equal(callsWhenTimerRan, 1, "timers get a turn after a single call");
  assert.equal(calls, 1);
  assert.equal(errors.mock.callCount(), 1, "one report");
  assert.deepEqual(queue.drawn(), []);
  assert.equal(queue.env.observed.size, 0, "the dropped diagrams are no longer observed");

  failing = false;
  const later = diagram("later");
  queue.scheduler.enqueue([later]);
  await tick();
  assert.deepEqual(queue.drawn(), ["later"]);
  assert.equal(calls, 2, "beforeTurn is called again for the later request");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S9
test("diagramQueue drops the waiting requests when beforeTurn rejects, with no unhandled rejection", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown): void => { rejections.push(reason); };
  process.on("unhandledRejection", onRejection);
  try {
    let failing = true;
    let calls = 0;
    const queue = createQueueHarness({
      beforeTurn: async () => {
        calls += 1;
        if (calls > 200) return;
        if (failing) throw new Error("engine did not load");
      },
    });
    let callsWhenTimerRan = -1;
    queue.scheduler.enqueue([diagram("a"), diagram("b")]);
    queue.scheduler.enqueue(() => [diagram("c")]);
    setImmediate(() => { callsWhenTimerRan = calls; });
    await queue.start();
    await tick();
    await tick();

    assert.equal(callsWhenTimerRan, 1, "timers get a turn after a single call");
    assert.equal(calls, 1);
    assert.equal(errors.mock.callCount(), 1, "one report");
    assert.deepEqual(queue.drawn(), []);
    assert.deepEqual(rejections, []);

    failing = false;
    queue.scheduler.enqueue([diagram("later")]);
    await tick();
    assert.deepEqual(queue.drawn(), ["later"]);
  } finally {
    process.off("unhandledRejection", onRejection);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue runs beforeTurn again before it draws a visible diagram of a request queued after a theme change", async () => {
  let theme = "dark";
  let drawTheme = "";
  const queue = createQueueHarness({
    beforeTurn: (events) => { drawTheme = theme; events.push(`turn:${theme}`); },
  });
  const [first, second] = ["off-1", "off-2"].map(diagram);
  const visibleOnTheme = diagram("visible");
  queue.scheduler.enqueue([first, second]);
  await queue.start();
  assert.deepEqual(queue.events, ["turn:dark", "draw:off-1"]);

  theme = "cream";
  queue.scheduler.enqueue([visibleOnTheme]);
  queue.env.emitIntersecting([visibleOnTheme]);
  await queue.finish("off-1");
  assert.deepEqual(queue.events, ["turn:dark", "draw:off-1", "turn:cream", "draw:visible"]);
  assert.equal(drawTheme, "cream", "the visible diagram is drawn with the new theme");
  await queue.finish("visible");
  await queue.finish("off-2");
  assert.deepEqual(queue.drawn(), ["off-1", "visible", "off-2"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue keeps a diagram observed and visible until the last request holding it has drawn it", async () => {
  const queue = createQueueHarness();
  const early = diagram("early");
  const shared = diagram("shared");
  queue.scheduler.enqueue([early, shared]);
  await queue.start();

  // An edit and then a theme change both hold the same diagram.
  queue.scheduler.enqueue([shared]);
  queue.env.emitIntersecting([shared]);
  await queue.finish("early");
  assert.deepEqual(queue.drawn(), ["early", "shared"]);
  assert.ok(queue.env.observed.has(shared), "still observed for the older request");

  await queue.finish("shared");
  assert.deepEqual(queue.drawn(), ["early", "shared", "shared"], "the older request draws it again, as visible");
  assert.equal(queue.env.observed.size, 0, "no longer observed once the last request took it");
  await queue.finish("shared");
  assert.equal(queue.env.observed.size, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue skips a diagram detached before its turn and stops observing it", async () => {
  const queue = createQueueHarness();
  const [first, gone, last] = ["first", "gone", "last"].map(diagram);
  queue.scheduler.enqueue([first, gone, last]);
  await queue.start();
  gone.isConnected = false;
  queue.env.emitIntersecting([gone]);
  await queue.finish("first");
  assert.deepEqual(queue.drawn(), ["first", "last"]);
  assert.ok(!queue.env.observed.has(gone));
  await queue.finish("last");
  assert.equal(queue.env.observed.size, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S8
test("diagramQueue lets beforeTurn enqueue a request that is drawn by the same drain", async () => {
  let enqueued = false;
  const drawnLater = diagram("from-before-turn");
  const harness: { scheduler?: ReturnType<typeof createQueueHarness>["scheduler"] } = {};
  const queue = createQueueHarness({
    beforeTurn: () => {
      if (enqueued) return;
      enqueued = true;
      harness.scheduler!.enqueue(() => [drawnLater]);
    },
  });
  harness.scheduler = queue.scheduler;
  queue.scheduler.enqueue([diagram("first")]);
  await queue.start();
  await queue.finish("first");
  await queue.finish("from-before-turn");
  assert.deepEqual(queue.drawn(), ["first", "from-before-turn"]);
});
