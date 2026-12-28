/**
 * The shared part of the end-to-end proof of the embeddable Studio (`just ci-embed`): the sample
 * application `examples/embed-vite/`, built by Vite against the packed package into
 * `out/embed/sample/dist/` (`scripts/embed-sample.mjs`), served by its own `serve.mjs` on two origins
 * (under the desktop application's CSP, or with no CSP), and driven in Chromium through the controls
 * of its page. Every scenario writes its screenshots (one per step), its console log and its network
 * log under `out/reports/embed/`. The servers stop when the importing test file ends. Skipped, with a
 * message, when the sample is not built (`just ci-embed` builds it and sets `STUDIO_REQUIRE_CHROMIUM=1`,
 * which makes a missing build or Chromium a failure).
 */
import * as assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, type TestContext } from "node:test";

import type { Browser, BrowserContext, Frame, Page, Request } from "playwright-core";

import { launch, TIMEOUT_MS } from "../page/chromiumPage";

export { TIMEOUT_MS };

const root = path.resolve(__dirname, "../../..");
export const SAMPLE_FOLDER = path.join(root, "out/embed/sample");
export const REPORT_FOLDER = path.join(root, "out/reports/embed");
export const FIXTURE_FOLDER = path.join(root, "examples/embed-vite/fixtures");

/** The edit box of a block, and the page's own selectors the scenarios use. */
export const TEXTBOX = "textarea[aria-label='Raw Markdown block']";
export const EDIT_TOGGLE = "[data-sphinx-preview-edit-toggle]";

/** What the sample application recorded (`window.__sample.log`). */
export type LogEntry =
  | { kind: "change"; summary: string; instance: string; text: string }
  | { kind: "open"; summary: string; target: { file: string; line?: number } | { url: string } }
  | { kind: "key"; summary: string; key: string; ctrl: boolean; meta: boolean; trusted: boolean }
  | { kind: "created" | "done" | "rejected"; summary: string };

/** One request of the page or of its frames. */
export interface Hit {
  url: string;
  type: string;
  /** True when a frame of the Studio (not the application's own page) made it. */
  fromFrame: boolean;
  status?: number;
  failed?: string;
}

/** A server of the sample: the application's origin and the assets' one. */
interface Running {
  app: string;
  assets: string;
}

const servers = new Map<boolean, Promise<Running>>();
const children: ChildProcess[] = [];

after(() => {
  for (const child of children) child.kill();
});

/** True when the sample is built; a test is skipped (or fails, under `STUDIO_REQUIRE_CHROMIUM=1`) otherwise. */
export function sampleBuilt(): boolean {
  return fs.existsSync(path.join(SAMPLE_FOLDER, "dist", "index.html"));
}

/** A browser for a scenario, or undefined after the test was skipped. */
export async function launchSample(t: TestContext): Promise<Browser | undefined> {
  if (!sampleBuilt()) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") {
      throw new Error("out/embed/sample/dist/ is not built: run `just ci-embed` (or npm run package:embed, then node scripts/embed-sample.mjs)");
    }
    t.skip("out/embed/sample/dist/ is not built (just ci-embed)");
    return undefined;
  }
  return launch(t);
}

/** Starts `serve.mjs` of the built sample (the copy, not the source) and reads the origins it prints. */
function startServer(csp: boolean): Promise<Running> {
  let started = servers.get(csp);
  if (!started) {
    started = new Promise<Running>((resolve, reject) => {
      const child = spawn(process.execPath, [
        path.join(SAMPLE_FOLDER, "serve.mjs"),
        "--dir", path.join(SAMPLE_FOLDER, "dist"),
        "--fixtures", path.join(SAMPLE_FOLDER, "fixtures"),
        ...(csp ? [] : ["--no-csp"]),
      ], { stdio: ["ignore", "pipe", "inherit"] });
      children.push(child);
      let out = "";
      child.stdout!.on("data", (chunk: Buffer) => {
        out += chunk.toString();
        if (out.includes("\n")) resolve(JSON.parse(out.split("\n")[0]!) as Running);
      });
      child.on("error", reject);
      child.on("exit", (code) => reject(new Error(`serve.mjs exited with ${code} before it listened`)));
    });
    servers.set(csp, started);
  }
  return started;
}

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "");

