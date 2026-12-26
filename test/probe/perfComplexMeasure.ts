/**
 * Measures of the performance campaign (`just perf-campaign`) that need only Playwright and the
 * operating system: gesture-to-frame times taken inside the pages, the process tree (read with
 * PowerShell, so Windows only), and the summaries of Chromium traces and V8 CPU profiles. Nothing
 * here knows VS Code.
 *
 * Every time is `performance.timeOrigin + <page clock>`, one epoch clock for all the pages, and ends
 * at the first task after the animation frame that follows the awaited change.
 */
import { execFile } from "node:child_process";
import type { Browser, Frame, Page } from "playwright-core";

export interface Series {
  readonly samples: number[];
  readonly count: number;
  readonly median: number;
  readonly p95: number;
  readonly max: number;
}

const round = (value: number): number => Math.round(value * 10) / 10;

export function series(samples: readonly number[]): Series {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (fraction: number): number => sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)] ?? Number.NaN;
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return { samples: samples.map(round), count: sorted.length, median: round(median), p95: round(at(0.95)), max: round(at(1)) };
}

export const pause = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export const CONTENT = "#sphinx-myst-preview-content";

// ---------------------------------------------------------------------------------- inside a page

/** The condition a page waits for; plain data, evaluated by `installProbe`. */
export type Until =
  | { kind: "selector"; selector: string }
  | { kind: "gone"; selector: string }
  | { kind: "count"; selector: string; atLeast: number }
  | { kind: "moreMarks"; box: string; before: number }
  | { kind: "paragraph"; starts: string; contains: string; editorGone: boolean }
  | { kind: "editorStarts"; starts: string }
  | { kind: "selectionMoved" }
  | { kind: "next" }
  | { kind: "event"; type: string };

export interface ProbeRequest {
  /** The DOM event whose timeStamp starts the measure; absent: the measure starts now. */
  readonly start?: string;
  /** Only a start event on an element under this selector counts. */
  readonly startOn?: string;
  readonly until: Until;
  readonly timeoutMs: number;
}

interface ProbeWindow {
  __probe?: Promise<{ start: number; end: number } | { error: string }>;
}

/** Runs in the page. Arms one measure; `awaitProbe` reads it. */
function armInPage(request: ProbeRequest): void {
  const holder = window as unknown as ProbeWindow;
  holder.__probe = new Promise((resolve) => {
    const marks = (): number => document.querySelectorAll("mark[data-okf-comment-thread], [data-okf-comment-badge]").length;
    const until = request.until;
    const selected = (): Element | null => document.querySelector("[data-sphinx-preview-block-selected]");
    const selectedAtArm = selected();
    const holds = (): boolean => {
      switch (until.kind) {
        case "selector": return document.querySelector(until.selector) !== null;
        case "gone": return document.querySelector(until.selector) === null;
        case "count": return document.querySelectorAll(until.selector).length >= until.atLeast;
        case "moreMarks": return document.querySelector(until.box) === null && marks() > until.before;
        case "paragraph": {
          if (until.editorGone && document.querySelector("[data-sphinx-preview-block-editor]")) return false;
          for (const paragraph of document.querySelectorAll("#sphinx-myst-preview-content p")) {
            const value = paragraph.textContent ?? "";
            if (value.startsWith(until.starts)) return value.includes(until.contains);
          }
          return false;
        }
        case "editorStarts": return [...document.querySelectorAll<HTMLTextAreaElement>(
          "[data-sphinx-preview-block-editor] textarea")].some((area) => area.value.startsWith(until.starts));
        case "selectionMoved": return selected() !== null && selected() !== selectedAtArm;
        default: return true;
      }
    };
    let start: number | undefined = request.start === undefined ? performance.now() : undefined;
    let done = false;
    const observer = new MutationObserver(() => check());
    const timer = setTimeout(() => finish({ error: start === undefined ? `no ${request.start} event` : "condition not met" }),
      request.timeoutMs);
    const finish = (value: { start: number; end: number } | { error: string }): void => {
      done = true;
      observer.disconnect();
      clearTimeout(timer);
      if (request.start) window.removeEventListener(request.start, onStart, true);
      if (until.kind === "event") window.removeEventListener(until.type, onEnd, true);
      resolve(value);
    };
    const settle = (): void => {
      done = true;
      requestAnimationFrame(() => setTimeout(() => finish({
        start: performance.timeOrigin + start!, end: performance.timeOrigin + performance.now(),
      }), 0));
    };
    const check = (): void => {
      if (!done && start !== undefined && until.kind !== "event" && holds()) settle();
    };
    const onStart = (event: Event): void => {
      if (start !== undefined) return;
      if (request.startOn && !(event.target as Element).closest(request.startOn)) return;
      start = event.timeStamp;
      setTimeout(check, 0);
    };
    const onEnd = (): void => {
      if (!done && start !== undefined) settle();
    };
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true });
    if (request.start) window.addEventListener(request.start, onStart, true);
    if (until.kind === "event") window.addEventListener(until.type, onEnd, true);
    check();
  });
}

