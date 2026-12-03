import { AsyncLocalStorage } from "node:async_hooks";
import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSidecar, sidecarNameFor } from "#studio/core/comments/commentModel";
import { COMMENTS_CONFIGURATION_SECTION } from "#studio/core/configuration/commentsConfiguration";
import { isPageToHostMessage } from "#studio/core/protocol/pageToHost";
import { globToRegExp } from "#studio/core/render/documentGlob";
import { EventSource } from "#studio/host-api/events";
import { nodeRenderQueues } from "#studio/node-services/build/buildQueue";
import { createNodeFileSystem } from "#studio/node-services/nodeFileSystem";
import { PreviewManager } from "#studio/session/previewManager";
import { checkedPath, createDiskDocument, writeIfUnchanged } from "./disk-documents.mjs";

export { checkedPath, writeIfUnchanged };
const ignoreEvent = () => ({ dispose() {} });
const unsupported = (feature) => () => Promise.reject(new Error(`${feature} is unavailable in the canvas prototype.`));

export async function createStudioHost(root, route, bundleRoot, broadcast, onComment) {
  const file = join(root, "index.md");
  const sidecar = join(root, sidecarNameFor(basename(file)));
  const allowed = new Set([file, sidecar, join(root, "bars.vl.json"), join(root, "architecture.drawio")]);
  const context = new AsyncLocalStorage();
  const native = createNodeFileSystem();
  const notify = (message) => {
    console.error(message);
    broadcast({ kind: "notice", message });
  };
  async function allowedPath(path, allowMissing = false) {
    if (path !== root && !allowed.has(path)) throw new Error("Only the prototype demo files can be accessed.");
    return checkedPath(root, path, allowMissing);
  }
  async function stat(path) {
    try { return await native.stat(await allowedPath(path)); } catch (error) {
      if (path === sidecar && error.code === "ENOENT") {
        const actor = context.getStore();
        if (actor) actor.expected = undefined;
      }
      throw error;
    }
  }
  async function readBytes(path, limit = 2 * 1024 * 1024) {
    const info = await stat(path);
    if (info.kind !== "file" || info.size > limit) throw new Error("The demo resource is not a supported file.");
    return readFile(path);
  }
  function parseThreads(bytes) {
    if (!bytes) return [];
    const parsed = parseSidecar(bytes.toString("utf8"));
    if (parsed.errors.length) throw new Error(`Invalid review sidecar: ${parsed.errors[0]}`);
    return parsed.threads;
  }
  async function readComments() {
    try { return parseThreads(await readBytes(sidecar)); } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  }
  const isTemp = (path) => path.startsWith(`${sidecar}.`) && /^[a-f0-9]{12}\.tmp$/u.test(path.slice(sidecar.length + 1));
  const files = {
    stat,
    realpath: allowedPath,
    isSymbolicLink: async (path) => native.isSymbolicLink(await allowedPath(path, true)),
    readDirectory: async (path) => (await native.readDirectory(await allowedPath(path)))
      .filter(([name]) => allowed.has(join(root, name))),
    async readFile(path) {
      const bytes = await readBytes(path);
      const actor = context.getStore();
      if (actor && path === sidecar) actor.expected = bytes;
      return bytes;
    },
    async writeFile(path, bytes) {
      const actor = context.getStore();
      if (!actor || !Object.hasOwn(actor, "expected") || !isTemp(path)) {
        throw new Error("Only a review-sidecar update based on a recorded read can be written.");
      }
      actor.temp = { path, bytes: Buffer.from(bytes) };
    },
    async rename(from, to) {
      const actor = context.getStore();
      if (to !== sidecar || !actor?.temp || actor.temp.path !== from) throw new Error("Not a sidecar update.");
      const { bytes } = actor.temp;
      const before = new Set(parseThreads(actor.expected).flatMap((thread) => thread.comments.map(({ id }) => id)));
      const added = parseThreads(bytes).flatMap((thread) => thread.comments
        .filter((comment) => !before.has(comment.id)).map((comment) => ({ threadId: thread.id, comment })));
      await allowedPath(sidecar, true);
      await writeIfUnchanged(sidecar, actor.expected, bytes);
      actor.added.push(...added);
      actor.expected = bytes;
      delete actor.temp;
    },
    async delete(path) {
      if (!isTemp(path)) throw new Error("Only temporary review-sidecar content can be removed.");
      const actor = context.getStore();
      if (actor?.temp?.path === path) delete actor.temp;
    },
  };
  const inContext = (author, operation) => context.run({ author, added: [] }, operation);
  const store = createDiskDocument(root, file, await readBytes(file, 512 * 1024));
  const { document } = store;
  const watchers = new Set();
  const watcher = {
    watch(base, pattern) {
      if (base !== root) throw new Error("Only the demo directory can be watched.");
      const change = new EventSource();
      const remove = new EventSource();
      const create = new EventSource();
      const matcher = globToRegExp(pattern.replaceAll("\\", "/"));
      const timers = new Map();
      let disposed = false;
      const nativeWatch = watch(root, (_event, name) => {
        if (!name || disposed || !matcher.test(name)) return;
        const path = join(root, name);
        if (!allowed.has(path)) return;
        clearTimeout(timers.get(path));
        timers.set(path, setTimeout(async () => {
          timers.delete(path);
          try {
            await allowedPath(path);
            await store.refresh(path);
            if (!disposed) change.fire(path);
          } catch (error) {
            if (disposed) return;
            if (error.code === "ENOENT") remove.fire(path);
            else notify(`External file refresh failed: ${error.message}`);
          }
        }, 100));
      });
      nativeWatch.on("error", (error) => notify(`Demo file watch failed: ${error.message}`));
      const entry = {
        onDidChange: change.event, onDidCreate: create.event, onDidDelete: remove.event,
        dispose() {
          disposed = true;
          nativeWatch.close();
          for (const timer of timers.values()) clearTimeout(timer);
          watchers.delete(entry);
        },
      };
      watchers.add(entry);
      return entry;
    },
  };
  let html = "";
  const panel = {
    get html() { return html; },
    set html(value) {
      if (value !== html) { html = value; broadcast({ kind: "reload" }); }
    },
    cspSource: "'self'",
    assets: {
      cspSource: "'self'",
      resourceUri: () => `${route}unsupported-resource`,
      bundleUri: (...segments) => `${route}bundle/${segments.map(encodeURIComponent).join("/")}`,
    },
    bundleRoot,
    setResourceRoots() {},
    title: "Studio", visible: true, active: true,
    async postMessage(message) { return broadcast({ kind: "message", message }); },
    reveal() {}, dispose() {},
    onDidReceiveMessage: ignoreEvent, onDidChangeViewState: ignoreEvent,
    onDidChangeLayout: ignoreEvent, onDidDispose: ignoreEvent,
  };
  const folder = { id: pathToFileURL(root).href, path: root, name: basename(root) };
  const manager = new PreviewManager({
    capabilities: { undo: false, save: true, processes: false, watch: true, editorPairing: false, trust: false },
    documents: {
      ...store,
      async applyEdits(doc, edits) {
        const saved = await store.applyEdits(doc, edits);
        manager.events.onDocumentSaved(doc);
        return saved;
      },
    },
    files,
    schemaFiles: { isDirectory: () => false, isFile: () => false, listFiles: () => [], readText() {
      throw new Error("Schema files are unavailable in the canvas prototype.");
    } },
    paths: { canonicalPath: (path) => path, sourceExists: (path) => path === file, userName: () => "Reviewer" },
    renderQueues: nodeRenderQueues,
    linkedTargets: { watch: () => ({ state: () => ({ status: "closed", events: 0 }), dispose() {} }) },
    settings: {
      section: (section) => ({
        get: (key, fallback) => section === COMMENTS_CONFIGURATION_SECTION && key === "authorName"
          ? context.getStore()?.author ?? "Reviewer" : fallback,
      }),
      onDidChange: ignoreEvent,
    },
    workspace: { trusted: true, folders: () => [folder], folderOf: () => folder,
      findFiles: unsupported("File search"), onDidGrantTrust: ignoreEvent },
    ui: {
      setPreviewEditing() {},
      showInformation: async (message) => notify(message),
      showWarning: async (message) => notify(message),
      showError: async (message) => notify(message),
      pickFile: unsupported("File selection"), pickSaveFile: unsupported("Save selection"),
      confirm: unsupported("Native confirmation"), showProblems: unsupported("Diagnostics panel"),
      readClipboard: unsupported("Clipboard"), writeClipboard: unsupported("Clipboard"),
    },
    vcs: { headText: async () => undefined, userName: async () => undefined, watchHead: () => undefined },
    diagnostics: { create: () => ({ set() {}, has: () => false, delete() {}, dispose() {} }) },
    logger: { error: (message, error) => notify(`${message}: ${error?.message ?? error ?? ""}`), warn: notify, info() {} },
    watcher, processes: { run: unsupported("External processes") },
    navigation: { showDocument: unsupported("Opening another document"), openExternal: unsupported("External navigation") },
    editors: { active: () => undefined, visible: () => [] }, theme: { kind: 1 },
  }, { lockNewPanelGroup: async () => false, release() {} });
  const subscription = store.onDidChange((event) => {
    inContext(undefined, () => manager.events.onDocumentChanged(event));
  });
  const dispose = () => {
    manager.disposeAll(false);
    for (const entry of watchers) entry.dispose();
    subscription.dispose();
  };
  let session;
  try {
    session = manager.createSession(panel, document, folder, undefined, false);
    await inContext(undefined, () => manager.requestDocument(session, document));
    if (session.status !== "success") throw new Error(`Studio render failed: ${session.status}`);
  } catch (error) {
    dispose();
    throw error;
  }
  const identity = () => ({
    documentId: session.stage?.activeDocumentIdentity,
    revision: session.stage?.activeDocumentRevision,
    requestId: session.stage?.requestId,
  });
  const replies = new Map();
  let queue = Promise.resolve();
  function enqueue(run) {
    const operation = queue.then(run, run);
    queue = operation;
    return operation;
  }
  return {
    get html() { return html; },
    status: () => ({ file, ...identity(), renderStatus: session.status }),
    accepts: isPageToHostMessage,
    async receive(message) {
      const added = await enqueue(() => inContext("Reviewer", async () => {
        await manager.handlePageMessage(session, message);
        return context.getStore().added;
      }));
      if (onComment && (message.type === "previewCommentCreate" || message.type === "previewCommentReply")) {
        for (const event of added) {
          try { await onComment(event); } catch (error) { notify(`Comment notification failed: ${error.message}`); }
        }
      }
    },
    comments: readComments,
    reply({ threadId, replyToCommentId, body }) {
      return enqueue(() => inContext("Copilot", async () => {
        const thread = (await readComments()).find((candidate) => candidate.id === threadId);
        const target = thread?.comments.find((comment) => comment.id === replyToCommentId);
        if (!target || target.author === "Copilot" || thread.resolved) {
          throw new Error("The target must be an existing reviewer message in an open thread.");
        }
        const key = JSON.stringify([threadId, replyToCommentId]);
        const previous = thread.comments.find((entry) => entry.id === replies.get(key));
        if (previous) {
          if (previous.body !== body) throw new Error("Copilot already replied to this message in this panel.");
          return { threadId, comment: previous, alreadyReplied: true };
        }
        const message = { ...identity(), type: "previewCommentReply", threadId, body };
        if (!isPageToHostMessage(message)) throw new Error("The reply does not satisfy the Studio comment protocol.");
        await manager.handlePageMessage(session, message);
        const saved = context.getStore().added.find((event) => event.threadId === threadId);
        if (!saved) throw new Error("Studio did not persist the reply.");
        replies.set(key, saved.comment.id);
        return { ...saved, alreadyReplied: false };
      }));
    },
    dispose,
  };
}