/** A tab on the sample application, with what the scenario reports. */
export class Session {
  readonly hits: Hit[] = [];
  readonly console: string[] = [];
  private steps = 0;

  constructor(
    readonly name: string,
    readonly context: BrowserContext,
    readonly page: Page,
    readonly origin: string,
    readonly assets: string,
  ) {
    page.on("console", (message) => this.console.push(`${message.type()}: ${message.text()}`));
    page.on("pageerror", (error) => this.console.push(`pageerror: ${error.message}`));
    page.on("request", (request) => this.hits.push({ url: request.url(), type: request.resourceType(), fromFrame: this.isStudioFrame(request) }));
    page.on("response", (response) => {
      const hit = this.pending(response.url());
      if (hit) hit.status = response.status();
    });
    page.on("requestfailed", (request) => {
      const hit = this.pending(request.url());
      if (hit) hit.failed = request.failure()?.errorText ?? "failed";
    });
  }

  /** The last request to `url` that has no answer yet. */
  private pending(url: string): Hit | undefined {
    for (let index = this.hits.length - 1; index >= 0; index -= 1) {
      const hit = this.hits[index]!;
      if (hit.url === url && hit.status === undefined && hit.failed === undefined) return hit;
    }
    return undefined;
  }

  private isStudioFrame(request: Request): boolean {
    try {
      return request.frame() !== this.page.mainFrame();
    } catch {
      return false;
    }
  }

  /** The requests whose path, on the application's origin, matches. */
  requested(pattern: RegExp): Hit[] {
    return this.hits.filter((hit) => hit.url.startsWith(this.origin) && pattern.test(hit.url.slice(this.origin.length)));
  }

  /** The files of the application's own build requested so far, by name. */
  chunksRequested(): string[] {
    return this.hits.filter((hit) => hit.url.startsWith(`${this.origin}/assets/`)).map((hit) => hit.url.slice(`${this.origin}/assets/`.length));
  }

  /** A screenshot of the application's page, numbered in the order of the scenario's steps. */
  async shot(step: string): Promise<void> {
    const folder = path.join(REPORT_FOLDER, "screenshots", this.name);
    fs.mkdirSync(folder, { recursive: true });
    this.steps += 1;
    await this.page.screenshot({ path: path.join(folder, `${String(this.steps).padStart(2, "0")}-${slug(step)}.png`) });
  }

  /** The frame of an instance of the Studio. */
  async frame(instance: "a" | "b" = "a"): Promise<Frame> {
    const handle = await this.page.waitForSelector(`#studio-${instance} iframe`, { timeout: TIMEOUT_MS });
    const frame = await handle.contentFrame();
    if (!frame) throw new Error("the Studio frame has no content");
    return frame;
  }

  /** Creates an instance with the button of the application and returns its frame once it shows the document. */
  async create(instance: "a" | "b" = "a"): Promise<Frame> {
    await this.page.click(instance === "a" ? "#create" : "#create-second");
    const frame = await this.frame(instance);
    await frame.waitForSelector("h1", { timeout: TIMEOUT_MS });
    await this.page.waitForFunction((wanted) => (window as unknown as { __sample: { log: LogEntry[] } }).__sample.log.some((entry) => entry.kind === "created" && entry.summary === wanted), instance, { timeout: TIMEOUT_MS });
    return frame;
  }

  /** What the application heard, in order. */
  log(): Promise<LogEntry[]> {
    return this.page.evaluate(() => (window as unknown as { __sample: { log: LogEntry[] } }).__sample.log.map((entry) => ({ ...entry })));
  }