export async function arm(frame: Frame, request: ProbeRequest): Promise<void> {
  await frame.evaluate(armInPage, request);
}

/** The milliseconds from the start to the frame that shows the result, and both epoch times. */
export async function awaitProbe(frame: Frame): Promise<{ ms: number; start: number; end: number }> {
  const value = await frame.evaluate(() => (window as unknown as ProbeWindow).__probe!);
  if ("error" in value) throw new Error(`probe: ${value.error}`);
  return { ms: value.end - value.start, start: value.start, end: value.end };
}

export interface PageState {
  elements: number;
  diagrams: number;
  pendingDiagrams: number;
  failedDiagrams: number;
  images: number;
  pendingImages: number;
  marks: number;
  textLength: number;
  fcp: number | null;
  now: number;
}

/** Runs in the page. Null when the page shows no preview content. */
export function readPageState(): PageState | null {
  const content = document.getElementById("sphinx-myst-preview-content");
  if (!content) return null;
  const diagrams = [...content.querySelectorAll(".myst-diagram[data-diagram-kind]")];
  const images = [...content.querySelectorAll("img")];
  const paint = performance.getEntriesByName("first-contentful-paint")[0];
  return {
    elements: document.getElementsByTagName("*").length,
    diagrams: diagrams.length,
    pendingDiagrams: diagrams.filter((item) => !item.hasAttribute("data-render-state")).length,
    failedDiagrams: diagrams.filter((item) => item.getAttribute("data-render-state") !== "rendered"
      && item.hasAttribute("data-render-state")).length,
    images: images.length,
    pendingImages: images.filter((image) => !image.complete).length,
    marks: document.querySelectorAll("mark[data-okf-comment-thread], [data-okf-comment-badge]").length,
    textLength: content.textContent?.length ?? 0,
    fcp: paint ? performance.timeOrigin + paint.startTime : null,
    now: performance.timeOrigin + performance.now(),
  };
}

/** Runs in the page: starts collecting long main-thread tasks; `takeLongTasks` returns them. */
export function watchLongTasks(): void {
  const holder = window as unknown as { __long?: number[]; __longObserver?: PerformanceObserver };
  holder.__long = [];
  holder.__longObserver?.disconnect();
  holder.__longObserver = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) holder.__long!.push(entry.duration);
  });
  holder.__longObserver.observe({ type: "longtask" });
}

export function takeLongTasks(): number[] {
  return ((window as unknown as { __long?: number[] }).__long ?? []).map(Math.round);
}

/** The frame that shows a preview, of `documentId` when given. */
export async function previewFrame(page: Page, documentId?: string, timeoutMs = 180_000): Promise<Frame> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const frame of page.frames()) {
      try {
        const found = await frame.evaluate((id) => document.getElementById("sphinx-myst-preview-content") !== null
          && (!id || document.documentElement.getAttribute("data-sphinx-preview-document-id") === id), documentId ?? "");
        if (found) return frame;
      } catch {
        // detached or navigating
      }
    }
    await pause(25);
  }
  throw new Error("no preview frame");
}

// ------------------------------------------------------------------------------------- processes

export interface ProcessInfo {
  pid: number;
  parent: number;
  name: string;
  role: string;
  cpuSeconds: number;
  workingSetMB: number;
  privateMB: number;
}

interface CimProcess {
  ProcessId: number;
  ParentProcessId: number;
  Name: string;
  CommandLine: string | null;
  KernelModeTime: number;
  UserModeTime: number;
  WorkingSetSize: number;
  PrivatePageCount: number;
}

/**
 * The tree of the VS Code under test (Windows): `hostPid` is the extension host, `userData` the
 * profile folder that marks the root. The PowerShell that lists the processes is left out.
 */
