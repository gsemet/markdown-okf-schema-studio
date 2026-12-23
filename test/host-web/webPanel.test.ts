/**
 * The panel of the web host (CR 596): the sandboxed frame, the page it assembles with the policy of
 * the image origins, the messages it unwraps and checks, and the image that failed to load.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { FRAME_CHANNEL } from "../../src/core/protocol/framePage";
import { assetUrlOf, createIframeFrame, createWebPanel, type WebPanel } from "../../src/host-web/webPanel";
import { createWebFiles } from "../../src/host-web/webFiles";
import { fakeApp, FakeFrame, settle, type FakeApp } from "./harness";

const NONCE = "N0nce";
const PAGE = (body: string): string => `<html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${NONCE}'; media-src data:; script-src 'nonce-${NONCE}'"></head><body>${body}<script type="application/x-studio-asset" data-studio-asset="runtime" nonce="${NONCE}"></script></body></html>`;
const IMAGE = (path: string): string => `<img src="${assetUrlOf(path)}">`;
const IDENTITY = { documentId: "file:///project/a.md", revision: 1, requestId: 1 };

function panelFixture(app: FakeApp = fakeApp()) {
  const frame = new FakeFrame();
  frame.autoReady = false;
  const files = createWebFiles(app.files);
  const assets: string[] = [];
  const panel = createWebPanel({
    frame,
    files,
    assets: (name) => { assets.push(name); return Promise.resolve(`/* ${name} */`); },
  });
  const received: unknown[] = [];
  panel.onDidReceiveMessage((message) => received.push(message));
  const web: Array<Record<string, any>> = [];
  panel.webMessages((message) => web.push(message as unknown as Record<string, any>));
  return { app, frame, files, panel, assets, received, web };
}

const policyOf = (html: string): string => /Content-Security-Policy" content="([^"]*)"/u.exec(html)![1]!;

class FakeElement {
  readonly attributes = new Map<string, string>();
  readonly style = { cssText: "" };
  srcdoc = "";
  removed = false;
  readonly posted: Array<{ message: unknown; target: string }> = [];
  readonly contentWindow: { postMessage(message: unknown, target: string): void } | null = { postMessage: (message, target) => { this.posted.push({ message, target }); } };
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  remove(): void { this.removed = true; }
}

function fakeDocument() {
  const element = new FakeElement();
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const view = {
    addEventListener: (type: string, listener: (event: unknown) => void) => { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(listener); },
    removeEventListener: (type: string, listener: (event: unknown) => void) => { listeners.get(type)?.delete(listener); },
  };
  const appended: unknown[] = [];
  const container = {
    ownerDocument: { createElement: (tag: string) => { assert.equal(tag, "iframe"); return element; }, defaultView: view },
    appendChild: (child: unknown) => { appended.push(child); },
  };
  const dispatch = (event: unknown): void => { for (const listener of [...(listeners.get("message") ?? [])]) listener(event); };
  return { element, container: container as unknown as HTMLElement, appended, dispatch, listeners };
}

// @tests_req SwRS-MDOKFSTUDIO-EMBED-024#S1
test("the page frame is an iframe sandboxed with allow-scripts alone, holds the page as srcdoc and is removed with the panel", () => {
  const { element, container, appended, listeners } = fakeDocument();
  const frame = createIframeFrame(container);
  assert.deepEqual(appended, [element]);
  assert.equal(element.attributes.get("sandbox"), "allow-scripts", "no allow-same-origin, no allow-top-navigation, no allow-popups");
  assert.equal(element.attributes.has("src"), false);
  frame.load("<html>page</html>");
  assert.equal(element.srcdoc, "<html>page</html>");
  assert.equal(frame.post({ type: "x" }), true);
  assert.deepEqual(element.posted, [{ message: { type: "x" }, target: "*" }], "the page has an opaque origin: * is the only target");
  frame.remove();
  assert.equal(element.removed, true);
  assert.equal(listeners.get("message")?.size, 0, "the window listener is removed");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-024#S2
test("only a message of the frame's own window is heard, and not after the frame is removed", () => {
  const { element, container, dispatch } = fakeDocument();
  const frame = createIframeFrame(container);
  const heard: unknown[] = [];
  frame.onMessage((data) => heard.push(data));
  dispatch({ source: element.contentWindow, data: "mine" });
  dispatch({ source: {}, data: "another window" });
  dispatch({ source: null, data: "no source" });
  assert.deepEqual(heard, ["mine"]);
  frame.remove();
  dispatch({ source: element.contentWindow, data: "late" });
  assert.deepEqual(heard, ["mine"]);
  const gone = fakeDocument();
  gone.element.contentWindow; // a frame that was not loaded yet
  const unloaded = createIframeFrame(gone.container);
  (gone.element as { contentWindow: unknown }).contentWindow = null;
  assert.equal(unloaded.post({}), false, "a frame with no page hears nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-024#S3
test("an image placeholder becomes the application's address, asked once, and the policy lists its origin and no self", async () => {
  const app = fakeApp();
  app.urls.set("pics/a.png", () => "https://cdn.test/a.png?sig=1");
  app.urls.set("pics/b.png", () => "https://other.test:8443/b.png");
  const { frame, panel, assets } = panelFixture(app);
  panel.html = PAGE(`${IMAGE("/project/pics/a.png")}${IMAGE("/project/pics/a.png")}${IMAGE("/project/pics/b.png")}${IMAGE("/project/pics/missing.png")}`);
  await settle();
  assert.equal(frame.loads.length, 1);
  const page = frame.html;
  assert.deepEqual(app.calls.url.sort(), ["pics/a.png", "pics/b.png", "pics/missing.png"], "each address is asked once");
  assert.equal(page.split('src="https://cdn.test/a.png?sig=1"').length - 1, 2);
  assert.ok(page.includes('src="https://other.test:8443/b.png"'));
  assert.ok(!page.includes("studio-embed.invalid/a/pics"), "no placeholder is left");
  assert.match(page, /<img src="data:,#[^"]*missing\.png"/u, "an image with no address fails to load, quietly");
  const policy = policyOf(page);
  assert.match(policy, /img-src data: (https:\/\/cdn\.test|https:\/\/other\.test:8443) /u);
  assert.match(policy, /media-src data: /u);
  for (const origin of ["https://cdn.test", "https://other.test:8443"]) assert.ok(policy.split(";").filter((directive) => /^\s*(img|media)-src/u.test(directive)).every((directive) => directive.includes(origin)), origin);
  assert.ok(!policy.includes("'self'"));
  assert.ok(policy.includes("default-src 'none'"), "the other directives are kept");
  assert.ok(policy.includes(`script-src 'nonce-${NONCE}'`));
  assert.ok(page.includes("/* runtime */"), "the asset of the page is inlined");
  assert.deepEqual(assets, ["runtime"]);
  assert.equal(panel.html.includes("studio-embed.invalid"), true, "the panel keeps the page of the session as it is");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-024#S3
test("a page with no image keeps its policy as it is, and the same html is not loaded twice", async () => {
  const { frame, panel } = panelFixture();
  const html = PAGE("<p>text</p>");
  panel.html = html;
  panel.html = html;
  await settle();
  assert.equal(frame.loads.length, 1);
  assert.equal(policyOf(frame.html), `default-src 'none'; img-src data:; style-src 'nonce-${NONCE}'; media-src data:; script-src 'nonce-${NONCE}'`);
  assert.ok(!policyOf(frame.html).includes("'self'"));
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S2
test("an address the application cannot give leaves the image to fail to load, with no origin in the policy", async () => {
  const app = fakeApp();
  app.urls.set("x.png", () => "file:///etc/passwd");
  const { frame, panel } = panelFixture(app);
  panel.html = PAGE(IMAGE("/project/x.png") + IMAGE("/outside/y.png"));
  await settle();
  assert.ok(!frame.html.includes("file:///"));
  assert.ok(policyOf(frame.html).includes("img-src data:;"));
  assert.equal(app.calls.url.includes("y.png"), false, "an address outside the root is never asked");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-024#S4
test("what is no envelope, no valid web-only message or too large a state is dropped, the rest reaches its listener", async () => {
  const { frame, panel, received, web } = panelFixture();
  panel.html = PAGE("");
  await settle();
  for (const data of [null, "text", 5, [], { channel: "other", kind: "message", payload: { type: "previewReady" } }, { channel: FRAME_CHANNEL, kind: "other", payload: {} }, { channel: FRAME_CHANNEL, kind: "message", payload: null }]) {
    frame.emitRaw(data);
  }
  assert.deepEqual(received, [], "nothing reached the session");
  // A web-only type that fails its validator: no id, an over-long key.
  frame.emit({ type: "previewNoticeAnswer", ...IDENTITY });
  frame.emit({ type: "previewKeyDown", ...IDENTITY, key: "x".repeat(51), code: "KeyX", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false });
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "" });
  assert.equal(web.length, 0);
  frame.emit({ type: "previewScroll", ...IDENTITY });
  assert.equal(received.length, 1, "a message of the session's protocol goes to the session");
  frame.emit({ type: "previewNoticeAnswer", ...IDENTITY, noticeId: "n1", action: "Reload" });
  frame.emit({ type: "previewKeyDown", ...IDENTITY, key: "k", code: "KeyK", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false });
  assert.deepEqual(web.map((message) => message.type), ["previewNoticeAnswer", "previewKeyDown"]);
  assert.equal(received.length, 1, "a web-only message does not reach the session");
  frame.emitState({ scroll: 3 });
  assert.deepEqual(panel.pageState(), { scroll: 3 });
  frame.emitState({ big: "x".repeat(1_000_001) });
  assert.deepEqual(panel.pageState(), { scroll: 3 }, "a state over the bound is not kept");
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  frame.emitState(cyclic);
  assert.deepEqual(panel.pageState(), { scroll: 3 }, "a state that is no JSON is not kept");
});

test("the saved state of the page goes into the next page that is loaded, and the panel answers nothing once disposed", async () => {
  const { frame, panel, received } = panelFixture();
  let disposed = 0;
  panel.onDidDispose(() => { disposed += 1; });
  panel.html = PAGE("<p>one</p>");
  await settle();
  frame.emitState({ scrollTop: 40 });
  panel.html = PAGE("<p>two</p>");
  await settle();
  assert.match(frame.html, /data-studio-page-state/u);
  assert.ok(frame.html.includes("scrollTop"));
  panel.dispose();
  panel.dispose();
  assert.equal(disposed, 1);
  assert.equal(frame.removed, true);
  assert.equal(await panel.postMessage({ type: "x" }), false);
  panel.html = PAGE("<p>three</p>");
  await settle();
  assert.equal(frame.loads.length, 2);
  frame.emit({ type: "previewScroll", ...IDENTITY });
  assert.equal(received.length, 0);
});

test("messages are posted one after the other, in the order given, and none before the page is loaded", async () => {
  const app = fakeApp();
  app.urls.set("slow.png", () => new Promise<string>((resolve) => setTimeout(() => resolve("https://cdn.test/slow.png"), 20)));
  const { frame, panel } = panelFixture(app);
  assert.equal(await panel.postMessage({ type: "early" }), false, "no page yet");
  panel.html = PAGE("");
  await settle();
  const first = panel.postMessage({ type: "first", src: assetUrlOf("/project/slow.png") });
  const second = panel.postMessage({ type: "second" });
  await Promise.all([first, second]);
  await settle();
  // The origin of the first message was new: the page is loaded again and the messages wait for it.
  assert.deepEqual(frame.posted.map((message) => message.type), []);
  frame.emit({ type: "previewReady", ...IDENTITY });
  await settle();
  assert.deepEqual(frame.posted.map((message) => message.type), ["first"]);
  assert.equal(frame.posted[0]!.src, "https://cdn.test/slow.png");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S3
test("an image that failed to load is asked again once, and the page is given the new address under the failure's identity", async () => {
  const app = fakeApp();
  app.urls.set("a.png", (count) => `https://cdn.test/a.png?sig=${count}`);
  const { frame, files, panel } = panelFixture(app);
  panel.html = PAGE(IMAGE("/project/a.png"));
  await settle();
  assert.match(frame.html, /a\.png\?sig=1/u);
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "https://cdn.test/a.png?sig=1" });
  await settle();
  assert.deepEqual(frame.of("previewAssetUrl"), [{ type: "previewAssetUrl", ...IDENTITY, src: "https://cdn.test/a.png?sig=1", url: "https://cdn.test/a.png?sig=2" }]);
  assert.equal(frame.loads.length, 1, "the origin is the same: the page is not loaded again");
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "https://cdn.test/a.png?sig=2" });
  await settle();
  assert.equal(frame.of("previewAssetUrl").length, 1, "the second failure of the same file is left");
  assert.equal(app.calls.url.length, 2);
  files.refresh();
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "https://cdn.test/a.png?sig=2" });
  await settle();
  assert.equal(frame.of("previewAssetUrl").length, 2, "a refresh gives the file another try");
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "https://unknown.test/never-given.png" });
  await settle();
  assert.equal(app.calls.url.length, 3, "an address the panel did not give is no file of the project");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S3