  /** The whole texts the application heard from `onChange`, in order. */
  async changes(): Promise<string[]> {
    return (await this.log()).flatMap((entry) => (entry.kind === "change" ? [entry.text] : []));
  }

  /** Waits until the application heard `count` changes, and returns their texts. */
  async changesHeard(count: number): Promise<string[]> {
    await this.page.waitForFunction((wanted) => (window as unknown as { __sample: { log: LogEntry[] } }).__sample.log.filter((entry) => entry.kind === "change").length >= wanted, count, { timeout: TIMEOUT_MS });
    return this.changes();
  }

  /** Waits until the log holds an entry of that kind and summary, after `after` entries. */
  async waitForEntry(kind: LogEntry["kind"], summary: string, after = 0): Promise<void> {
    await this.page.waitForFunction(({ wanted, text, start }) => (window as unknown as { __sample: { log: LogEntry[] } }).__sample.log.slice(start).some((entry) => entry.kind === wanted && entry.summary === text), { wanted: kind, text: summary, start: after }, { timeout: TIMEOUT_MS });
  }

  /** The files calls the application's `files` object answered, in order. */
  calls(): Promise<Array<{ method: string; path: string }>> {
    return this.page.evaluate(() => (window as unknown as { __sample: { calls: Array<{ method: string; path: string }> } }).__sample.calls.map((call) => ({ ...call })));
  }

  /** The console problems of the page: errors and warnings, policy violations included. */
  problems(): string[] {
    return this.console.filter((line) => line.startsWith("error:") || line.startsWith("warning:") || line.startsWith("pageerror:"));
  }

  /** Writes the console and network logs of the scenario, then closes the tab. */
  async close(): Promise<void> {
    const folder = path.join(REPORT_FOLDER, "logs");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, `${this.name}.console.log`), `${this.console.join("\n")}\n`, "utf8");
    const network = this.hits.map((hit) => `${hit.fromFrame ? "frame" : "page "} ${hit.type.padEnd(10)} ${hit.status ?? hit.failed ?? "-"} ${hit.url.replace(this.origin, "<app>").replace(this.assets, "<assets>")}`);
    fs.writeFileSync(path.join(folder, `${this.name}.network.log`), `${network.join("\n")}\n`, "utf8");
    await this.context.close();
  }
}

/** The options of {@link openSample}. */
export interface OpenOptions {
  /** Serve the sample with the desktop application's CSP (default) or with none. */
  csp?: boolean;
  /** Clipboard permissions of the tab. */
  permissions?: string[];
  /** The settings of the application's address: the delay, the http fixtures and the expired ones. */
  http?: string[];
  expired?: string[];
  /** The `hiddenComments` the application passes to `createStudio`. */
  hiddenComments?: string[];
  delay?: number;
  /** An origin to open instead of the served sample (the Vite dev server of scenario 14). */
  url?: string;
}

/** The query of the application's address for the settings the scenario names. */
export function queryOf(assets: string | undefined, options: OpenOptions): string {
  const query = new URLSearchParams();
  if (assets) query.set("assets", assets);
  if (options.http?.length) query.set("httpFiles", options.http.join(","));
  if (options.expired?.length) query.set("expired", options.expired.join(","));
  if (options.hiddenComments?.length) query.set("hiddenComments", options.hiddenComments.join(","));
  if (options.delay !== undefined) query.set("delay", String(options.delay));
  const text = query.toString();
  return text === "" ? "" : `?${text}`;
}