export async function processTree(hostPid: number, userData: string): Promise<ProcessInfo[]> {
  const command = "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine,"
    + "KernelModeTime,UserModeTime,WorkingSetSize,PrivatePageCount | ConvertTo-Json -Compress";
  let own = 0;
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command],
      { maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
    own = child.pid ?? 0;
  });
  const all = JSON.parse(output) as CimProcess[];
  const byPid = new Map(all.map((item) => [item.ProcessId, item]));
  const marker = userData.toLowerCase();
  let root = byPid.get(hostPid);
  while (root) {
    const parent = byPid.get(root.ParentProcessId);
    if (!parent || parent.Name.toLowerCase() !== "code.exe") break;
    root = parent;
  }
  if (!root) throw new Error("the VS Code under test is not in the process list");
  const tree: CimProcess[] = [root];
  for (let index = 0; index < tree.length; index += 1) {
    tree.push(...all.filter((item) => item.ParentProcessId === tree[index]!.ProcessId && item.ProcessId !== own
      && !tree.includes(item)));
  }
  const roleOf = (item: CimProcess): string => {
    const line = (item.CommandLine ?? "").toLowerCase();
    if (item.ProcessId === hostPid) return "extension host";
    if (item === root) return "main";
    if (item.Name.toLowerCase() !== "code.exe") return `child ${item.Name.toLowerCase()}`;
    if (line.includes("--type=renderer")) return "renderer";
    if (line.includes("--type=gpu-process")) return "gpu";
    if (line.includes("--type=utility")) return "utility";
    return marker && line.includes(marker) ? "code" : "code other";
  };
  return tree.map((item) => ({
    pid: item.ProcessId, parent: item.ParentProcessId, name: item.Name, role: roleOf(item),
    cpuSeconds: (item.KernelModeTime + item.UserModeTime) / 1e7,
    workingSetMB: round(item.WorkingSetSize / 1048576),
    privateMB: round(item.PrivatePageCount / 1048576),
  }));
}

/** CPU seconds used per process between two lists, as a share of one core over `seconds`. */
export function cpuBetween(before: ProcessInfo[], after: ProcessInfo[], seconds: number):
  { role: string; pid: number; cpuSeconds: number; percentOfOneCore: number }[] {
  const start = new Map(before.map((item) => [item.pid, item.cpuSeconds]));
  return after.map((item) => {
    const used = item.cpuSeconds - (start.get(item.pid) ?? 0);
    return { role: item.role, pid: item.pid, cpuSeconds: round(used), percentOfOneCore: round((used / seconds) * 100) };
  }).filter((item) => item.cpuSeconds > 0).sort((a, b) => b.cpuSeconds - a.cpuSeconds);
}

/** The JS heap (after a collection) and DOM counts of the renderer of the webview frame. */
export async function webviewMemory(page: Page, frame: Frame): Promise<Record<string, number>> {
  let target: Frame | null = frame;
  while (target && target !== page.mainFrame()) {
    try {
      const session = await page.context().newCDPSession(target);
      await session.send("HeapProfiler.collectGarbage");
      const heap = await session.send("Runtime.getHeapUsage");
      await session.send("Performance.enable");
      const { metrics } = await session.send("Performance.getMetrics");
      await session.detach();
      const named = Object.fromEntries(metrics.map((metric) => [metric.name, metric.value]));
      return {
        heapUsedMB: round(heap.usedSize / 1048576),
        heapTotalMB: round(heap.totalSize / 1048576),
        domNodes: named["Nodes"] ?? 0,
        documents: named["Documents"] ?? 0,
        listeners: named["JSEventListeners"] ?? 0,
        elements: (await frame.evaluate(readPageState))?.elements ?? 0,
      };
    } catch {
      target = target.parentFrame();
    }
  }
  throw new Error("no CDP target for the webview");
}

// -------------------------------------------------------------------------------------- profiles

export interface HotSpot {
  fn: string;
  at: string;
  selfMs: number;
}

export interface ProfileSummary {
  hotSpots: HotSpot[];
  /** Renderer timeline events by total duration, the longest first. */
  events: { name: string; totalMs: number; count: number; longestMs: number; elements?: number }[];
  profiledMs: number;
}

export interface CpuNode {
  id: number;
  callFrame: { functionName: string; url?: string; lineNumber?: number; columnNumber?: number };
  parent?: number;
  children?: number[];
}

export function hotSpotsOf(nodes: CpuNode[], samples: number[], deltas: number[], top = 15):
  { hotSpots: HotSpot[]; profiledMs: number } {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const self = new Map<string, HotSpot>();
  let total = 0;
  samples.forEach((id, index) => {
    const node = byId.get(id);
    if (!node) return;
    const { functionName, url = "", lineNumber = -1, columnNumber = -1 } = node.callFrame;
    if (functionName === "(idle)" || functionName === "(root)" || functionName === "(program)") return;
    const ms = Math.max(0, deltas[index] ?? 0) / 1000;
    total += ms;
    const at = url ? `${url.split("/").pop()!.split("?")[0]}:${lineNumber + 1}:${columnNumber + 1}` : "native";
    const key = `${functionName} ${at}`;
    const entry = self.get(key) ?? { fn: functionName || "(anonymous)", at, selfMs: 0 };
    entry.selfMs += ms;
    self.set(key, entry);
  });
  return {
    hotSpots: [...self.values()].sort((a, b) => b.selfMs - a.selfMs).slice(0, top)
      .map((item) => ({ ...item, selfMs: Math.round(item.selfMs) })),
    profiledMs: Math.round(total),
  };
}