test("a failed image the application has no new address for stays failed", async () => {
  const app = fakeApp();
  let answer: string | null = "https://cdn.test/a.png?sig=1";
  app.urls.set("a.png", () => answer);
  const { frame, panel } = panelFixture(app);
  panel.html = PAGE(IMAGE("/project/a.png"));
  await settle();
  answer = null;
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "https://cdn.test/a.png?sig=1" });
  await settle();
  assert.equal(frame.of("previewAssetUrl").length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S4
test("a new address on an origin the policy lacks loads the page again with it", async () => {
  const app = fakeApp();
  app.urls.set("a.png", (count) => count === 1 ? "https://cdn.test/a.png" : "https://moved.test/a.png");
  const { frame, panel } = panelFixture(app);
  panel.html = PAGE(IMAGE("/project/a.png"));
  await settle();
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "https://cdn.test/a.png" });
  await settle();
  assert.equal(frame.loads.length, 2, "the page is loaded again");
  assert.equal(frame.of("previewAssetUrl").length, 0, "the new address is in the new page, not posted to the old one");
  const policy = policyOf(frame.html);
  assert.ok(policy.includes("https://cdn.test") && policy.includes("https://moved.test"), policy);
  assert.ok(frame.html.includes('src="https://moved.test/a.png"') || frame.html.includes("https://cdn.test/a.png"));
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S4
test("a message that brings an origin the policy lacks waits for the page loaded again, and is posted with the address once it is ready", async () => {
  const app = fakeApp();
  app.urls.set("new.png", () => "https://fresh.test/new.png");
  const { frame, panel } = panelFixture(app);
  panel.html = PAGE("");
  await settle();
  const outcome = await panel.postMessage({ type: "previewContent", html: IMAGE("/project/new.png") });
  assert.equal(outcome, false, "not delivered to the page that is replaced");
  await settle();
  assert.equal(frame.loads.length, 2);
  assert.ok(policyOf(frame.html).includes("https://fresh.test"));
  assert.equal(frame.posted.length, 0, "nothing is posted before the new page is ready");
  frame.emit({ type: "previewReady", ...IDENTITY });
  await settle();
  assert.equal(frame.posted.length, 1);
  assert.equal(frame.posted[0]!.html, '<img src="https://fresh.test/new.png">');
  const again = await panel.postMessage({ type: "previewContent", html: IMAGE("/project/new.png") });
  assert.equal(again, true, "the origin is known now: the message goes at once");
});

const FRAMES = [{ x: 1, y: 2, width: 3, height: 4 }];
const imageTarget = (fields: Record<string, unknown>) => ({ kind: "image", image: 1, width: 100, height: 50, frames: FRAMES, ...fields });
const createWith = (target: unknown) => ({ type: "previewCommentCreate", ...IDENTITY, selection: { kind: "block", line: 1, endLine: 1 }, body: "x", target });
const retargetWith = (target: unknown) => ({ type: "previewCommentRetarget", ...IDENTITY, threadId: "t_0a0b0c0d", target });
const lastTarget = (received: unknown[]) => (received.at(-1) as { target: Record<string, unknown> }).target;

// @tests_req SwRS-MDOKFSTUDIO-EMBED-026#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-026#S2
test("CR-645: the address of an image target goes back to the placeholder of its file, suffix kept", async () => {
  const app = fakeApp();
  app.urls.set("a.png", (count) => `https://cdn.test/a.png?sig=${count}`);
  const { frame, panel, received } = panelFixture(app);
  panel.html = PAGE(IMAGE("/project/a.png"));
  await settle();
  const placeholder = assetUrlOf("/project/a.png");
  frame.emit(createWith(imageTarget({ src: "https://cdn.test/a.png?sig=1" })));
  assert.equal(lastTarget(received).src, placeholder);
  frame.emit(retargetWith(imageTarget({ src: "https://cdn.test/a.png?sig=1" })));
  assert.equal(lastTarget(received).src, placeholder);
  assert.equal((received.at(-1) as { threadId: string }).threadId, "t_0a0b0c0d", "the rest of the message is unchanged");
  frame.emit(createWith(imageTarget({ src: "https://cdn.test/a.png?sig=1#dark" })));
  assert.equal(lastTarget(received).src, `${placeholder}#dark`, "the suffix is kept");
  // A fresh address from a retry maps back too.
  frame.emit({ type: "previewAssetFailed", ...IDENTITY, src: "https://cdn.test/a.png?sig=1" });
  await settle();
  assert.equal(frame.of("previewAssetUrl").length, 1);
  frame.emit(retargetWith(imageTarget({ src: "https://cdn.test/a.png?sig=2" })));
  assert.equal(lastTarget(received).src, placeholder);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("CR-671: the picture address a reopened comment box asks about goes back to its placeholder", async () => {
  const app = fakeApp();
  app.urls.set("a.png", () => "https://cdn.test/a.png");
  const { frame, panel, received } = panelFixture(app);
  panel.html = PAGE(IMAGE("/project/a.png"));
  await settle();
  frame.emit({
    type: "previewCommentBoxLocate", ...IDENTITY, boxId: "b1", selection: { kind: "block", line: 1, endLine: 1 },
    target: imageTarget({ line: 1, endLine: 1, src: "https://cdn.test/a.png" }),
  });
  assert.equal(lastTarget(received).src, assetUrlOf("/project/a.png"));
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-026#S3
test("CR-645: a data, unknown or missing image address is forwarded unchanged, and the frame's payload is not mutated", async () => {
  const app = fakeApp();
  app.urls.set("a.png", () => "https://cdn.test/a.png");
  const { frame, panel, received } = panelFixture(app);
  panel.html = PAGE(IMAGE("/project/a.png"));
  await settle();
  const cases = [
    imageTarget({ src: "data:image/png;base64,AAAA" }),
    imageTarget({ src: "https://elsewhere.test/a.png" }),
    imageTarget({ picture: "svg" }),
  ];
  for (const target of cases) {
    const before = received.length;
    frame.emit(createWith(target));
    assert.deepEqual(lastTarget(received), target);
    assert.equal(received.length, before + 1);
  }
  const text = { kind: "text", selection: { kind: "block", line: 1, endLine: 1 } };
  frame.emit(retargetWith(text));
  assert.deepEqual(lastTarget(received), text);
  const sent = createWith(imageTarget({ src: "https://cdn.test/a.png" }));
  const snapshot = JSON.stringify(sent);
  frame.emit(sent);
  assert.equal(JSON.stringify(sent), snapshot, "the object the frame posted is left as it was");
  assert.notEqual(received.at(-1), sent);
  assert.equal(lastTarget(received).src, assetUrlOf("/project/a.png"));
});