/** Opens the sample application in a new tab; `name` titles the scenario's reports. */
export async function openSample(browser: Browser, name: string, options: OpenOptions = {}): Promise<Session> {
  const running = options.url === undefined ? await startServer(options.csp ?? true) : undefined;
  const origin = options.url ?? running!.app;
  const assets = running?.assets ?? "";
  const context = await browser.newContext({ viewport: { width: 1500, height: 900 }, permissions: options.permissions ?? [] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`securitypolicyviolation ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  const session = new Session(name, context, page, origin, assets);
  await page.goto(`${origin}/${queryOf(running ? assets : undefined, options)}`);
  await page.waitForFunction(() => (window as unknown as { __sample?: unknown }).__sample !== undefined, undefined, { timeout: TIMEOUT_MS });
  return session;
}

/** The pause of the checks that something did not happen. */
export const SETTLE_MS = 1200;

/** Turns edit mode on in the frame, with the key a reader uses. */
export async function enterEditMode(frame: Frame): Promise<void> {
  await frame.click("h1");
  await frame.press("body", "e");
  await frame.waitForSelector(`${EDIT_TOGGLE}[data-edit-mode='on']`);
}

/** Types over the text of the text box `selector` as a reader does: a click in it, select all, the keys. */
export async function typeOver(frame: Frame, selector: string, typed: string): Promise<void> {
  await frame.click(selector);
  await frame.page().keyboard.press("ControlOrMeta+a");
  await frame.page().keyboard.type(typed);
}

/** Opens the block that shows `text` and types `typed` over it. */
export async function typeInBlock(frame: Frame, text: string, typed: string): Promise<void> {
  await frame.click(`p:has-text("${text}")`);
  await frame.waitForSelector(TEXTBOX);
  await typeOver(frame, TEXTBOX, typed);
}

/** Double-clicks the first word of the paragraph that shows `text`, the way a reader selects a word. */
export async function doubleClickFirstWord(frame: Frame, text: string): Promise<void> {
  await frame.dblclick(`p:has-text("${text}")`, { position: { x: 8, y: 8 } });
  assert.equal(await frame.evaluate(() => window.getSelection()!.toString().trim()), text.split(/\W/u)[0], "the word is selected");
}

/** Leaves the open text box with the block editor's "done" key, so that Ctrl+Z reaches the document. */
export async function leaveTextBox(frame: Frame): Promise<void> {
  await frame.page().keyboard.press("Control+Enter");
  await frame.waitForSelector(TEXTBOX, { state: "detached" });
}

/** The text of the plain document of the sample, read from the fixture itself. */
export const fixtureText = (name: string): string => fs.readFileSync(path.join(FIXTURE_FOLDER, name), "utf8").replace(/\r\n/gu, "\n");

/** Chunks of the package that a document with figures needs, by the name the consuming build gave them. */
export const ENGINE_CHUNKS = ["mermaid", "plantuml", "vega", "drawio", "excalidraw"] as const;

/** Waits until the full document of the sample is drawn: the formula and the four figures. */
export async function waitForFullDocument(frame: Frame): Promise<void> {
  await frame.waitForSelector(".katex", { timeout: 90_000 });
  for (const engine of ["mermaid", "plantuml", "drawio", "excalidraw"]) {
    await frame.waitForFunction((selector) => document.querySelector(selector) !== null, `.myst-${engine}-diagram[data-render-state="rendered"]`, { timeout: 90_000 });
  }
}

/** The tail of a console line that tells which policy directive a violation broke, or undefined. */
const violationOf = (line: string): string | undefined => /securitypolicyviolation (\S+)/u.exec(line)?.[1];

/**
 * The console problems of a page that is not a policy violation of styles (Mermaid and PlantUML set
 * inline styles while they draw, in VS Code as well) nor the permissions policy of the link checker's
 * `unload` listener, which Chromium refuses in any frame. A violation of `script-src`, `worker-src`,
 * `font-src`, `connect-src`, `img-src` or `default-src` stays in the list: that is the proof that no
 * engine needs `unsafe-eval` or a request by URL.
 */
export function unexpectedProblems(problems: readonly string[]): string[] {
  return problems.filter((line) => {
    if (/Permissions policy violation: unload is not allowed/u.test(line)) return false;
    const directive = violationOf(line);
    if (directive !== undefined) return !/^style-src/u.test(directive);
    return !/Applying inline style violates the following Content Security Policy directive 'style-src /u.test(line);
  });
}