interface TraceEvent {
  name: string;
  ph: string;
  pid: number;
  tid: number;
  ts: number;
  dur?: number;
  id?: string;
  args?: {
    name?: string;
    elementCount?: number;
    data?: { cpuProfile?: { nodes?: CpuNode[]; samples?: number[] }; timeDeltas?: number[] };
  };
}

const TRACE_CATEGORIES = ["toplevel", "devtools.timeline", "disabled-by-default-devtools.timeline",
  "disabled-by-default-v8.cpu_profiler", "v8.execute"];

/** Runs `action` under a Chromium trace with CPU samples and summarises the busiest renderer thread. */
export async function profileRenderer(browser: Browser, page: Page, action: () => Promise<unknown>): Promise<ProfileSummary> {
  await browser.startTracing(page, { categories: TRACE_CATEGORIES });
  let buffer: Buffer | undefined;
  try {
    await action();
  } finally {
    buffer = await browser.stopTracing();
  }
  return summariseTrace((JSON.parse(buffer.toString("utf8")) as { traceEvents: TraceEvent[] }).traceEvents);
}

function summariseTrace(events: TraceEvent[]): ProfileSummary {
  // The CPU profile of each renderer thread, keyed by process and profile id; the busiest one is the preview's.
  const profiles = new Map<string, { pid: number; nodes: CpuNode[]; samples: number[]; deltas: number[] }>();
  for (const event of [...events].sort((a, b) => a.ts - b.ts)) {
    if (event.name !== "ProfileChunk") continue;
    const key = `${event.pid}:${event.id}`;
    const profile = profiles.get(key) ?? { pid: event.pid, nodes: [], samples: [], deltas: [] };
    profile.nodes.push(...event.args?.data?.cpuProfile?.nodes ?? []);
    profile.samples.push(...event.args?.data?.cpuProfile?.samples ?? []);
    profile.deltas.push(...event.args?.data?.timeDeltas ?? []);
    profiles.set(key, profile);
  }
  // The preview's renderer is the one that runs a script of the extension's bundle.
  const bundled = (nodes: CpuNode[]): boolean => nodes.some((node) => /Preview\.js|runtime\.js|main\.js|\/bundle\//u
    .test(node.callFrame.url ?? "") && /vscode-resource|vscode-cdn/u.test(node.callFrame.url ?? ""));
  const measured = [...profiles.values()].map((profile) => ({
    ...profile, preview: bundled(profile.nodes), ...hotSpotsOf(profile.nodes, profile.samples, profile.deltas),
  }));
  const candidates = measured.some((profile) => profile.preview) ? measured.filter((profile) => profile.preview) : measured;
  const busiest = candidates.sort((a, b) => b.profiledMs - a.profiledMs)[0];
  const totals = new Map<string, { name: string; totalMs: number; count: number; longestMs: number; elements?: number }>();
  const begun = new Map<string, TraceEvent[]>();
  const add = (name: string, duration: number, elements?: number): void => {
    const entry = totals.get(name) ?? { name, totalMs: 0, count: 0, longestMs: 0 };
    entry.totalMs += duration / 1000;
    entry.count += 1;
    entry.longestMs = Math.max(entry.longestMs, duration / 1000);
    if (elements !== undefined) entry.elements = (entry.elements ?? 0) + elements;
    totals.set(name, entry);
  };
  for (const event of [...events].sort((a, b) => a.ts - b.ts)) {
    if (!busiest || event.pid !== busiest.pid) continue;
    if (event.ph === "X") add(event.name, event.dur ?? 0, event.args?.elementCount);
    const key = `${event.tid} ${event.name}`;
    if (event.ph === "B") begun.set(key, [...begun.get(key) ?? [], event]);
    if (event.ph === "E") {
      const start = begun.get(key)?.pop();
      if (start) add(event.name, event.ts - start.ts, event.args?.elementCount);
    }
  }
  return {
    hotSpots: busiest?.hotSpots ?? [],
    profiledMs: busiest?.profiledMs ?? 0,
    events: [...totals.values()].sort((a, b) => b.totalMs - a.totalMs).slice(0, 14)
      .map((item) => ({ ...item, totalMs: Math.round(item.totalMs), longestMs: Math.round(item.longestMs) })),
  };
}
